// Interest reader, step 1: fetch real articles, adapt them with Claude, save them locally.
//
//   npm run reader:fetch                       4 articles (one per source) with the default model
//   npm run reader:fetch -- --model haiku      haiku | sonnet | opus
//   npm run reader:fetch -- --count 2 --sources bbc,sspai
//   npm run reader:fetch -- --api              use the Anthropic API (also chosen when ANTHROPIC_API_KEY is set)
//   npm run reader:fetch -- --redo <id>,<id>   adapt these saved articles again, from the same link
//
// Defaults live in scripts/reader/config.json. Articles are written to src/data/local/articles/,
// which is gitignored: the text is copyrighted and must never be committed or deployed.
// See research/interest-reader/report.md for the design and measurements.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { SOURCES, extract } from './sources.mjs'
import { loadKnownWords, makeScorer, sentences } from './score.mjs'
import { askClaude, useApi, UsageLimitError } from './claude.mjs'
import { checkOverlap, copiedSentences, describeOverlap, MAX_RUN } from './overlap.mjs'

const GATE = 0.9 // adapted text must reach this WORDS coverage
const MIN_CHARS = 600
const MAX_CHARS = 1000
const MIN_ARTICLE_COVERAGE = 0.75
const CANDIDATES_PER_SOURCE = 6 // articles looked at per source before picking the best
const MAX_KEEP_WORDS = 8

const root = new URL('../../', import.meta.url)
const outDir = new URL('src/data/local/articles/', root)
const seenFile = new URL('src/data/local/reader-seen.json', root)
const config = JSON.parse(readFileSync(new URL('config.json', import.meta.url), 'utf8'))

const { values: opts } = parseArgs({
  options: {
    model: { type: 'string', default: config.model },
    count: { type: 'string', default: String(config.count) },
    sources: { type: 'string', default: config.sources.join(',') },
    api: { type: 'boolean', default: false },
    redo: { type: 'string', default: '' },
  },
})
if (!['haiku', 'sonnet', 'opus'].includes(opts.model) && !opts.model.startsWith('claude-'))
  throw new Error(`--model must be haiku, sonnet or opus (got ${opts.model})`)

const cjkCount = (s) => (s.match(/[一-鿿]/g) || []).length
const pct = (x) => `${(100 * x).toFixed(1)}%`
const today = () => new Date().toLocaleDateString('en-CA')

const known = await loadKnownWords()
const scorer = makeScorer(known)
const seen = existsSync(seenFile) ? JSON.parse(readFileSync(seenFile, 'utf8')) : {}
const saveSeen = () => writeFileSync(seenFile, JSON.stringify(seen, null, 1))
mkdirSync(outDir, { recursive: true })

// ---- Excerpt: the 600-1000 consecutive characters with the best coverage ----

function bestExcerpt(paragraphs) {
  const sents = []
  paragraphs.forEach((p, pi) =>
    sentences(p).forEach((text, si) => {
      const t = scorer.tally(scorer.segment(text))
      sents.push({ text, pi, start: si === 0, chars: cjkCount(text), ok: t.ok, total: t.total })
    }),
  )
  // Start at a paragraph; if no window works that way (very long paragraphs), at any sentence.
  return window(sents, true) || window(sents, false)
}

function window(sents, paragraphStartsOnly) {
  let best = null
  for (let i = 0; i < sents.length; i++) {
    if (paragraphStartsOnly && !sents[i].start) continue
    let chars = 0
    let ok = 0
    let total = 0
    for (let j = i; j < sents.length; j++) {
      if (chars + sents[j].chars > MAX_CHARS) break
      chars += sents[j].chars
      ok += sents[j].ok
      total += sents[j].total
      if (chars >= MIN_CHARS) {
        const coverage = ok / total
        if (!best || coverage > best.coverage) best = { coverage, chars, from: i, to: j }
        break
      }
    }
  }
  if (!best) return null
  // Back to paragraphs of sentences, so the excerpt keeps the article's paragraphs
  const out = []
  for (const s of sents.slice(best.from, best.to + 1)) {
    if (!out.length || out.at(-1).pi !== s.pi) out.push({ pi: s.pi, text: '' })
    out.at(-1).text += s.text
  }
  return { ...best, paragraphs: out.map((p) => p.text) }
}

