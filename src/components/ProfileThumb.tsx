import type { ProfileSegment } from '../model/dive'

/** Vignette de la courbe d'un profil saisi (sans la remontée calculée : un trait pointillé rejoint la surface). */
export function ProfileThumb({ profile, w = 56, h = 20 }: { profile: ProfileSegment[]; w?: number; h?: number }) {
  const total = profile.reduce((a, sg) => a + sg.duration, 0) || 1
  const last = profile.at(-1)?.depth ?? 0
  // La remontée finale (si le profil s'arrête en profondeur) est représentée à 10 m/min
  const tail = last / 10
  const span = total + tail
  const maxD = Math.max(1, ...profile.map((sg) => sg.depth))
  const x = (t: number) => 1 + (t / span) * (w - 2)
  const y = (d: number) => 1 + (d / maxD) * (h - 2)
  let t = 0
  let d = `M${x(0)},${y(0)}`
  for (const sg of profile) {
    t += sg.duration
    d += `L${x(t).toFixed(1)},${y(sg.depth).toFixed(1)}`
  }
  return (
    <svg className="profile-thumb" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} />
      {last > 0 && <path className="thumb-tail" d={`M${x(t).toFixed(1)},${y(last).toFixed(1)}L${x(span).toFixed(1)},${y(0)}`} />}
    </svg>
  )
}
