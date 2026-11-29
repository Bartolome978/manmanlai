import { useState } from 'react'
import story, { glossary as storyGlossary } from './data/reading.js'
import textbookTexts from './data/textbook.js'
import TextReader from './TextReader.jsx'
import './Reading.css'

const storyText = {
  ...story,
  glossary: storyGlossary,
  paragraphs: story.paragraphs.map((p) => p.split('|')),
}

// A big button in a menu. It reuses the look of the deck list.
function MenuItem({ label, title, english, ...props }) {
  return (
    <button type="button" className="deck-item" {...props}>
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

  if (screen === 'menu') {
    return (
      <section className="deck-list">
        <MenuItem
          label="Textbook"
          title="HSK 5 阅读"
          english="HSK 5 reading"
          onClick={() => setScreen('hsk5')}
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
    const themes = [...new Set(textbookTexts.map((t) => t.theme))]
    return (
      <section className="deck-list">
        <BackButton onClick={() => setScreen('menu')}>Reading</BackButton>
        {textbookTexts.length === 0 && (
          <p className="reading-empty">
            No textbook texts on this computer yet. They are private files that are not part of the
            app’s public code. See the README to add your own.
          </p>
        )}
        {themes.map((theme) => (
          <div key={theme} className="deck-group">
            <h2 className="deck-group-title">{theme}</h2>
            {textbookTexts
              .filter((t) => t.theme === theme)
              .map((t) => (
                <MenuItem
                  key={t.id}
                  label={t.paragraphs.length ? t.label : `${t.label} · text not added yet`}
                  title={t.title}
                  english={t.english}
                  disabled={!t.paragraphs.length}
                  onClick={() => setScreen(t.id)}
                />
              ))}
          </div>
        ))}
      </section>
    )
  }

  const text = textbookTexts.find((t) => t.id === screen)
  return (
    <section className="reading">
      <BackButton onClick={() => setScreen(text ? 'hsk5' : 'menu')}>
        {text ? 'HSK 5 reading' : 'Reading'}
      </BackButton>
      <TextReader text={text ?? storyText} />
    </section>
  )
}