// ---- Claude prompts ----

const SYSTEM = `You adapt real Chinese articles into graded reading lessons for a learner who knows the New HSK 1-4 vocabulary.
Reply with ONE JSON object and nothing else (no prose, no code fence).

ALLOWED WORDS (New HSK 1-4). The learner knows these words and words built only from them:
${[...known].join(' ')}

THE LESSON OBJECT:
{
  "title": "short Chinese title, allowed words only",
  "english": "the same title in English",
  "adapted": ["paragraph 1 as tokens separated by |", "..."],
  "original": [{"tokens": "one sentence of the ORIGINAL excerpt, unchanged, as tokens separated by |", "translation": "natural English translation", "explanation": "1-2 short English sentences on the hard words or grammar in this sentence"}],
  "glossary": {"token": ["pinyin with tone marks", "a short simple Chinese definition", "English meaning in this text"]},
  "names": ["every proper name (people, places, companies, products) used in either text"],
  "newWords": [{"word": "汉字", "pinyin": "...", "en": "...", "zh": "simple Chinese definition"}],
  "questions": [{"question": "...", "options": ["A", "B", "C", "D"], "answer": 0, "explanation": "short Chinese explanation"}]
}

RULES
- "adapted": rewrite the excerpt so that at least 95% of the word tokens (not counting punctuation, numbers, Latin letters or names) are ALLOWED WORDS.
  Keep the facts, their order and the tone, but REWRITE EVERY SENTENCE in your own words: new sentence structure, new word order, shorter sentences, allowed words, no written-register words such as 于 其 及 以 据 则 至 便 (use 在 他的 和 用 根据 就 到).
  NEVER copy a sentence from the excerpt, even one that already uses allowed words, and never copy a run of more than 10 characters (counting punctuation, numbers and Latin letters). The original is copyrighted; only the rewrite may be published. Retell quotes in reported speech (他说……) instead of quoting them, and do not copy long lists of names or numbers: summarise them.
  Do not add facts. Up to ${MAX_KEEP_WORDS} topic words outside the list may stay; list each one in "newWords". Keep about the same length as the excerpt.
- "original": every sentence of the excerpt, in order, character for character (do not fix or simplify), one entry per sentence.
- Tokens: split into words the way a dictionary would (jieba-style). Punctuation is its own token. Keep allowed words whole.
  When the same token has two different meanings in the texts, write the second as "word#sense" (e.g. "上#previous") and give "word#sense" its own glossary entry.
- "glossary": one entry for EVERY token that is not punctuation, in both "adapted" and "original" (names too). The definition fits the meaning in this text.
- "questions": 5 or 6 multiple-choice reading-comprehension questions in Chinese about the ADAPTED text, written with allowed words, 4 options each, "answer" is the index (0-3) of the right option. Mix main idea, details and inference; vary the position of the right answer.`

function articlePrompt(excerpt, keepWords) {
  const lines = excerpt.paragraphs.flatMap((p, i) =>
    sentences(p).map((s) => {
      const t = scorer.tally(scorer.segment(s))
      const unknown = [...t.unknown.keys()]
      return `[P${i + 1}] ${s}${unknown.length ? `   <- not on the list: ${unknown.join(' ')}` : ''}`
    }),
  )
  return `THE EXCERPT (one sentence per line; [P1] etc. is the paragraph; words not on the list are marked):
${lines.join('\n')}

Topic words you may keep (list them in "newWords" if you do): ${keepWords.join(' ') || '(none)'}

Return the lesson object.`
}

