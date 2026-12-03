// Original texts written for this app (not from any textbook), one per New HSK 4 lesson
// of 新HSK教程 4上 (book 4A). Each uses at least 90% of that lesson's new words, and
// `lesson` is the deck id in decks.js (see ./hsk4/book4a.js).
//
// The format is the one described in hsk5Texts.js: '|' separates the tokens, every token
// that is not punctuation has a glossary entry, and a token may carry a sense after '#'.
// Each text has its own `glossary` (its words plus the everyday words in ./hsk5/common.js).
//
// Lessons 1-4 so far; the later lessons come in later batches.

import lesson1 from './hsk4/lesson01.js'
import lesson2 from './hsk4/lesson02.js'
import lesson3 from './hsk4/lesson03.js'
import lesson4 from './hsk4/lesson04.js'

export default [lesson1, lesson2, lesson3, lesson4]
