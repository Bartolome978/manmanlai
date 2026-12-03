// Articles made by the interest-reader pipeline (npm run reader:fetch, see scripts/reader/).
// They live in src/data/local/articles/, which is gitignored: the text is copyrighted, so it
// stays on the owner's computer. In the public build the folder is empty and this list is too.
//
// Each file holds an adapted lesson in the usual text format (title, english, paragraphs,
// glossary, questions) plus the source, its link, coverage figures and the original excerpt.

const files = import.meta.glob('./local/articles/*.json', { eager: true, import: 'default' })

// Newest first
export default Object.values(files).sort((a, b) => (b.fetched ?? '').localeCompare(a.fetched ?? ''))