function repairPrompt(lesson, failing, missing, copied) {
  return `This adapted text is still too hard, or copies the original. Fix it.

CURRENT "adapted":
${JSON.stringify(lesson.adapted, null, 1)}

Sentences under 95% allowed words, with the words that are not allowed:
${failing.map((f) => `- ${f.text}   <- ${f.unknown.join(' ')}`).join('\n') || '(none)'}
${missing.length ? `Tokens with no glossary entry: ${missing.join(' ')}` : ''}
${copied.length ? `Sentences that copy the original word for word. Rewrite each one completely in your own words (new structure, no run of more than 10 characters from the original; summarise lists, retell quotes):\n${copied.map((c) => `- ${c}`).join('\n')}` : ''}

Replace the words that are not allowed (keep at most ${MAX_KEEP_WORDS} topic words, all listed in "newWords").
Reply with ONE JSON object: {"adapted": [...all paragraphs...], "glossary": {only NEW entries needed}, "names": [...], "newWords": [...]}`
}

// ---- Checking a lesson ----

function check(lesson) {
  const names = new Set(lesson.names || [])
  const newWords = new Set((lesson.newWords || []).map((w) => w.word))
  const pairs = lesson.adapted.flatMap((p) => scorer.modelTokens(p))
  const result = scorer.tally(pairs, { extraKnown: names, forceUnknown: newWords })
  // Sentences under 95%, for the repair prompt
  const failing = []
  for (const p of lesson.adapted) {
    let sent = []
    for (const tok of p.split('|')) {
      sent.push(tok)
      if (/^[。！？!?；]$/.test(tok)) {
        const t = scorer.tally(scorer.modelTokens(sent.join('|')), { extraKnown: names, forceUnknown: newWords })
        if (t.coverage < 0.95) failing.push({ text: sent.join(''), unknown: [...t.unknown.keys()] })
        sent = []
      }
    }
  }
  const glossary = lesson.glossary || {}
  const allTokens = [...lesson.adapted, ...lesson.original.map((s) => s.tokens)].flatMap((p) => p.split('|'))
  const missing = [...new Set(allTokens.filter((t) => /[一-鿿A-Za-z]/.test(t) && !glossary[t]))]
  const questionsOk =
    Array.isArray(lesson.questions) &&
    lesson.questions.length >= 4 &&
    lesson.questions.every(
      (q) => q.question && q.options?.length === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4,
    )
  // Copyright: how much is copied word for word from the original (see overlap.mjs)
  const copy = { paragraphs: lesson.adapted, questions: lesson.questions, newWords: lesson.newWords, original: lesson.original }
  const overlap = checkOverlap(copy)
  const copied = copiedSentences(copy)
  return { coverage: result.coverage, failing, missing, questionsOk, unknown: result.unknown, overlap, copied }
}

// ---- One article ----

async function prepare(source, url) {
  const art = await extract(url)
  if (!art) return { skip: 'no article body' }
  if (source.skipTitle?.test(art.title)) return { skip: `off-topic: ${art.title}` }
  const all = scorer.tally(scorer.segment(art.paragraphs.join('\n')))
  const chars = cjkCount(art.paragraphs.join(''))
  if (chars < MIN_CHARS) return { skip: `too short (${chars} chars)` }
  const excerpt = bestExcerpt(art.paragraphs)
  if (!excerpt) return { skip: 'no excerpt' }
  return { art, coverageArticle: all.coverage, excerpt }
}

