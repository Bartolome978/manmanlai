import { useLayoutEffect, useRef, useState } from 'react'
import decks from './data/decks.js'
import hsk4Texts from './data/hsk4Texts.js'
import hsk5Texts, { glossary as hsk5Glossary } from './data/hsk5Texts.js'
import interestArticles from './data/localArticles.js'
import InterestReader from './InterestReader.jsx'
import story, { glossary as storyGlossary } from './data/reading.js'
import translations from './data/translations.js'
import MascotMessage from './Mascot.jsx'
import Quiz from './Quiz.jsx'
import TextReader from './TextReader.jsx'
import { loadReadingProgress, saveReadingProgress } from './storage.js'
import './Reading.css'

// The id the short story's progress is saved under
const STORY_ID = 'story'
const storyText = { ...story, glossary: storyGlossary, translation: translations[STORY_ID] }

const disclaimerFor = (level) =>
  `These texts use at least 90% of each ${level} lesson’s vocabulary list, but they are not the original textbook texts.`

// The theme and lesson number of each text come from that lesson's flashcard deck,
// and so does the title, unless the text has its own.
function toLessons(texts, defaultGlossary) {
  return texts.map((text) => {
    const deck = decks.find((d) => d.id === text.lesson)
    const { title = deck.title, english = deck.english, paragraphs, questions, glossary = defaultGlossary } = text
    return {
      id: deck.id,
      theme: deck.group,
      label: deck.label,
      title,
      english,
      paragraphs,
      translation: translations[deck.id],
      questions,
      glossary,
    }
  })
}

// Each course is one list of texts. The main course comes first; archived courses only
// show in the menu after pressing "Archive".
const courses = [
  {
    id: 'hsk4',
    label: 'New HSK 4 texts',
    title: '新HSK 4 阅读',
    english: 'New HSK 4 reading (book 4A)',
    disclaimer: disclaimerFor('New HSK 4'),
    lessons: toLessons(hsk4Texts),
  },
  {
    id: 'hsk5',
    archived: true,
    label: 'HSK 5 texts · archived',
    title: 'HSK 5 阅读',
    english: 'Old HSK 5 reading',
    disclaimer: disclaimerFor('HSK 5'),
    lessons: toLessons(hsk5Texts, hsk5Glossary),
  },
]

// Where a text stands, from its saved entry (see storage.js):
// 'pending' (not finished yet), 'read' (read, questions not done) or 'done' (questions done)
function statusOf(entry) {
  if (entry?.best != null) return 'done'
  if (entry?.read) return 'read'
  return 'pending'
}

// The best score as '5/6', or just '5' if the number of questions was not saved
const scoreOf = (entry) => (entry.total != null ? `${entry.best}/${entry.total}` : `${entry.best}`)

// Today as YYYY-MM-DD in the student's own time zone
const today = () => new Date().toLocaleDateString('en-CA')

// The badge in the corner of a text in the list. Pending texts have none.
function StatusBadge({ entry }) {
  const status = statusOf(entry)
  if (status === 'done')
    return (
      <span className="reading-badge is-done" title={entry.date ? `Best score, ${entry.date}` : 'Best score'}>
        ✓ {scoreOf(entry)}
      </span>
    )
  if (status === 'read') return <span className="reading-badge is-read">已读 Read</span>
  return null
}

// A big button in a menu. It reuses the look of the deck list.
export function MenuItem({ label, title, english, entry, note, onClick }) {
  return (
    <button type="button" className={`deck-item reading-item is-${statusOf(entry)}`} onClick={onClick}>
      <span className="deck-top">
        <span className="deck-label">{label}</span>
        <StatusBadge entry={entry} />
      </span>
      <span className="deck-title" lang="zh-CN">
        {title}
      </span>
      <span className="deck-english">{english}</span>
      {note && <span className="deck-count">{note}</span>}
    </button>
  )
}

// Under a text: a "Mark as read" button, or what has been achieved and a way to reset it.
export function TextStatus({ entry, onMarkRead, onReset }) {
  const status = statusOf(entry)
  if (status === 'pending')
    return (
      <div className="reading-status">
        <button type="button" className="reading-mark" onClick={onMarkRead}>
          读完了 Mark as read
        </button>
      </div>
    )

  function confirmReset() {
    if (window.confirm('Mark this text as not read? Its best score will be forgotten.')) onReset()
  }

  return (
    <div className={`reading-status is-${status}`}>
      <span>
        {status === 'done'
          ? `✓ 已完成 Done · best ${scoreOf(entry)}${entry.date ? ` on ${entry.date}` : ''}`
          : '✓ 已读 Read · questions not done yet'}
      </span>
      <button type="button" className="reading-reset" onClick={confirmReset}>
        重置 Reset
      </button>
    </div>
  )
}

export function BackButton({ children, onClick }) {
  return (
    <button type="button" className="reading-back" onClick={onClick}>
      ‹ {children}
    </button>
  )
}

