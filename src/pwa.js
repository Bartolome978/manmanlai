// Installs the service worker: the small helper script that lets the phone keep a copy of
// the app, open it offline, and fetch new versions by itself (see docs/deploy-phone.md).
//
// How an update arrives:
// 1. The app asks the site for a newer build when it opens, when you come back to it, and once
//    an hour while it stays open.
// 2. A newer build downloads in the background.
// 3. The new version needs one reload to show. That never happens while you are using the app
//    (it would lose a quiz half done). If it arrives before your first tap, the app reloads at
//    once; otherwise when you come back to it after a break of a few minutes, or when you tap
//    "Reload" on the note. After the reload it says
//    "New version loaded". Your progress is in localStorage, so it is kept either way.
//
// The service worker only exists in a build (`npm run build && npm run preview`, or the
// hosted site). With `npm run dev` this does nothing.
import { registerSW } from 'virtual:pwa-register'

const FLAG = 'manmanlai-updated'
const CHECK_EVERY = 60 * 60 * 1000 // ask the site for a new version once an hour while open
const AWAY_LONG_ENOUGH = 5 * 60 * 1000 // a break this long means nothing is half done

// A small note at the bottom of the screen. With `action`, it has a button and stays.
function showToast(message, action) {
  document.querySelector('.update-toast')?.remove()
  const toast = document.createElement('div')
  toast.className = 'update-toast'
  toast.setAttribute('role', 'status')
  toast.append(message)
  if (action) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = action.label
    button.addEventListener('click', action.onClick)
    toast.append(button)
  } else {
    setTimeout(() => toast.remove(), 4000)
  }
  document.body.appendChild(toast)
}

function reloadNow() {
  try {
    sessionStorage.setItem(FLAG, '1')
  } catch {
    // storage blocked: reload without the note
  }
  window.location.reload()
}

export function startServiceWorker() {
  // After an update reload, say what happened
  try {
    if (sessionStorage.getItem(FLAG)) {
      sessionStorage.removeItem(FLAG)
      showToast('新版本 · New version loaded')
    }
  } catch {
    // storage blocked: skip the note
  }

  let updateReady = false
  // Until the first tap or key press, nothing can be half done, so an update may reload at once.
  // (On opening the app, the new version is often found within a few seconds.)
  let touched = false
  const markTouched = () => (touched = true)
  window.addEventListener('pointerdown', markTouched, { once: true, capture: true })
  window.addEventListener('keydown', markTouched, { once: true, capture: true })
  let hiddenSince = document.hidden ? Date.now() : null

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenSince = Date.now()
      return
    }
    // Back after a real break, with a new version waiting: load it now, before anything starts
    const away = hiddenSince ? Date.now() - hiddenSince : 0
    hiddenSince = null
    if (updateReady && away >= AWAY_LONG_ENOUGH) reloadNow()
  })

  registerSW({
    immediate: true,
    // The new version is installed. Reload at once only if the app hasn't been used yet;
    // otherwise offer it, and load it after a break (above).
    onNeedReload() {
      updateReady = true
      if (!touched) reloadNow()
      else showToast('新版本 · New version ready', { label: 'Reload', onClick: reloadNow })
    },
    // An installed app can stay open for days, so look for updates now and then, not only at start
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine && !registration.installing) registration.update().catch(() => {})
      }
      setInterval(check, CHECK_EVERY)
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) check()
      })
    },
  })
}