async function makeLesson(cand) {
  const { excerpt } = cand
  const unknown = scorer.tally(scorer.segment(excerpt.paragraphs.join('\n'))).unknown
  const keepWords = [...unknown.entries()]
    .filter(([w]) => w.length >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_KEEP_WORDS)
    .map(([w]) => w)

  const { data: lesson, cost } = await askClaude({ system: SYSTEM, prompt: articlePrompt(excerpt, keepWords), model: opts.model, api: opts.api })
  let costs = cost ?? 0
  if (!Array.isArray(lesson.adapted) || !Array.isArray(lesson.original)) throw new Error('reply is missing adapted/original')
  let result = check(lesson)
  let repaired = false
  // A token with no glossary entry would show with no popup, glued to the word before it.
  // Copied sentences are rewritten too.
  // Up to two repair calls: the first often leaves a token or two without a glossary entry.
  for (let attempt = 1; attempt <= 2 && (result.coverage < GATE || result.missing.length > 0 || result.copied.length > 0); attempt++) {
    console.log(`    ${attempt === 1 ? 'first try' : 'after repair'} ${pct(result.coverage)}, ${result.missing.length} missing glossary entries, ${result.copied.length} copied sentences: repair call ${attempt}`)
    const { data: fix, cost: c2 } = await askClaude({
      system: SYSTEM,
      prompt: repairPrompt(lesson, result.failing, result.missing, result.copied),
      model: opts.model,
      api: opts.api,
    })
    costs += c2 ?? 0
    if (Array.isArray(fix.adapted)) lesson.adapted = fix.adapted
    lesson.glossary = { ...lesson.glossary, ...(fix.glossary || {}) }
    if (fix.names) lesson.names = [...new Set([...(lesson.names || []), ...fix.names])]
    if (fix.newWords) lesson.newWords = fix.newWords
    result = check(lesson)
    repaired = true
  }
  return { lesson, result, repaired, cost: costs }
}

// ---- Run ----

const sourceIds = opts.sources.split(',').map((s) => s.trim()).filter(Boolean)
for (const s of sourceIds) if (!SOURCES[s]) throw new Error(`unknown source ${s} (known: ${Object.keys(SOURCES).join(', ')})`)
// --redo: the saved articles to adapt again, each from its own source and link, keeping its id
const redo = opts.redo
  .split(',')
  .map((s) => s.trim().replace(/\.json$/, ''))
  .filter(Boolean)
  .map((id) => {
    const file = new URL(`${id}.json`, outDir)
    if (!existsSync(file)) throw new Error(`--redo: no saved article ${id} in src/data/local/articles/`)
    const { source, url } = JSON.parse(readFileSync(file, 'utf8'))
    return { sourceId: source, url, id }
  })
const count = redo.length || Number(opts.count)
// One per source, round-robin, until `count`
const plan = redo.length ? redo : Array.from({ length: count }, (_, i) => ({ sourceId: sourceIds[i % sourceIds.length] }))

console.log(`Interest reader: ${count} article(s), model ${opts.model} via ${useApi(opts.api) ? 'Anthropic API' : 'claude -p'}, ${known.size} known words`)
const report = []
const linkCache = {}

