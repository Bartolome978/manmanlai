// Articles made by the interest-reader pipeline (npm run reader:fetch, see scripts/reader/).
//
// Two folders:
// - src/data/local/articles/ (gitignored): the full lessons, with the original excerpt. The text
//   is copyrighted, so it stays on the owner's computer, and only `npm run dev` reads it. A build
//   (`npm run build`, the hosted site) never includes it, even when run on that computer.
// - src/data/published/articles/ (committed): copies made by `npm run reader:publish`, with the
//   adapted text, its glossary and quiz, and a link to the original. No original text. These go
//   into every build, so the phone app can read them.
//
// Each file holds an adapted lesson in the usual text format (title, english, paragraphs,
// glossary, questions) plus the source, its link and coverage figures. Local files also have
// `original`, the real excerpt; the reader shows its "Original" tab only when that is there.

// `import.meta.env.DEV` is replaced by `false` in a build, so this whole glob is dropped there.
const local = import.meta.env.DEV ? import.meta.glob('./local/articles/*.json', { eager: true, import: 'default' }) : {}
const published = import.meta.glob('./published/articles/*.json', { eager: true, import: 'default' })

// One entry per article: when an article is in both folders, the local one (with the original) wins
const byId = new Map()
for (const a of Object.values(published)) byId.set(a.id, a)
for (const a of Object.values(local)) byId.set(a.id, a)

// Newest first
export default [...byId.values()].sort((a, b) => (b.fetched ?? '').localeCompare(a.fetched ?? ''))
