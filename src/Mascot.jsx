// The app's mascot. The picture is a plain SVG file; Vite turns the import into a URL.
// To try another concept, change the import to './assets/mascot/sloth.svg' or
// './assets/mascot/snail.svg' and the name below. Nothing else needs to change.
import picture from './assets/mascot/red-panda.svg'
import './Mascot.css'

export const MASCOT_NAME = '慢慢 Mànman'

// Just the picture. It is decorative (the text next to it says what is going on),
// so screen readers skip it.
export function MascotIcon({ size = 40, className = '' }) {
  return <img className={`mascot-icon ${className}`} src={picture} width={size} height={size} alt="" />
}

// A bigger mascot with a short line of encouragement, for empty and finished screens.
export default function MascotMessage({ title, children }) {
  return (
    <div className="mascot-message">
      <MascotIcon size={120} />
      <div>
        {title && <p className="mascot-title">{title}</p>}
        {children && <p className="mascot-text">{children}</p>}
      </div>
    </div>
  )
}