export default function Reading() {
  // Which screen is showing: 'menu', a course id (its list of texts), 'story', or a lesson id
  const [screen, setScreen] = useState('menu')
  // Whether the menu shows the archived courses
  const [showArchive, setShowArchive] = useState(false)
  // How far down the list of texts was scrolled, so that going back returns to the same place
  const listScroll = useRef(0)
  // What has been read and solved: { [text id]: entry } (see storage.js)
  const [progress, setProgress] = useState(loadReadingProgress)
  // Goes up on every Reset. It is part of the quiz's key, so a reset quiz starts empty.
  const [resets, setResets] = useState(0)

  const openCourse = courses.find((c) => c.id === screen)

  // A new screen starts at the top. The list returns to where you left it.
  useLayoutEffect(() => {
    window.scrollTo(0, openCourse ? listScroll.current : 0)
  }, [screen, openCourse])

  // Changes one text's entry and saves. `change` gets the old entry and returns the new one,
  // or null to forget the text.
  function updateEntry(id, change) {
    const entry = change(progress[id])
    const next = { ...progress }
    if (entry) next[id] = entry
    else delete next[id]
    setProgress(next)
    saveReadingProgress(next)
  }

  const markRead = (id) => updateEntry(id, (entry) => ({ ...entry, read: true }))
  function reset(id) {
    updateEntry(id, () => null)
    setResets((n) => n + 1)
  }

  // Finishing the questions also marks the text as read. Only a better score replaces the best.
  function finishQuiz(id, score, total) {
    updateEntry(id, (entry) =>
      entry?.best != null && entry.best >= score
        ? { ...entry, read: true }
        : { ...entry, read: true, best: score, total, date: today() },
    )
  }

  const doneIn = (lessons) => lessons.filter((l) => statusOf(progress[l.id]) === 'done').length

  function openLesson(id) {
    listScroll.current = window.scrollY
    setScreen(id)
  }

  function courseItem(course) {
    return (
      <MenuItem
        key={course.id}
        label={course.label}
        title={course.title}
        english={course.english}
        note={`${doneIn(course.lessons)} of ${course.lessons.length} done`}
        onClick={() => {
          listScroll.current = 0
          setScreen(course.id)
        }}
      />
    )
  }

  if (screen === 'menu') {
    return (
      <section className="deck-list">
        {courses.filter((c) => !c.archived).map(courseItem)}
        <MenuItem
          label="Short story"
          title={story.title}
          english={story.english}
          entry={progress[STORY_ID]}
          onClick={() => setScreen('story')}
        />
        {/* Local articles from `npm run reader:fetch`. The public build has none, so it hides this. */}
        {(interestArticles.length > 0 || import.meta.env.DEV) && (
          <MenuItem
            label="Interest reader"
            title="兴趣阅读"
            english="Real articles, adapted to your level"
            note={`${interestArticles.length} articles`}
            onClick={() => setScreen('interest')}
          />
        )}
        <button className="archive-toggle" onClick={() => setShowArchive(!showArchive)} aria-expanded={showArchive}>
          {showArchive ? 'Hide archive' : '存档 Archive · old HSK 5 texts'}
        </button>
        {showArchive && courses.filter((c) => c.archived).map(courseItem)}
      </section>
    )
  }

  // The interest reader (its list, and the article that is open)
  if (screen === 'interest') {
    return (
      <InterestReader
        progress={progress}
        resets={resets}
        onBack={() => setScreen('menu')}
        onMarkRead={markRead}
        onReset={reset}
        onQuizDone={finishQuiz}
      />
    )
  }

  if (openCourse) {
    const { lessons, disclaimer } = openCourse
    const done = doneIn(lessons)
    const readOnly = lessons.filter((l) => statusOf(progress[l.id]) === 'read').length
    const themes = [...new Set(lessons.map((l) => l.theme))]
    return (
      <section className="deck-list">
        <BackButton onClick={() => setScreen('menu')}>Reading</BackButton>
        <p className="reading-disclaimer">{disclaimer}</p>
        {done === lessons.length && (
          <div className="reading-all-done">
            <MascotMessage title="全部完成! All texts done!">
              You read every text and answered every question. 慢慢来, keep going.
            </MascotMessage>
          </div>
        )}
        <div className="reading-summary">
          <span>
            <strong>
              {done} of {lessons.length} done
            </strong>
            {readOnly > 0 && ` · ${readOnly} read, questions still to do`}
          </span>
          <span className="deck-bar" aria-hidden="true">
            <span className="deck-bar-fill" style={{ width: `${(100 * done) / lessons.length}%` }} />
          </span>
        </div>
        {themes.map((theme) => (
          <div key={theme} className="deck-group">
            <h2 className="deck-group-title">{theme}</h2>
            {lessons
              .filter((l) => l.theme === theme)
              .map((l) => (
                <MenuItem
                  key={l.id}
                  label={l.label}
                  title={l.title}
                  english={l.english}
                  entry={progress[l.id]}
                  onClick={() => openLesson(l.id)}
                />
              ))}
          </div>
        ))}
      </section>
    )
  }

  const course = courses.find((c) => c.lessons.some((l) => l.id === screen))
  const lesson = course?.lessons.find((l) => l.id === screen)
  const id = lesson ? lesson.id : STORY_ID
  return (
    <section className="reading">
      <BackButton onClick={() => setScreen(course ? course.id : 'menu')}>
        {course ? course.title : 'Reading'}
      </BackButton>
      <TextReader text={lesson ?? storyText} />
      <TextStatus entry={progress[id]} onMarkRead={() => markRead(id)} onReset={() => reset(id)} />
      {lesson && <p className="reading-disclaimer">{course.disclaimer}</p>}
      {lesson && (
        <Quiz
          key={`${lesson.id}-${resets}`}
          questions={lesson.questions}
          onComplete={(score, total) => finishQuiz(lesson.id, score, total)}
        />
      )}
    </section>
  )
}
