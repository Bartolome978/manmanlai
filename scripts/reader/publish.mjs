// Interest reader: make the phone-safe copies of local articles.
//
//   npm run reader:publish                 every article in src/data/local/articles/
//   npm run reader:publish -- <id> <id>    only these (the file names without .json)
//
// Reads src/data/local/articles/*.json (gitignored, with the copyrighted original excerpt) and
// writes src/data/published/articles/*.json with ONLY the fields listed in KEEP below: the
// adapted lesson, its quiz and glossary, coverage figures and the link to the original.
// The original text is never copied. Commit and push the published folder; the host rebuilds
// and the phone gets the articles on its next update (see docs/deploy-phone.md).
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'

const root = new URL('../../', import.meta.url)
const localDir = new URL('src/data/local/articles/', root)
const outDir = new URL('src/data/published/articles/', root)

// An allowlist, not a blocklist: a field the fetch script adds later stays private until it is
// added here on purpose.
const KEEP = [
  'id', 'source', 'sourceName', 'url', 'title_original', 'published', 'fetched',
  'coverage_raw', 'coverage_final',
  'title', 'english', 'paragraphs', 'glossary', 'questions', 'newWords', 'names',
]

if (!existsSync(localDir)) {
  console.log('No local articles yet. Run `npm run reader:fetch` first.')
  process.exit(0)
}

const wanted = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const files = readdirSync(localDir).filter((f) => f.endsWith('.json') && (!wanted.length || wanted.includes(f.slice(0, -5))))
mkdirSync(outDir, { recursive: true })

for (const file of files) {
  const article = JSON.parse(readFileSync(new URL(file, localDir), 'utf8'))
  const copy = Object.fromEntries(KEEP.filter((k) => k in article).map((k) => [k, article[k]]))

  // The glossary also has entries for words that only appear in the original. Keep only the
  // words of the adapted text, its title and its quiz.
  const adaptedTokens = new Set((copy.paragraphs || []).flatMap((p) => p.split('|')))
  const extra = JSON.stringify([copy.title, copy.questions])
  copy.glossary = Object.fromEntries(
    Object.entries(copy.glossary || {}).filter(([word]) => adaptedTokens.has(word) || extra.includes(word.split('#')[0])),
  )

  if ('original' in copy) throw new Error(`${file}: refusing to publish the original text`)
  writeFileSync(new URL(file, outDir), JSON.stringify(copy, null, 1) + '\n')
  console.log(`published ${file}`)
}
console.log(`${files.length} article(s) in src/data/published/articles/. Check them, then commit and push.`)
