import { useLayoutEffect, useRef, useState } from 'react'
import decks from './data/decks.js'
import hsk5Texts, { glossary as hsk5Glossary } from './data/hsk5Texts.js'
import story, { glossary as storyGlossary } from './data/reading.js'
import Quiz from './Quiz.jsx'
import TextReader from './TextReader.jsx'
import './Reading.css'

const storyText = { ...story, glossary: storyGlossary }

// The theme, lesson number and title of each text come from that lesson's flashcard deck.
const lessons = hsk5Texts.map(({ lesson, paragraphs, questions }) => {
  const { group, label, title, english } = decks.find((d) => d.id === lesson)
  return { id: lesson, theme: group, label, title, english, paragraphs, questions, glossary: hsk5Glossary }
})
const themes = [...new Set(lessons.map((l) => l.theme))]

// A big button in a menu. It reuses the look of the deck list.
function MenuItem({ label, title, english, onClick }) {
  return (
    <button type="button" className="deck-item" onClick={onClick}>
      <span className="deck-label">{label}</span>
      <span className="deck-title" lang="zh-CN">
        {title}
      </span>
      <span className="deck-english">{english}</span>
    </button>
  )
}

function BackButton({ children, onClick }) {
  return (
    <button type="button" className="reading-back" onClick={onClick}>
      ‹ {children}
    </button>
  )
}

export default function Reading() {
  // Which screen is showing: 'menu', 'hsk5' (list of texts), 'story', or a lesson id
  const [screen, setScreen] = useState('menu')
  // How far down the list of texts was scrolled, so that going back returns to the same place
  const listScroll = useRef(0)

  // A new screen starts at the top. The list returns to where you left it.
  useLayoutEffect(() => {
    window.scrollTo(0, screen === 'hsk5' ? listScroll.current : 0)
  }, [screen])

  function openLesson(id) {
    listScroll.current = window.scrollY
    setScreen(id)
  }

  if (screen === 'menu') {
    return (
      <section className="deck-list">
        <MenuItem
          label="HSK 5 texts"
          title="HSK 5 阅读"
          english="HSK 5 reading"
          onClick={() => {
            listScroll.current = 0
            setScreen('hsk5')
          }}
        />
        <MenuItem
          label="Short story"
          title={story.title}
          english={story.english}
          onClick={() => setScreen('story')}
        />
      </section>
    )
  }

  if (screen === 'hsk5') {
    return (
      <section className="deck-list">
        <BackButton onClick={() => setScreen('menu')}>Reading</BackButton>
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
                  onClick={() => openLesson(l.id)}
                />
              ))}
          </div>
        ))}
      </section>
    )
  }

  const lesson = lessons.find((l) => l.id === screen)
  return (
    <section className="reading">
      <BackButton onClick={() => setScreen(lesson ? 'hsk5' : 'menu')}>
        {lesson ? 'HSK 5 reading' : 'Reading'}
      </BackButton>
      <TextReader text={lesson ?? storyText} />
      {lesson && <Quiz key={lesson.id} questions={lesson.questions} />}
    </section>
  )
}
