/** 12.5 → "12:30" */
export function fmtMinSec(min: number): string {
  const total = Math.max(0, Math.round(min * 60))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** Minutes entières arrondies au supérieur (affichage d'un ordinateur). */
export function fmtMinCeil(min: number): string {
  return String(Math.max(0, Math.ceil(min - 1e-6)))
}

export function fmtDepth(d: number): string {
  return Math.max(0, d).toFixed(1)
}

export function pct(f: number): number {
  return Math.round(f * 100)
}

/** 75.4 min → "1:15" (heures:minutes) */
export function fmtHourMin(min: number): string {
  const total = Math.max(0, Math.floor(min + 1e-9))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
