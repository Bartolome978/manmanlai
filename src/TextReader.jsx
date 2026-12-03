import { useEffect, useRef, useState } from 'react'

const POPUP_WIDTH = 240

// If there is less room than this below a word, the popup opens above it instead.
const POPUP_ROOM = 160

// A token can carry a sense after '#', as in '上#previous': the text shows '上', and the
// popup uses the glossary entry '上#previous'. That way one word can have a different popup
// wherever it has a different meaning.
const shown = (token) => token.split('#')[0]

// Keeps punctuation on the same line as its word, so a line never starts with '。'.
// Returns groups of tokens: an opening quote joins the word after it,
// all other punctuation joins the word before it.
function toChunks(paragraph, glossary) {
  const chunks = []
  let opening = []
  for (const token of paragraph.split('|')) {
    if (token === '“') opening.push(token)
    else if (glossary[token] || chunks.length === 0) {
      chunks.push([...opening, token])
      opening = []
    } else chunks[chunks.length - 1].push(token)
  }
  return chunks
}

// Shows one text. Hover, tap or keyboard-focus a word to see its popup.
// A text may have `notes`, one per paragraph: { translation, explanation }, shown under it.
// A text may have `translation`, one English string per paragraph. It stays hidden until the
// reader shows it, all at once with the "Show English" button or one paragraph with its "EN" button.
export default function TextReader({ text }) {
  const { title, english, glossary, notes, translation } = text
  // For each paragraph, whether its English is showing
  const [revealed, setRevealed] = useState(() => text.paragraphs.map(() => false))
  const allRevealed = revealed.every(Boolean)
  const revealOne = (p) => setRevealed((r) => r.map((on, i) => (i === p ? !on : on)))
  const paragraphs = text.paragraphs.map((p) => toChunks(p, glossary))
  // The word whose popup is showing, and where to draw it. null means no popup.
  const [active, setActive] = useState(null)
  const textRef = useRef(null)

  function show(id, word, element) {
    // Centre the popup under the word, but don't let it stick out of the left or right edge.
    const boxWidth = textRef.current.clientWidth
    const width = Math.min(POPUP_WIDTH, boxWidth)
    const centred = element.offsetLeft + element.offsetWidth / 2 - width / 2
    const box = element.getBoundingClientRect()
    const roomBelow = window.innerHeight - box.bottom
    const above = roomBelow < POPUP_ROOM && box.top > roomBelow
    setActive({
      id,
      word,
      width,
      left: Math.max(0, Math.min(centred, boxWidth - width)),
      above,
      top: above ? element.offsetTop - 6 : element.offsetTop + element.offsetHeight + 6,
    })
  }

  const hide = () => setActive(null)

  // When the mouse leaves a word, go back to the word that has keyboard focus, if any.
  function leave() {
    const focused = document.activeElement
    if (textRef.current.contains(focused) && focused.matches('.reading-word:focus-visible'))
      show(focused.dataset.id, focused.dataset.token, focused)
    else hide()
  }

  // While a popup is open, close it on Escape, on a tap outside the words,
  // or when the window changes size (the words move, so the position is out of date).
  useEffect(() => {
    if (!active) return
    const onKeyDown = (e) => e.key === 'Escape' && setActive(null)
    const onPointerDown = (e) => !e.target.closest('.reading-word, .reading-popup') && setActive(null)
    const onResize = () => setActive(null)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', onResize)
    }
  }, [active])

  const entry = active && glossary[active.word]

  return (
    <>
      <header className="reading-header">
        <h2 lang="zh-CN">{title}</h2>
        <p>{english}</p>
      </header>

      {translation && (
        <button
          type="button"
          className="reading-english-toggle"
          aria-pressed={allRevealed}
          onClick={() => setRevealed(revealed.map(() => !allRevealed))}
        >
          {allRevealed ? 'Hide English' : 'Show English'}
        </button>
      )}

      <article className="reading-text" lang="zh-CN" ref={textRef}>
        {paragraphs.map((chunks, p) => (
          <p key={p}>
            {chunks.map((chunk, c) => (
              <span key={c} className="reading-chunk">
                {chunk.map((token, t) => {
                  if (!glossary[token]) return token
                  const id = `${p}-${c}-${t}`
                  return (
                    <button
                      key={id}
                      data-id={id}
                      data-token={token}
                      type="button"
                      className={`reading-word ${active?.id === id ? 'active' : ''}`}
                      aria-describedby={active?.id === id ? 'reading-popup' : undefined}
                      // A finger also "enters" an element, so only react to a real mouse here.
                      onPointerEnter={(e) =>
                        e.pointerType === 'mouse' && show(id, token, e.currentTarget)
                      }
                      onPointerLeave={(e) => e.pointerType === 'mouse' && leave()}
                      onClick={(e) => show(id, token, e.currentTarget)}
                      onFocus={(e) => show(id, token, e.currentTarget)}
                      onBlur={hide}
                    >
                      {shown(token)}
                    </button>
                  )
                })}
              </span>
            ))}
            {translation && (
              <button
                type="button"
                className="reading-english-one"
                aria-pressed={revealed[p]}
                aria-label={revealed[p] ? 'Hide English for this paragraph' : 'Show English for this paragraph'}
                onClick={() => revealOne(p)}
              >
                EN
              </button>
            )}
            {translation && revealed[p] && (
              <span className="reading-note" lang="en">
                {translation[p]}
              </span>
            )}
            {notes?.[p] && (
              <span className="reading-note" lang="en">
                <span>{notes[p].translation}</span>
                {notes[p].explanation && <span className="reading-note-explanation">{notes[p].explanation}</span>}
              </span>
            )}
          </p>
        ))}

        {entry && (
          <div
            id="reading-popup"
            role="tooltip"
            className="reading-popup"
            style={{
              left: active.left,
              top: active.top,
              width: active.width,
              transform: active.above ? 'translateY(-100%)' : undefined,
            }}
            // Tapping the popup must not take focus from the word, which would close it.
            onMouseDown={(e) => e.preventDefault()}
          >
            <span className="reading-popup-top">
              <span className="reading-popup-word">{shown(active.word)}</span>
              <span className="reading-popup-pinyin" lang="zh-Latn">
                {entry[0]}
              </span>
            </span>
            <span>{entry[1]}</span>
            <span className="reading-popup-english" lang="en">
              {entry[2]}
            </span>
          </div>
        )}
      </article>

      <p className="reading-hint">Hover over or tap a word to see its meaning.</p>
    </>
  )
}
