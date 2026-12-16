// Copyright check for the interest reader: how much of a published text is copied word for word
// from the original excerpt. Used by publish.mjs (which refuses to publish a copy) and fetch.mjs
// (which reports it right after adapting).
//
// The rule: an article fails if its adapted text, quiz or new-word list shares a run of
// MAX_RUN or more characters with any original sentence, or if more than MAX_SHARE of the
// adapted text is covered by shared runs of COUNTED_RUN characters or more.

export const MAX_RUN = 15
export const MAX_SHARE = 0.1
const COUNTED_RUN = 8

// Token strings ('老陈|在|食堂') to plain text. '#sense' markers and spaces are dropped.
const plain = (s) => String(s).split('|').map((t) => t.split('#')[0]).join('').replace(/\s+/g, '')

// For every character of `text`, the length of the longest run through it that also occurs in
// `source`. Returns the longest run overall and how many characters sit in runs >= COUNTED_RUN.
function compare(text, source) {
  const covered = new Uint8Array(text.length)
  let longest = 0
  let example = ''
  // Classic longest-common-substring table, one row at a time
  let prev = new Uint16Array(source.length + 1)
  for (let i = 1; i <= text.length; i++) {
    const row = new Uint16Array(source.length + 1)
    for (let j = 1; j <= source.length; j++) {
      if (text[i - 1] !== source[j - 1]) continue
      const len = (row[j] = prev[j - 1] + 1)
      if (len > longest) {
        longest = len
        example = text.slice(i - len, i)
      }
      if (len >= COUNTED_RUN) covered.fill(1, i - len, i)
    }
    prev = row
  }
  return { longest, example, covered }
}

// article: a local article (with `original`). Returns { ok, longest, example, field, share }.
export function checkOverlap(article) {
  const originals = (article.original || []).map((s) => plain(s.tokens ?? s))
  const fields = {
    paragraphs: (article.paragraphs || []).map(plain),
    questions: (article.questions || []).flatMap((q) => [q.question, ...(q.options || []), q.explanation].filter(Boolean).map(plain)),
    newWords: (article.newWords || []).flatMap((w) => [w.zh, w.en].filter(Boolean).map(plain)),
  }
  let longest = 0
  let example = ''
  let field = ''
  let coveredChars = 0
  let adaptedChars = 0
  for (const [name, texts] of Object.entries(fields)) {
    for (const text of texts) {
      const covered = new Uint8Array(text.length)
      for (const source of originals) {
        const r = compare(text, source)
        if (r.longest > longest) ({ longest, example } = r), (field = name)
        r.covered.forEach((c, k) => c && (covered[k] = 1))
      }
      if (name === 'paragraphs') {
        adaptedChars += text.length
        coveredChars += covered.reduce((a, b) => a + b, 0)
      }
    }
  }
  const share = adaptedChars ? coveredChars / adaptedChars : 0
  return { ok: longest < MAX_RUN && share <= MAX_SHARE, longest, example, field, share }
}

export const describeOverlap = (r) =>
  `longest copied run ${r.longest} chars${r.longest ? ` in ${r.field} ("${r.example}")` : ''}, ${Math.round(100 * r.share)}% of the adapted text copied`

// The adapted sentences that copy a run of `min` or more characters, for the repair prompt.
// Paragraphs are token strings; sentences end at 。！？!?；
export function copiedSentences(article, min = 10) {
  const originals = (article.original || []).map((s) => plain(s.tokens ?? s))
  const out = []
  for (const p of article.paragraphs || []) {
    for (const s of plain(p).split(/(?<=[。！？!?；])/)) {
      const run = Math.max(0, ...originals.map((o) => compare(s, o).longest))
      if (run >= min) out.push(s)
    }
  }
  return out
}
