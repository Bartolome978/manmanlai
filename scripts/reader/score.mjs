// Known-word coverage, ported from research/interest-reader/score.py.
//
// WORDS coverage = (known words + numbers + Latin tokens + names) / all tokens except punctuation.
// A word that is not on the list still counts as known if it splits fully into list words
// (不能, 这次, 中国人); words of 4+ characters may only split into parts of 2+ characters,
// so a chengyu cannot pass as single characters.

import { readFileSync, existsSync } from 'node:fs'
import { Jieba } from '@node-rs/jieba'
import { dict } from '@node-rs/jieba/dict.js'

const here = new URL('.', import.meta.url)

// The known words: New HSK 1-4.
// - Level 4 comes from the app itself (src/data/hsk4/wordList.js, the official list).
// - The app has no HSK 1-3 list yet, so levels 1-3 (and a level 4 copy, as a fallback) come from
//   hsk-new-1-4.json, built from the public drkameleon/complete-hsk-vocabulary lists plus the
//   official New HSK 4 PDF.
// TODO: read HSK 1-3 from app data once the app has it, and add the owner's own known words
// (step 5 of the plan).
export async function loadKnownWords() {
  const words = new Set(JSON.parse(readFileSync(new URL('hsk-new-1-4.json', here), 'utf8')))
  const appList = new URL('../../src/data/hsk4/wordList.js', here)
  if (existsSync(appList)) {
    // Rows are [number, hanzi, pinyin, English, part of speech]
    const { default: rows } = await import(appList.href)
    for (const row of rows) for (const w of String(row[1]).normalize('NFKC').split(/[｜|/、]/)) if (w.trim()) words.add(w.trim())
  }
  return words
}

export function makeScorer(known) {
  const jieba = Jieba.withDict(dict)
  // Help jieba keep list words whole
  jieba.loadDict(Buffer.from([...known].map((w) => `${w} 300`).join('\n')))

  const CJK = /[一-鿿]/
  const NUM = /^[0-9０-９.,:：%％]+$|^[零〇一二三四五六七八九十百千万亿两几]+$/
  const NAME_TAGS = new Set(['nr', 'nrt', 'nrfg', 'ns', 'nt'])

  function splits(tok, minpart) {
    const n = tok.length
    const ok = [true, ...Array(n).fill(false)]
    for (let i = 1; i <= n; i++)
      for (let j = Math.max(0, i - 6); j < i; j++)
        if (ok[j] && i - j >= minpart && known.has(tok.slice(j, i))) {
          ok[i] = true
          break
        }
    return ok[n]
  }

  function isKnown(tok) {
    if (known.has(tok)) return true
    if (tok.length === 1) return false
    return splits(tok, tok.length >= 4 ? 2 : 1)
  }

  function classify(word, tag) {
    if (!CJK.test(word) && !/[A-Za-z0-9]/.test(word)) return 'punct'
    if (NUM.test(word)) return 'number'
    if (!CJK.test(word)) return 'latin'
    if (NAME_TAGS.has(tag)) return 'name'
    return 'word'
  }

  // Scores a list of [word, class] pairs. `extraKnown` are words to count as known
  // (names the model listed), `forceUnknown` words to count as unknown (planned new words).
  function tally(pairs, { extraKnown = new Set(), forceUnknown = new Set() } = {}) {
    let total = 0
    let ok = 0
    const unknown = new Map()
    for (const [w, c] of pairs) {
      if (c === 'punct') continue
      total++
      const good = !forceUnknown.has(w) && (c !== 'word' || extraKnown.has(w) || isKnown(w))
      if (good) ok++
      else unknown.set(w, (unknown.get(w) || 0) + 1)
    }
    return { total, ok, coverage: total ? ok / total : 1, unknown }
  }

  // Raw text: jieba segments and tags it.
  const segment = (text) =>
    jieba
      .tag(text)
      .filter((t) => t.word.trim())
      .map((t) => [t.word, classify(t.word, t.tag)])

  // A tokenized paragraph from the model ('tok|tok#sense|…'): score the model's own tokens,
  // so the gate checks what the popups show. jieba only tags names here.
  function modelTokens(paragraph) {
    return paragraph
      .split('|')
      .map((t) => t.split('#')[0])
      .filter((t) => t.trim())
      .map((t) => {
        const tag = jieba.tag(t)
        return [t, classify(t, tag.length === 1 ? tag[0].tag : '')]
      })
  }

  return { segment, modelTokens, tally, isKnown }
}

// Sentence split that keeps the end punctuation (and a closing quote) with its sentence.
export const sentences = (paragraph) =>
  paragraph.match(/[^。！？!?；]+[。！？!?；]*[”」』]?|[。！？!?；]+/g)?.filter((s) => s.trim()) ?? []
