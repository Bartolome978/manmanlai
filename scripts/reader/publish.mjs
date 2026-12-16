// Interest reader: make the phone-safe copies of local articles.
//
//   npm run reader:publish                 every article in src/data/local/articles/
//   npm run reader:publish -- <id> <id>    only these (the file names without .json)
//
// Reads src/data/local/articles/*.json (gitignored, with the copyrighted original excerpt) and
// writes src/data/published/articles/*.json with ONLY the fields listed in KEEP below: the
// adapted lesson, its quiz and glossary, coverage figures and the link to the original.
// The original text is never copied, and an article whose rewrite still copies the original
// word for word (see overlap.mjs) is refused: adapt it again with
// `npm run reader:fetch -- --redo <id>`. Commit and push the published folder; the host rebuilds
// and the phone gets the articles on its next update (see docs/deploy-phone.md).
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { checkOverlap, describeOverlap, MAX_RUN, MAX_SHARE } from './overlap.mjs'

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

const wanted = process.argv.slice(2).filter((a) => !a.startsWith('-')).map((a) => a.replace(/\.json$/, ''))
const available = readdirSync(localDir).filter((f) => f.endsWith('.json'))
const unknown = wanted.filter((id) => !available.includes(`${id}.json`))
for (const id of unknown) console.log(`no local article "${id}" (the file names in src/data/local/articles/, without .json)`)
const files = available.filter((f) => !wanted.length || wanted.includes(f.slice(0, -5)))
mkdirSync(outDir, { recursive: true })

let published = 0
const refused = []
for (const file of files) {
  const article = JSON.parse(readFileSync(new URL(file, localDir), 'utf8'))

  // Copyright: the rewrite must not copy the original (runs of MAX_RUN+ characters, or more
  // than MAX_SHARE of the text). Checked on the full local article, which still has the original.
  if (!Array.isArray(article.original)) {
    refused.push(`${file}: no original to compare against, so it cannot be checked`)
    continue
  }
  const overlap = checkOverlap(article)
  if (!overlap.ok) {
    refused.push(`${file}: ${describeOverlap(overlap)}`)
    continue
  }
  const copy = Object.fromEntries(KEEP.filter((k) => k in article).map((k) => [k, article[k]]))

  // The glossary also has entries for words that only appear in the original. Keep only the
  // words of the adapted text, its title and its quiz.
  const adaptedTokens = new Set((copy.paragraphs || []).flatMap((p) => p.split('|')))
  const extra = JSON.stringify([copy.title, copy.questions])
  copy.glossary = Object.fromEntries(
    Object.entries(copy.glossary || {}).filter(([word]) => adaptedTokens.has(word) || extra.includes(word.split('#')[0])),
  )

  writeFileSync(new URL(file, outDir), JSON.stringify(copy, null, 1) + '\n')
  console.log(`published ${file} (${describeOverlap(overlap)})`)
  published++
}

if (refused.length) {
  console.log(`\nNOT published: the rewrite copies the original (limit: no run of ${MAX_RUN}+ characters, at most ${100 * MAX_SHARE}% copied).`)
  for (const r of refused) console.log(`  ${r}`)
  console.log('Adapt them again with `npm run reader:fetch -- --redo <id>`, then publish again.')
}
console.log(`\n${published} article(s) written to src/data/published/articles/.${published ? ' Check them, then commit and push.' : ''}`)
if (refused.length || unknown.length || (wanted.length && !files.length)) process.exitCode = 1
