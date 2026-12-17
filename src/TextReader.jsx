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

// A paragraph that starts with the token '##' is a subheading inside the text.
const HEADING = '##|'
const isHeading = (paragraph) => paragraph.startsWith(HEADING)

// Shows one text. Hover, tap or keyboard-focus a word to see its popup.
// A text may have `notes`, one per paragraph: { translation, explanation }, shown under it.
// A text may also have `translation`, one English string per paragraph. Then a button
// shows it in a second column, to the right of the Chinese.
export default function TextReader({ text }) {
  const { title, english, glossary, notes, translation } = text
  const paragraphs = text.paragraphs.map((p) => toChunks(isHeading(p) ? p.slice(HEADING.length) : p, glossary))
  const headings = text.paragraphs.map(isHeading)
  // A translation that doesn't match the text paragraph for paragraph would line up wrongly
  const hasTranslation = translation?.length === paragraphs.length
  const [showTranslation, setShowTranslation] = useState(false)
  const translated = hasTranslation && showTranslation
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

      {hasTranslation && (
        <button
          type="button"
          className={`pinyin-toggle reading-translate ${translated ? 'on' : ''}`}
          aria-pressed={translated}
          onClick={() => {
            setActive(null) // the words move, so an open popup would be in the wrong place
            setShowTranslation(!translated)
          }}
        >
          <span className="pinyin-toggle-icon">译</span>
          {translated ? 'Hide translation' : 'Show translation'}
        </button>
      )}

      <article
        className={`reading-text ${translated ? 'with-translation' : ''}`}
        lang="zh-CN"
        ref={textRef}
      >
        {paragraphs.map((chunks, p) => (
          // One row per paragraph: the Chinese, and when the translation is on, the English beside it
          <div key={p} className="reading-row">
            <p className={headings[p] ? 'reading-subheading' : undefined} role={headings[p] ? 'heading' : undefined} aria-level={headings[p] ? 3 : undefined}>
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
              {notes?.[p] && (
                <span className="reading-note" lang="en">
                  <span>{notes[p].translation}</span>
                  {notes[p].explanation && <span className="reading-note-explanation">{notes[p].explanation}</span>}
                </span>
              )}
            </p>
            {translated && (
              <p className="reading-translation" lang="en">
                {translation[p]}
              </p>
            )}
          </div>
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