try {
  for (const job of plan) {
    const { sourceId } = job
    const source = SOURCES[sourceId]
    console.log(`\n${source.name}`)
    try {
      // --redo knows its link already
      linkCache[sourceId] ??= job.url ? [] : await source.links()
    } catch (e) {
      console.log(`  list failed, skipping this source: ${e.message}`)
      continue
    }
    // Look at a few unseen articles and take the one with the best excerpt coverage.
    const candidates = []
    for (const url of job.url ? [job.url] : linkCache[sourceId]) {
      if (candidates.length >= CANDIDATES_PER_SOURCE) break
      if (seen[url] && !job.url) continue
      seen[url] = { date: today(), result: 'looked at' }
      try {
        const c = await prepare(source, url)
        if (c.skip) {
          console.log(`  skip ${url}: ${c.skip}`)
          continue
        }
        if (c.coverageArticle < MIN_ARTICLE_COVERAGE && !job.url) {
          console.log(`  skip ${url}: article coverage ${pct(c.coverageArticle)}`)
          continue
        }
        candidates.push({ url, ...c })
      } catch (e) {
        console.log(`  skip ${url}: ${e.message}`)
      }
    }
    if (!candidates.length) {
      console.log('  no usable article')
      continue
    }
    candidates.sort((a, b) => b.excerpt.coverage - a.excerpt.coverage)
    // The others stay unseen, so a later run can use them.
    for (const c of candidates.slice(1)) delete seen[c.url]
    const cand = candidates[0]
    console.log(`  ${cand.art.title}\n  ${cand.url}\n  excerpt ${cand.excerpt.chars} chars, raw coverage ${pct(cand.excerpt.coverage)} (whole article ${pct(cand.coverageArticle)})`)

    let made
    try {
      made = await makeLesson(cand)
    } catch (e) {
      if (e instanceof UsageLimitError) {
        delete seen[cand.url] // not tried yet, so a later run can use it
        throw e
      }
      console.log(`  failed: ${e.message}`)
      seen[cand.url].result = 'error'
      report.push({ source: sourceId, url: cand.url, raw: cand.excerpt.coverage, final: null, kept: false })
      continue
    }
    const { lesson, result, repaired, cost } = made
    const kept = result.coverage >= GATE && result.questionsOk && result.missing.length === 0 && result.overlap.ok
    report.push({ source: sourceId, url: cand.url, raw: cand.excerpt.coverage, final: result.coverage, kept, repaired, cost })
    console.log(`  adapted coverage ${pct(result.coverage)}${repaired ? ' after repair' : ''}${cost ? `, $${cost.toFixed(3)}` : ''} -> ${kept ? 'kept' : 'dropped'}`)
    if (!kept) {
      seen[cand.url].result = 'dropped'
      if (!result.questionsOk) console.log('  (questions were not valid)')
      if (result.missing.length) console.log(`  (no glossary entry for: ${result.missing.join(' ')})`)
      if (!result.overlap.ok) console.log(`  (copies the original: ${describeOverlap(result.overlap)}; limit ${MAX_RUN} chars)`)
      continue
    }

    const slug = cand.url.match(/(\w+)(?:\/simp)?\/?$/)?.[1] || String(Date.now())
    const id = job.id || `${today()}-${sourceId}-${slug}`
    const published = cand.art.published && !Number.isNaN(Date.parse(cand.art.published)) ? cand.art.published : null
    const article = {
      id,
      source: sourceId,
      sourceName: source.name,
      url: cand.url,
      title_original: cand.art.title,
      published,
      fetched: new Date().toISOString(),
      model: opts.model,
      route: useApi(opts.api) ? 'api' : 'claude-cli',
      chars: cand.excerpt.chars,
      coverage_article: cand.coverageArticle,
      coverage_raw: cand.excerpt.coverage,
      coverage_final: result.coverage,
      repaired,
      // Copied word for word from the original (publish.mjs refuses an article over the limit)
      overlap_longest: result.overlap.longest,
      overlap_share: Number(result.overlap.share.toFixed(3)),
      // The owner's own rating of how well they understood it (not used yet; a later step asks)
      confidence: null,
      // The adapted lesson, in the same format as the app's other texts
      title: lesson.title,
      english: lesson.english,
      paragraphs: lesson.adapted,
      glossary: lesson.glossary,
      questions: lesson.questions,
      newWords: lesson.newWords || [],
      names: lesson.names || [],
      // The real excerpt, one sentence per entry, with a translation and an explanation
      original: lesson.original,
    }
    writeFileSync(new URL(`${id}.json`, outDir), JSON.stringify(article, null, 1))
    seen[cand.url].result = 'kept'
    seen[cand.url].id = id
    saveSeen()
  }
} catch (e) {
  if (!(e instanceof UsageLimitError)) throw e
  console.log(`\nClaude reports a usage limit, so the run stops here. Articles already finished are saved.\n  ${e.message}`)
} finally {
  saveSeen()
}

console.log('\nSummary (WORDS coverage against new HSK 1-4)')
for (const r of report)
  console.log(`  ${r.source.padEnd(14)} raw ${pct(r.raw)} -> adapted ${r.final == null ? 'n/a' : pct(r.final)}  ${r.kept ? 'kept' : 'dropped'}  ${r.url}`)
console.log(`Saved to src/data/local/articles/. Run \`npm run dev\` and open Reading > Interest reader.`)
