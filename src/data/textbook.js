// Loads the texts in src/data/local/, a folder that git ignores (see README).
// import.meta.glob is Vite's way to import "whatever files match". If there are none,
// it returns an empty object, so the app still builds and runs without them.
import decks from './decks.js'
import { glossary as storyGlossary } from './reading.js'

const files = import.meta.glob('./local/*.js', { eager: true })

// Meanings we already have: the flashcard words (no Chinese definition) and the story's words.
const baseGlossary = {}
for (const deck of decks) {
  for (const w of deck.words) baseGlossary[w.hanzi] = [w.pinyin, '', w.english]
}
Object.assign(baseGlossary, storyGlossary)

// Splits a paragraph into words by taking the longest known word at each position.
// A paragraph that already contains '|' was split by hand, so it is used as it is.
function toTokens(paragraph, glossary, longest) {
  if (paragraph.includes('|')) return paragraph.split('|')
  const tokens = []
  let i = 0
  while (i < paragraph.length) {
    let length = Math.min(longest, paragraph.length - i)
    while (length > 1 && !glossary[paragraph.slice(i, i + length)]) length--
    tokens.push(paragraph.slice(i, i + length))
    i += length
  }
  return tokens
}

// One item per lesson in the local files. The theme and title come from the flashcard deck.
const textbookTexts = Object.values(files)
  .flatMap((file) => file.default)
  .flatMap(({ lesson, paragraphs = [], glossary: own = {} }) => {
    const deck = decks.find((d) => d.id === lesson)
    if (!deck) return []
    const glossary = { ...baseGlossary, ...own }
    const longest = Math.max(...Object.keys(glossary).map((word) => word.length))
    return {
      id: lesson,
      theme: deck.group,
      label: deck.label,
      title: deck.title,
      english: deck.english,
      glossary,
      paragraphs: paragraphs.map((p) => toTokens(p, glossary, longest)),
    }
  })

export default textbookTexts
