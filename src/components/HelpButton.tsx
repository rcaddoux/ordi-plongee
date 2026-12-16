import { useHelp } from './helpContext'

/** Petit bouton « ? » qui ouvre le mode d'emploi sur la section concernée. */
export function HelpButton({ section, label }: { section: string; label: string }) {
  const openHelp = useHelp()
  return (
    <button
      type="button"
      className="help-btn"
      title={`Aide : ${label}`}
      aria-label={`Aide : ${label} (mode d'emploi)`}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        openHelp(section)
      }}
    >
      ?
    </button>
  )
}
