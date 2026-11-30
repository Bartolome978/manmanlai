// Everything the app saves goes through this file, and nothing else touches storage.
// Today it uses the browser's localStorage. To move to a database later (SQLite on the
// phone, or a cloud database for syncing), rewrite the functions below and leave the
// rest of the app alone.
//
// What is saved:
//   progress: { [wordId]: 'known' | 'learning' }   e.g. { 'hsk5-l1-03': 'known' }
//   last deck: the id of the deck you were studying, e.g. 'hsk5-l2'
//
// As database tables that would be roughly:
//   word_progress(word_id TEXT PRIMARY KEY, status TEXT)
//   settings(key TEXT PRIMARY KEY, value TEXT)

const PROGRESS_KEY = 'manmanlai-progress'
const DECK_KEY = 'manmanlai-deck'

// Storage can be blocked or broken (private browsing, full disk). The app still works
// without it, it just won't remember anything, so every read and write is guarded.
function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore: see above
  }
}

// The starter words used to have ids 1, 2, 3… They are now 'starter-01', 'starter-02'…
// This renames any progress saved under the old ids so it is not lost.
function upgradeOldIds(progress) {
  const upgraded = {}
  for (const [id, status] of Object.entries(progress)) {
    const newId = /^\d+$/.test(id) ? `starter-${id.padStart(2, '0')}` : id
    upgraded[newId] = status
  }
  return upgraded
}

export function loadProgress() {
  try {
    const saved = JSON.parse(read(PROGRESS_KEY))
    return saved && typeof saved === 'object' ? upgradeOldIds(saved) : {}
  } catch {
    return {}
  }
}

export function saveProgress(progress) {
  write(PROGRESS_KEY, JSON.stringify(progress))
}

export function loadLastDeckId() {
  return read(DECK_KEY)
}

export function saveLastDeckId(deckId) {
  write(DECK_KEY, deckId)
}

// ---- Reading progress ----
// Saved separately from the flashcard progress, under its own key, one entry per text:
//   { [textId]: { read: true, best: 5, total: 6, date: '2026-11-30' } }
// textId is the lesson's deck id (e.g. 'hsk5-l1') or 'story' for the short story.
// `read` means the student pressed "Mark as read" (or finished the quiz).
// `best`, `total` and `date` appear once the quiz has been completed: the best score so far,
// the number of questions, and the day that best score was reached.
//
// As a database table that would be roughly:
//   reading_progress(text_id TEXT PRIMARY KEY, read INTEGER, best INTEGER, total INTEGER, date TEXT)

const READING_KEY = 'manmanlai-reading'

// Saved data can be old or damaged, so each entry keeps only the fields that have the
// right type. Anything else is dropped, and an entry with nothing left is dropped too.
const isCount = (value) => Number.isInteger(value) && value >= 0

function cleanReadingEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null
  const clean = {}
  if (typeof entry.read === 'boolean') clean.read = entry.read
  if (isCount(entry.best)) clean.best = entry.best
  if (isCount(entry.total)) clean.total = entry.total
  if (typeof entry.date === 'string') clean.date = entry.date
  return Object.keys(clean).length > 0 ? clean : null
}

export function loadReadingProgress() {
  try {
    const saved = JSON.parse(read(READING_KEY))
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    const progress = {}
    for (const [id, entry] of Object.entries(saved)) {
      const clean = cleanReadingEntry(entry)
      if (clean) progress[id] = clean
    }
    return progress
  } catch {
    return {}
  }
}

export function saveReadingProgress(progress) {
  write(READING_KEY, JSON.stringify(progress))
}
