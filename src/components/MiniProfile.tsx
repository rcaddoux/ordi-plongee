import type { Dive } from '../model/dive'
import { fmtMinSec } from '../format'

interface Props {
  dive: Dive
  t: number
  /** Clic dans le mini profil : se placer à cet instant */
  onSeek: (t: number) => void
}

const W = 132
const H = 30
const PAD = 2

/** Mini visualisation du profil de plongée, sur le boîtier de l'ordinateur : progression du scénario. */
export function MiniProfile({ dive, t, onSeek }: Props) {
  const total = Math.max(dive.totalTime, 1e-6)
  const maxD = Math.max(dive.maxDepth, 1)
  const x = (tt: number) => PAD + (tt / total) * (W - 2 * PAD)
  const y = (d: number) => PAD + (d / maxD) * (H - 2 * PAD)

  // ~1 point par pixel suffit
  const step = Math.max(1, Math.floor(dive.samples.length / W))
  const pts = dive.samples.filter((_, i) => i % step === 0 || i === dive.samples.length - 1)
  const line = (list: typeof pts) => list.map((sm, i) => `${i ? 'L' : 'M'}${x(sm.t).toFixed(1)},${y(sm.depth).toFixed(1)}`).join('')
  const done = pts.filter((sm) => sm.t <= t + 1e-9)
  const tc = Math.min(t, total)

  return (
    <svg
      className="mini-profile"
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="slider"
      aria-label="Progression de la plongée"
      aria-valuemin={0}
      aria-valuemax={Math.round(total * 60)}
      aria-valuenow={Math.round(tc * 60)}
      aria-valuetext={`${fmtMinSec(tc)} sur ${fmtMinSec(total)}`}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        const px = ((e.clientX - r.left) / r.width) * W
        onSeek(Math.min(total, Math.max(0, ((px - PAD) / (W - 2 * PAD)) * total)))
      }}
    >
      <title>{`Progression : ${fmtMinSec(tc)} / ${fmtMinSec(total)} — cliquer pour s'y placer`}</title>
      <path className="mini-all" d={line(pts)} />
      {done.length > 1 && <path className="mini-done" d={line(done)} />}
      <line className="mini-cursor" x1={x(tc)} x2={x(tc)} y1={0} y2={H} />
    </svg>
  )
}
