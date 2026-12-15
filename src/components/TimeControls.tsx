import { fmtMinSec } from '../format'

interface Props {
  t: number
  total: number
  playing: boolean
  speed: number
  onSeek: (t: number) => void
  onPlay: (p: boolean) => void
  onSpeed: (s: number) => void
}

const SPEEDS = [1, 10, 30, 60, 120]

export function TimeControls({ t, total, playing, speed, onSeek, onPlay, onSpeed }: Props) {
  const seek = (v: number) => onSeek(Math.min(total, Math.max(0, v)))
  return (
    <div className="timebar">
      <div className="time-buttons">
        <button className="btn btn-sm" onClick={() => seek(0)} aria-label="Revenir au début" title="Début">⏮</button>
        <button className="btn btn-sm" onClick={() => seek(t - 1)} aria-label="Reculer d'une minute" title="−1 min">−1'</button>
        <button className="btn btn-sm btn-primary" onClick={() => onPlay(!playing)} aria-label={playing ? 'Pause' : 'Lecture'} title={playing ? 'Pause' : 'Lecture'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <button className="btn btn-sm" onClick={() => seek(t + 1)} aria-label="Avancer d'une minute" title="+1 min">+1'</button>
        <select className="speed-select" value={speed} onChange={(e) => onSpeed(Number(e.target.value))} aria-label="Vitesse de lecture">
          {SPEEDS.map((s) => (
            <option key={s} value={s}>×{s}</option>
          ))}
        </select>
      </div>
      <div className="time-slider">
        <span className="mono">{fmtMinSec(t)}</span>
        <input
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={t}
          aria-label="Instant de la plongée"
          onChange={(e) => seek(Number(e.target.value))}
        />
        <span className="mono muted">{fmtMinSec(total)}</span>
      </div>
    </div>
  )
}
