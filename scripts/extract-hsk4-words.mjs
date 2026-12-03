// Turns the official New HSK (HSK 3.0) Level 4 word list PDF into app data.
//
// Usage:  node scripts/extract-hsk4-words.mjs "path/to/New-HSK-Vocabulary-Level-4.pdf"
// Needs:  pdftotext (from Poppler; it comes with Git for Windows / MSYS2, or `brew install poppler`)
// Writes: src/data/hsk4/wordList.js
//
// How it works: pdftotext -raw gives one line per table row, like
//   "7 按时 ànshí adverb on time, on schedule"
// Long meanings wrap onto the next lines, so we glue every line onto the entry above it
// until the next entry number shows up. Then each entry is split into its columns:
// number, hanzi, pinyin, part of speech, English. We keep the list's own numbering.

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const pdf = process.argv[2]
if (!pdf) {
  console.error('Usage: node scripts/extract-hsk4-words.mjs <New-HSK-Vocabulary-Level-4.pdf>')
  process.exit(1)
}

const text = execFileSync('pdftotext', ['-enc', 'UTF-8', '-raw', pdf, '-'], { encoding: 'utf8', maxBuffer: 1 << 26 })

// Glue wrapped lines onto their entry. An entry starts with the next expected number.
const entries = []
for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
  if (!line || /^MandarinBean\.com/.test(line)) continue // empty lines and page footers
  const start = line.match(/^(\d+) /)
  if (start && Number(start[1]) === entries.length + 1) entries.push(line)
  else if (entries.length) entries[entries.length - 1] += ' ' + line
}

// Parts of speech used in the list. They may be joined with 、 and put in brackets (a minor use).
const POS = 'noun|verb|adjective|adverb|classifier|conjunction|preposition|pronoun|auxiliary|interjection|phrase|numeral|particle|number-classifier|number|suffix'
// One part of speech, then more only when joined by 、 or opened with a bracket, so that a
// meaning that starts with the same word ("suffix meaning ...") is not eaten as well.
const one = `[（(]?(?:${POS})[）)]?`
const posRun = new RegExp(`^(${one}(?:\\s*[、，,]\\s*${one}|\\s*[（(](?:${POS})[）)]?)*\\s*)`)

const words = entries.map((entry) => {
  const [, no, hanzi, rest] = entry.match(/^(\d+) (\S+) (.*)$/)
  const tokens = rest.split(' ')
  // Pinyin is every token before the part of speech starts.
  let i = 0
  while (i < tokens.length && !posRun.test(tokens.slice(i).join(' '))) i++
  // A few phrases (like 此次, 打招呼) have no part of speech. Then the pinyin is the
  // tokens at the start that carry a tone mark.
  if (i === tokens.length) {
    i = 0
    while (/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(tokens[i])) i++
  }
  const pinyin = tokens.slice(0, i).join(' ')
  const tail = tokens.slice(i).join(' ')
  const posText = tail.match(posRun)?.[1] ?? ''
  const pos = posText.replace(/\s+/g, '').trim()
  const english = tail.slice(posText.length).trim()
  if (!pinyin || !english || /[a-z]/i.test(hanzi)) throw new Error(`Could not read entry: ${entry}`)
  return [Number(no), hanzi, pinyin, english, pos]
})

if (words.length !== 1000) throw new Error(`Expected 1000 words, found ${words.length}`)

const out = `// The official New HSK (HSK 3.0) Level 4 word list: 1000 words.
// Made by scripts/extract-hsk4-words.mjs from New-HSK-Vocabulary-Level-4.pdf. Do not edit by hand;
// fix the script and run it again instead.
// Each row is [number in the official list, hanzi, pinyin, English, part of speech].

export default [
${words.map((w) => '  ' + JSON.stringify(w) + ',').join('\n')}
]
`
writeFileSync(new URL('../src/data/hsk4/wordList.js', import.meta.url), out)
console.log(`Wrote ${words.length} words to src/data/hsk4/wordList.js`)
