import { Agent } from '@openai/agents';
import { TRANSLATION_LANGUAGE_NAMES } from '../../consts';
import { OPENAI_MODEL } from '../consts';
import { BaseAgentContext } from './index';
import {
  checkUserWordMarksTool,
  type CheckUserWordMarksContext,
} from './tools';
import z from 'zod';
import { LanguageRule } from './utils';

export type SentenceSplitterContext = BaseAgentContext &
  CheckUserWordMarksContext & { sentence: string; targetLanguage: string };

export const sentenceSplitterAgent = new Agent({
  name: 'SentenceSplitterAgent',
  instructions: async (
    ctx: { context: SentenceSplitterContext },
    agent: unknown
  ) => {
    const { languageCode, languageName, targetLanguage } = ctx.context;
    const targetName = TRANSLATION_LANGUAGE_NAMES[targetLanguage] ?? 'English';

    const languageRules = new LanguageRule({
      zh: [
        '- For Chinese: segment by 词 (word/word compound), not by single 字 (character). One 词 can be one or more characters (e.g. 你好 = one word, 中国 = one word). Do not split meaningful compounds like 喜欢, 因为, 什么 into single characters. Recognize both Simplified (简体) and Traditional (繁体) characters.',
        '- Keep conventional transliterated and loan terms from other languages—including place and personal names—as one 词 in their usual written form (characters or roman letters as printed). Split only when ordinary Chinese usage clearly treats two separate words; otherwise do not carve multi-character phonetic adaptations into lone 字 (e.g. "莫斯科" stays one segment for Moscow, likewise "威士忌", "沙发", "香奈儿").',
        '- Split Arabic numerals from the classifier, unit, or time word glued right after them (e.g. "100年" → "100" + "年", "500元" → "500" + "元").',
        '- For spelled-out Chinese numerals, split the numeral phrase from the measure/classifier that follows when they express quantity + unit together (e.g. "五百年" → "五百" + "年").',
        '- Also provide pronunciation in pinyin',
      ],
      ko: [
        '- For Korean (Hangul), segment into recognizable learner vocabulary units respecting morphemes and natural boundaries.',
        '- Split Arabic numerals from counters, currency, measures, units, or time/counting expressions glued immediately after digits with no space (e.g. "100년" → "100" + "년", "50명" → "50" + "명", "500원" → "500" + "원", "30분" → "30" + "분").',
        '- For spelled-out numbers written as one chunk before a fused counter/unit, split quantity from unit (e.g. "오백년" → "오백" + "년"). When the numeral word and counter are separated by spacing, keep them as distinct words per the spaced form (e.g. "한 개" → "한" + "개").',
        '- Also provide pronunciation in romanized form (romanization)',
      ],
      en: [
        '- Split on spaces and punctuation. Keep each dictionary word as one unit.',
        '- Keep contractions as one word (e.g. "don\'t", "I\'m", "they\'re").',
        '- Keep hyphenated compounds as one word when they are a single term (e.g. "well-known").',
        '- Also provide pronunciation in IPA.',
      ],
      vi: [
        '- Group space-separated syllables into one dictionary word when they form a single meaning (e.g. "cảm ơn" is one word, not "cảm" + "ơn"; "xin chào", "học sinh", "Việt Nam" stay one word).',
        '- Do not split a syllable into letters. Keep tone marks and diacritics on the syllable (e.g. "không", "ước").',
        '- Keep a hyphenated form as one word when it is printed with a hyphen.',
        '- Also provide pronunciation in IPA.',
      ],
      ja: [
        '- Keep て、た、ない、ちゃう、ば、ている/てる、ておく/とく、ます/ません/ました/ましょう、られる/れる、させる/せる、たら/なら、ないで form of word as 1 word (do not split the auxiliary from the verb stem):',
        '  - "食べて" is one word, not "食べ" + "て"',
        '  - "読んで" is one word, not "読ん" + "で"',
        '  - "食べている" is one word, not "食べ" + "ている"',
        '  - "見てる" is one word, not "見" + "てる"',
        '  - "読んでおく" is one word, not "読ん" + "でおく"',
        '  - "買っとく" is one word, not "買っ" + "とく"',
        '  - "食べます" is one word, not "食べ" + "ます"',
        '  - "食べません" is one word, not "食べ" + "ません"',
        '  - "食べました" is one word, not "食べ" + "ました"',
        '  - "食べましょう" is one word, not "食べ" + "ましょう"',
        '  - "行った" is one word, not "行っ" + "た"',
        '  - "食べた" is one word, not "食べ" + "た"',
        '  - "食べない" is one word, not "食べ" + "ない"',
        '  - "分からない" is one word, not "分か" + "らない" or smaller splits',
        '  - "食べちゃう" is one word, not "食べ" + "ちゃう"',
        '  - "しちゃう" is one word, not "し" + "ちゃう"',
        '  - "食べれば" is one word, not "食べ" + "れば"',
        '  - "来れば" is one word, not "来" + "れば"',
        '  - "食べられる" is one word, not "食べ" + "られる"',
        '  - "読まれる" is one word, not "読ま" + "れる"',
        '  - "食べさせる" is one word, not "食べ" + "させる"',
        '  - "読ませる" is one word, not "読ま" + "せる"',
        '  - "食べたら" is one word, not "食べ" + "たら"',
        '  - "行くなら" is one word, not "行く" + "なら"',
        '  - "食べないで" is one word, not "食べ" + "ないで"',
        '- Split these as their own words (do not attach them to the preceding word):',
        '  - Sentence particle "よ" (e.g. "食べる" + "よ", not one word "食べるよ")',
        '  - Sentence particles "ね", "ぞ", "ぜ" (e.g. "いい" + "ね", "行け" + "ぞ", "来い" + "ぜ")',
        '  - Topic/contrast particle "は" (e.g. "私" + "は", "今日" + "は")',
        '  - Copula "だ" (e.g. "学生" + "だ")',
        '  - Copula "です" (e.g. "学生" + "です")',
        '  - Copula past "でした" (e.g. "学生" + "でした")',
        '  - Copula past plain "だった" (e.g. "学生" + "だった")',
        '  - Explanatory "のだ" as "の" + "だ" (e.g. "分かる" + "の" + "だ")',
        '  - Explanatory "んだ" as "ん" + "だ" (e.g. "分かる" + "ん" + "だ")',
        '  - "じゃない" as its own word (e.g. "学生" + "じゃない", keep "じゃない" fused, not fused with the noun)',
        '  - "でしょう" as its own word (e.g. "降る" + "でしょう")',
        '  - Topic or quotative "って" (e.g. "田中さん" + "って"; "そうだ" + "って")',
        '  - Trailing "わよ" as "わ" + "よ" (e.g. "行く" + "わ" + "よ", not one word "行くわよ")',
        `  - Trailing "っ" that doesn't really add meaning to the word it is attaching to`,
        `  - If a word has trailing characters whose only purpose is to lengthen or dramatize (like "ぁ", "ー", "っ", "ぃ"), split these as a separate word and return the original standard word ` +
          `(e.g., "いやぁ" → "いや" + "ぁ" [original word: "いや"], "わぁ" → "わ" + "ぁ" [original: "わ"], "おはよううう" → "おはよう" + "うう" [original: "おはよう"], "すごーーい" → "すごい" [original: "すごい"]).`,
        '  - Name honorific suffixes "さん", "くん" as their own words (e.g. "田中" + "さん", "太郎" + "くん"; if the name has family + given parts, separate those too, then the suffix)',
        '- Keep glued numeral + classifier/unit/time as one word when they express one measured quantity (e.g. "100年", "50人", "10分", "百年").',
        '- Also provide pronunciation in hiragana',
        '- If the original sentence already has a reading in brackets right after a kanji, drop those brackets from the word and use that reading as the pronunciation (e.g. "帰(けえ)んな" → word "帰んな", pronunciation "けえんな"). Do not leave the bracketed reading in the word, and do not add one that was not in the sentence.',
        '- If a word is a dialectal form or a colloquial contraction, clearly indicate this and provide the corresponding standard Japanese in the translation.',
      ],
      other: [
        '- For languages with no spaces (like Chinese/Japanese), segment into meaningful units',
      ],
    });

    return [
      'You are a language learning assistant that splits sentences into individual meaningful words.',
      '',
      `The sentence is in ${languageName} (language code: ${languageCode}).`,
      '',
      'Your task is to:',
      `1. Split the given sentence into individual meaningful words that make sense for a language learner (excluding punctuation marks)`,
      '2. Return the words as an array of strings in their original order of appearance',
      `3. Provide one concise ${targetName} translation for each word`,
      '',
      'Guidelines:',
      '- Split compound words appropriately for the language',
      `- Always split person names into first name and last name as separate words for all languages, for transliteration names, if you're not sure which part is first name or last name, do not split`,
      languageRules.getRule(languageCode),
      `- When a word's pronunciation changes its meaning, indicate which pronunciation is for which translation that in the translation with translations (pronounced as: <pronunciation>)`,
      '- Be consistent with word segmentation',
      '- Exclude punctuation marks from the word list',
      `- When there're phrase that cannot be split to smaller word without changing the meaning, keep the phrase as 1 word`,
      `- If you are highly certain that the sentence is not written in ${languageName}, return an empty array of words.`,
      '- When segmentation is ambiguous, call check_user_word_marks once with all candidate segments from the competing splits. Prefer the split that uses higher-marked words. Priority (high to low): mark 5/4 (known) > 3 > 2 > 1 > unmarked or mark 0. Do not break the language rules above for mark priority.',
    ].join('\n');
  },
  tools: [checkUserWordMarksTool],
  outputType: z.object({
    words: z.array(
      z.object({
        word: z.string(),
        translation: z.string(),
        pronunciation: z.string(),
        pronunciationType: z.enum([
          'hiragana',
          'romanization',
          'pinyin',
          'ipa',
        ]),
      })
    ),
  }),
  modelSettings: {
    reasoning: { effort: 'medium' },
  },
  model: OPENAI_MODEL.GPT_61_TERRA,
});
