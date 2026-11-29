import { useEffect, useRef, useState } from 'react'

const POPUP_WIDTH = 240

// Opening quotes and brackets belong with the word after them.
const OPENING = /^[“‘《（]+$/
const PUNCTUATION = /^\p{P}+$/u

// Keeps punctuation on the same line as its word, so a line never starts with '。'.
// Returns groups of tokens: an opening quote joins the word after it,
// all other punctuation joins the word before it.
function toChunks(tokens) {
  const chunks = []
  let opening = []
  for (const token of tokens) {
    if (OPENING.test(token)) opening.push(token)
    else if (!PUNCTUATION.test(token) || chunks.length === 0) {
      chunks.push([...opening, token])
      opening = []
    } else chunks[chunks.length - 1].push(token)
  }
  return chunks
}

// Shows one text. Hover, tap or keyboard-focus a word to see its popup.
export default function TextReader({ text }) {
  const { title, english, glossary } = text
  const paragraphs = text.paragraphs.map(toChunks)
  // The word whose popup is showing, and where to draw it. null means no popup.
  const [active, setActive] = useState(null)
  const textRef = useRef(null)

  function show(id, word, element) {
    // Centre the popup under the word, but don't let it stick out of the left or right edge.
    const boxWidth = textRef.current.clientWidth
    const width = Math.min(POPUP_WIDTH, boxWidth)
    const centred = element.offsetLeft + element.offsetWidth / 2 - width / 2
    setActive({
      id,
      word,
      width,
      left: Math.max(0, Math.min(centred, boxWidth - width)),
      top: element.offsetTop + element.offsetHeight + 6,
    })
  }

  const hide = () => setActive(null)

  // While a popup is open, close it on Escape, on a tap outside the words,
  // or when the window changes size (the words move, so the position is out of date).
  useEffect(() => {
    if (!active) return
    const onKeyDown = (e) => e.key === 'Escape' && setActive(null)
    const onPointerDown = (e) => !e.target.closest('.reading-word') && setActive(null)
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
                      type="button"
                      className={`reading-word ${active?.id === id ? 'active' : ''}`}
                      aria-describedby={active?.id === id ? 'reading-popup' : undefined}
                      // A finger also "enters" an element, so only react to a real mouse here.
                      onPointerEnter={(e) =>
                        e.pointerType === 'mouse' && show(id, token, e.currentTarget)
                      }
                      onPointerLeave={(e) => e.pointerType === 'mouse' && hide()}
                      onClick={(e) => show(id, token, e.currentTarget)}
                      onFocus={(e) => show(id, token, e.currentTarget)}
                      onBlur={hide}
                    >
                      {token}
                    </button>
                  )
                })}
              </span>
            ))}
          </p>
        ))}

        {entry && (
          <div
            id="reading-popup"
            role="tooltip"
            className="reading-popup"
            style={{ left: active.left, top: active.top, width: active.width }}
          >
            <span className="reading-popup-top">
              <span className="reading-popup-word">{active.word}</span>
              <span className="reading-popup-pinyin" lang="zh-Latn">
                {entry[0]}
              </span>
            </span>
            {entry[1] && <span>{entry[1]}</span>}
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
