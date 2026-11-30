import { useState } from 'react'
import './Quiz.css'

const LETTERS = ['A', 'B', 'C', 'D']

// Multiple-choice questions about one text. Each answer is marked as soon as it is picked.
// When the last question is answered, onComplete(score, total) is called.
export default function Quiz({ questions, onComplete }) {
  // What the student picked: { question number: option number }
  const [picks, setPicks] = useState({})
  const answered = Object.keys(picks).length
  const score = questions.filter((q, i) => picks[i] === q.answer).length

  function pick(question, option) {
    // The first answer counts. "Try again" starts over.
    if (question in picks) return
    const next = { ...picks, [question]: option }
    setPicks(next)
    if (Object.keys(next).length === questions.length) {
      const finalScore = questions.filter((q, i) => next[i] === q.answer).length
      onComplete?.(finalScore, questions.length)
    }
  }

  return (
    <section className="quiz" lang="zh-CN">
      <h3 className="quiz-title">
        阅读理解 <span lang="en">Questions</span>
      </h3>
      <ol>
        {questions.map((q, i) => {
          const done = i in picks
          return (
            <li key={q.question} className="quiz-question">
              <p id={`quiz-${i}`}>
                {i + 1}. {q.question}
              </p>
              <div className="quiz-options" role="group" aria-labelledby={`quiz-${i}`}>
                {q.options.map((option, o) => {
                  const right = done && o === q.answer
                  const wrong = done && o === picks[i] && o !== q.answer
                  return (
                    <button
                      key={option}
                      type="button"
                      className={`quiz-option ${right ? 'right' : ''} ${wrong ? 'wrong' : ''}`}
                      // aria-disabled, not disabled, so keyboard focus stays on the button
                      aria-disabled={done}
                      aria-pressed={picks[i] === o}
                      onClick={() => pick(i, o)}
                    >
                      <strong>{LETTERS[o]}</strong>
                      <span>{option}</span>
                      {(right || wrong) && <span aria-label={right ? '正确' : '错误'}>{right ? '✓' : '✗'}</span>}
                    </button>
                  )
                })}
              </div>
              <div aria-live="polite">
                {done && (
                  <p className="quiz-feedback">
                    <strong>
                      {picks[i] === q.answer ? '答对了！' : `答错了。正确答案是 ${LETTERS[q.answer]}。`}
                    </strong>{' '}
                    {q.explanation}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <div className="quiz-footer">
        <p role="status">
          {answered === questions.length
            ? `得分 Score: ${score} / ${questions.length}`
            : `已回答 Answered: ${answered} / ${questions.length}`}
        </p>
        {answered > 0 && (
          <button type="button" className="quiz-retry" onClick={() => setPicks({})}>
            再做一次 Try again
          </button>
        )}
      </div>
    </section>
  )
}
