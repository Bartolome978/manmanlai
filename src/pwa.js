// Installs the service worker: the small helper script that lets the phone keep a copy of
// the app, open it offline, and fetch new versions by itself (see docs/deploy-phone.md).
//
// How an update arrives: each time the app opens, the browser checks the site for a newer
// build. If there is one, it downloads in the background; when it is ready the page reloads
// once and shows "New version loaded". Your progress is in localStorage, so it is kept.
//
// The service worker only exists in a build (`npm run build && npm run preview`, or the
// hosted site). With `npm run dev` this does nothing.
import { registerSW } from 'virtual:pwa-register'

const FLAG = 'manmanlai-updated'

function showToast(message) {
  const toast = document.createElement('div')
  toast.className = 'update-toast'
  toast.setAttribute('role', 'status')
  toast.textContent = message
  document.body.appendChild(toast)
  setTimeout(() => toast.remove(), 4000)
}

export function startServiceWorker() {
  // After the reload below, say what happened
  try {
    if (sessionStorage.getItem(FLAG)) {
      sessionStorage.removeItem(FLAG)
      showToast('新版本 · New version loaded')
    }
  } catch {
    // storage blocked: skip the note
  }

  registerSW({
    immediate: true,
    onNeedReload() {
      try {
        sessionStorage.setItem(FLAG, '1')
      } catch {
        // ignore
      }
      window.location.reload()
    },
  })
}
