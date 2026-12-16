import { useLayoutEffect, useState } from 'react'
import articles from './data/localArticles.js'
import Quiz from './Quiz.jsx'
import TextReader from './TextReader.jsx'
import { BackButton, MenuItem, TextStatus } from './Reading.jsx'

const pct = (x) => `${Math.round(100 * x)}%`

// "BBC 中文 · 86% → 99% known"
const coverageNote = (a) => `${a.sourceName} · ${pct(a.coverage_raw)} → ${pct(a.coverage_final)} known`

function SourceLink({ article }) {
  return (
    <p className="reading-source">
      <a href={article.url} target="_blank" rel="noreferrer">
        Original on {article.sourceName} ↗
      </a>
    </p>
  )
}

// One article. "Adapted" is the rewrite at 90%+ known words (the quiz is about it);
// "Original" is the real excerpt, sentence by sentence, with a translation and a note.
// Published articles (the hosted app) have no original: only the link to it, so no toggle.
function Article({ article, entry, quizKey, onBack, onMarkRead, onReset, onQuizDone }) {
  const [view, setView] = useState('adapted')
  const hasOriginal = Array.isArray(article.original)
  const text =
    view === 'adapted' || !hasOriginal
      ? article
      : {
          title: article.title_original,
          english: 'Original excerpt',
          glossary: article.glossary,
          paragraphs: article.original.map((s) => s.tokens),
          notes: article.original,
        }
  return (
    <section className="reading">
      <BackButton onClick={onBack}>Interest reader</BackButton>
      {hasOriginal && (
        <div className="reading-toggle" role="group" aria-label="Version">
          <button type="button" aria-pressed={view === 'adapted'} onClick={() => setView('adapted')}>
            改写 Adapted
          </button>
          <button type="button" aria-pressed={view === 'original'} onClick={() => setView('original')}>
            原文 Original
          </button>
        </div>
      )}
      <TextReader text={text} />
      <SourceLink article={article} />
      <TextStatus entry={entry} onMarkRead={onMarkRead} onReset={onReset} />
      <Quiz key={quizKey} questions={article.questions} onComplete={onQuizDone} />
    </section>
  )
}

// The list of local articles, and the article that is open.
// `progress` and the callbacks are Reading's, so progress is saved under the article id.
export default function InterestReader({ progress, resets, onBack, onMarkRead, onReset, onQuizDone }) {
  const [openId, setOpenId] = useState(null)
  const open = articles.find((a) => a.id === openId)

  // Opening or closing an article starts at the top
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [openId])

  if (open)
    return (
      <Article
        article={open}
        entry={progress[open.id]}
        quizKey={`${open.id}-${resets}`}
        onBack={() => setOpenId(null)}
        onMarkRead={() => onMarkRead(open.id)}
        onReset={() => onReset(open.id)}
        onQuizDone={(score, total) => onQuizDone(open.id, score, total)}
      />
    )

  return (
    <section className="deck-list">
      <BackButton onClick={onBack}>Reading</BackButton>
      <p className="reading-disclaimer">
        Real articles, rewritten to at least 90% New HSK 1-4 words.{' '}
        {import.meta.env.DEV
          ? 'Originals stay on this computer; published ones show only the adapted text and a link.'
          : 'Tap the link under an article to read the original on its site.'}
      </p>
      {articles.length === 0 && (
        <p className="reading-disclaimer">
          No articles yet. Run <code>npm run reader:fetch</code>, then reload.
        </p>
      )}
      {articles.map((a) => (
        <div key={a.id} className="interest-item">
          <MenuItem
            label={coverageNote(a)}
            title={a.title}
            english={a.english}
            note={a.title_original}
            entry={progress[a.id]}
            onClick={() => setOpenId(a.id)}
          />
          <SourceLink article={a} />
        </div>
      ))}
    </section>
  )
}
