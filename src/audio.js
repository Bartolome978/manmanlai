// All audio goes through this file. Today it uses the browser's built-in voice.
// Later it could play MP3 files instead, and nothing else in the app has to change.

// Does this browser support speech at all?
export function canSpeak() {
  return 'speechSynthesis' in window
}

// Say a word out loud in Mandarin.
export function speak(word) {
  if (!canSpeak()) return

  speechSynthesis.cancel() // stop anything still playing, so clicks don't queue up

  const utterance = new SpeechSynthesisUtterance(word.hanzi)
  utterance.lang = 'zh-CN' // Mandarin, mainland China
  utterance.rate = 0.8 // a bit slower than normal
  speechSynthesis.speak(utterance)
}