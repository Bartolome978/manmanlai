import { useEffect, useState } from 'react'
import decks from './data/decks.js'
import { canSpeak, speak } from './audio.js'
import MascotMessage, { MascotIcon } from './Mascot.jsx'
import Reading from './Reading.jsx'
import { loadLastDeckId, loadProgress, saveLastDeckId, saveProgress } from './storage.js'
import './App.css'

// Opens the deck you were studying last time, or the first deck (the main course) if that one is gone.
function loadDeckId() {
  const saved = loadLastDeckId()
  return decks.some((d) => d.id === saved) ? saved : decks[0].id
}

// Returns a new array with the items in random order.
function shuffle(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// Turns [deck, deck, deck] into [{ group: 'Starter', decks: [...] }, { group: 'HSK 5 上 …', decks: [...] }]
// so the Decks tab can show a heading for each unit.
function groupDecks(list) {
  const groups = []
  for (const d of list) {
    const last = groups[groups.length - 1]
    if (last && last.group === d.group) last.decks.push(d)
    else groups.push({ group: d.group, decks: [d] })
  }
  return groups
}

export default function App() {
  // progress looks like { 'hsk5-l1-03': 'known', 'hsk5-l2-10': 'learning', ... } keyed by word id
  const [progress, setProgress] = useState(loadProgress)
  // Which tab is open: 'study' (the flashcards) or 'decks' (the list of decks)
  const [view, setView] = useState('study')
  const [deckId, setDeckId] = useState(loadDeckId)
  const currentDeck = decks.find((d) => d.id === deckId)
  const words = currentDeck.words

  const [deck, setDeck] = useState(() => shuffle(words))
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [showPinyin, setShowPinyin] = useState(false)
  const [showVocabList, setShowVocabList] = useState(false)
  // Whether the Decks tab shows the archived (old HSK 5) decks. Open if you are studying one.
  const [showArchive, setShowArchive] = useState(() => Boolean(currentDeck.archived))

  useEffect(() => saveProgress(progress), [progress])
  useEffect(() => saveLastDeckId(deckId), [deckId])

  const card = deck[index]
  const finished = index >= deck.length
  const knownIn = (list) => list.filter((w) => progress[w.id] === 'known').length
  const knownCount = knownIn(words)
  const learntWords = words.filter((w) => progress[w.id] === 'known')
  const learningWords = words.filter((w) => progress[w.id] !== 'known')

  function mark(status) {
    setProgress({ ...progress, [card.id]: status })
    setFlipped(false)
    setIndex(index + 1)
  }

  function restart(onlyLearning) {
    const pool = onlyLearning ? words.filter((w) => progress[w.id] !== 'known') : words
    setDeck(shuffle(pool.length ? pool : words))
    setIndex(0)
    setFlipped(false)
  }

  function chooseDeck(chosen) {
    setDeckId(chosen.id)
    setDeck(shuffle(chosen.words))
    setIndex(0)
    setFlipped(false)
    setView('study')
  }

  // One unit heading and its decks, in the Decks tab
  function renderDeckGroup({ group, decks: list }) {
    return (
      <div key={group} className="deck-group">
        <h2 className="deck-group-title">{group}</h2>
        {list.map((d) => {
          const known = knownIn(d.words)
          const percent = Math.round((known / d.words.length) * 100)
          return (
            <button
              key={d.id}
              className={`deck-item ${d.id === deckId ? 'current' : ''}`}
              onClick={() => chooseDeck(d)}
            >
              <span className="deck-top">
                <span className="deck-label">{d.label}</span>
                {d.id === deckId && <span className="deck-badge">Studying</span>}
              </span>
              <span className="deck-title">{d.title}</span>
              <span className="deck-english">{d.english}</span>
              <span className="deck-bar" aria-hidden="true">
                <span className="deck-bar-fill" style={{ width: `${percent}%` }} />
              </span>
              <span className="deck-count">
                {known} / {d.words.length} known
              </span>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <main className="app">
      <header>
        <div className="brand">
          <MascotIcon size={44} />
          <h1>慢慢来</h1>
        </div>
        <p className="subtitle">màn màn lái · take it slow</p>
      </header>

      <nav className="tabs" role="tablist">
        <button
          role="tab"
          aria-selected={view === 'study'}
          className={`tab ${view === 'study' ? 'active' : ''}`}
          onClick={() => setView('study')}
        >
          学习 <span className="tab-en">Study</span>
        </button>
        <button
          role="tab"
          aria-selected={view === 'decks'}
          className={`tab ${view === 'decks' ? 'active' : ''}`}
          onClick={() => setView('decks')}
        >
          卡组 <span className="tab-en">Decks</span>
        </button>
        <button
          role="tab"
          aria-selected={view === 'reading'}
          className={`tab ${view === 'reading' ? 'active' : ''}`}
          onClick={() => setView('reading')}
        >
          阅读 <span className="tab-en">Reading</span>
        </button>
      </nav>

      {view === 'reading' ? (
        <Reading />
      ) : view === 'decks' ? (
        <section className="deck-list">
          {groupDecks(decks.filter((d) => !d.archived)).map(renderDeckGroup)}
          <button className="archive-toggle" onClick={() => setShowArchive(!showArchive)} aria-expanded={showArchive}>
            {showArchive ? 'Hide archive' : '存档 Archive · old HSK 5 decks'}
          </button>
          {showArchive && groupDecks(decks.filter((d) => d.archived)).map(renderDeckGroup)}
        </section>
      ) : (
        <>
          <button className="current-deck" onClick={() => setView('decks')}>
            <span className="current-deck-label">{currentDeck.label}</span>
            <span className="current-deck-title">{currentDeck.title}</span>
            <span className="current-deck-change">Change ›</span>
          </button>

          <div className="stats">
            <span>
              Known: <strong>{knownCount}</strong> / {words.length}
            </span>
            {!finished && (
              <span>
                Card {index + 1} of {deck.length}
              </span>
            )}
          </div>

          {finished ? (
            <section className="done">
              <MascotMessage title="做得好! Well done!">
                You went through all the cards. 慢慢来, one card at a time.
              </MascotMessage>
              <div className="actions">
                <button className="secondary" onClick={() => restart(false)}>
                  Practise all
                </button>
                <button className="primary" onClick={() => restart(true)}>
                  Practise ones I'm still learning
                </button>
              </div>
            </section>
          ) : (
            <>
              <button
                className={`card ${flipped ? 'flipped' : ''}`}
                onClick={() => setFlipped(!flipped)}
                aria-label={flipped ? 'Show the front' : 'Show the answer'}
              >
                <div className="card-inner">
                  <div className="card-face front">
                    <span className="pinyin-slot">
                      {showPinyin && <span className="pinyin">{card.pinyin}</span>}
                    </span>
                    <span className="hanzi">{card.hanzi}</span>
                    <span className="hint">Tap to flip</span>
                  </div>
                  <div className="card-face back">
                    <span className="hanzi small">{card.hanzi}</span>
                    <span className="pinyin">{card.pinyin}</span>
                    <span className="english">{card.english}</span>
                  </div>
                </div>
              </button>

              <div className="card-tools">

              <button
                className={`pinyin-toggle ${showPinyin ? 'on' : ''}`}
                onClick={() => setShowPinyin(!showPinyin)}
                aria-pressed={showPinyin}
              >
                <span className="pinyin-toggle-icon">拼</span>
                {showPinyin ? 'Hide pinyin' : 'Show pinyin'}
              </button>

              {canSpeak() && (
                  <button className="pinyin-toggle" onClick={() => speak(card)}>
                    <span className="pinyin-toggle-icon">🔊</span>
                    Listen
                  </button>
                )}
              </div>

              <div className="actions">
                <button className="secondary" onClick={() => mark('learning')} disabled={!flipped}>
                  Still learning
                </button>
                <button className="primary" onClick={() => mark('known')} disabled={!flipped}>
                  Got it ✓
                </button>
              </div>
              {/* A panel that folds open and closed. The header bar is the button. */}
              <section className={`vocab-panel ${showVocabList ? 'open' : ''}`}>
                <button
                  className="vocab-header"
                  onClick={() => setShowVocabList(!showVocabList)}
                  aria-expanded={showVocabList}
                  aria-controls="vocab-body"
                >
                  <span className="vocab-title">
                    词汇 <span className="vocab-title-en">Vocabulary</span>
                  </span>
                  <span className="vocab-total">{words.length} words</span>
                  <svg className="vocab-chevron" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                {showVocabList && (
                  <div className="vocab" id="vocab-body">
                    <section className="vocab-column">
                      <h3>
                        Learnt <span className="vocab-count">{learntWords.length}</span>
                      </h3>
                      <ul className="vocab-list">
                        {learntWords.map((w) => (
                          <li key={w.id}>
                            <span className="vocab-hanzi">{w.hanzi}</span>
                            <span className="vocab-pinyin">{w.pinyin}</span>
                            <span className="vocab-english">{w.english}</span>
                            <button className="vocab-speak" onClick={() => speak(w)} aria-label={`Play ${w.hanzi}`}>🔊</button>
                          </li>
                        ))}
                      </ul>
                    </section>
  
                    <section className="vocab-column">
                      <h3>
                        Still learning <span className="vocab-count">{learningWords.length}</span>
                      </h3>
                      <ul className="vocab-list">
                        {learningWords.map((w) => (
                          <li key={w.id}>
                            <span className="vocab-hanzi">{w.hanzi}</span>
                            <span className="vocab-pinyin">{w.pinyin}</span>
                            <span className="vocab-english">{w.english}</span>
                            <button className="vocab-speak" onClick={() => speak(w)} aria-label={`Play ${w.hanzi}`}>🔊</button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}
    </main>
  )
}
