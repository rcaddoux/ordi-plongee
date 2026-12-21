import { useState } from 'react'

/** Affichage d'un nombre à 2 décimales au plus, avec la virgule française. */
const fmtInput = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/** Lecture d'une saisie avec virgule ou point décimal ; NaN si invalide. */
const parseNum = (s: string) => (/^\s*-?\d*([.,]\d*)?\s*$/.test(s) && /\d/.test(s) ? parseFloat(s.replace(',', '.')) : NaN)

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

interface Props {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  /** Pas des flèches ↑ / ↓ (Maj : dixième de ce pas) */
  step?: number
  ariaLabel: string
  title?: string
  className?: string
  onFocus?: () => void
  /** Touche Entrée (Maj+Entrée : back = true) */
  onEnter?: (input: HTMLInputElement, back: boolean) => void
}

/**
 * Champ numérique de l'éditeur de profil : accepte la virgule, sélectionne son contenu au focus,
 * flèches ↑ / ↓ pour ajuster (±step, ±step/10 avec Maj), Entrée pour passer au champ suivant.
 * La valeur est transmise à chaque frappe valide ; le texte saisi est conservé tant que le champ a le focus.
 */
export function NumField({ value, onChange, min, max, step = 1, ariaLabel, title, className, onFocus, onEnter }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (v: number) => {
    const c = clamp(Math.round(v * 100) / 100, min, max)
    onChange(c)
    return c
  }
  return (
    <input
      type="text"
      inputMode="decimal"
      enterKeyHint="next"
      autoComplete="off"
      role="spinbutton"
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-label={ariaLabel}
      title={title}
      className={className}
      value={draft ?? fmtInput(value)}
      onFocus={(e) => {
        const el = e.currentTarget
        requestAnimationFrame(() => el.select())
        onFocus?.()
      }}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value)
        const v = parseNum(e.target.value)
        if (Number.isFinite(v)) commit(v)
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          const cur = draft !== null && Number.isFinite(parseNum(draft)) ? parseNum(draft) : value
          const d = (e.shiftKey ? step / 10 : step) * (e.key === 'ArrowUp' ? 1 : -1)
          const c = commit(cur + d)
          setDraft(fmtInput(c))
        } else if (e.key === 'Enter') {
          e.preventDefault()
          setDraft(null)
          onEnter?.(e.currentTarget, e.shiftKey)
        }
      }}
    />
  )
}
