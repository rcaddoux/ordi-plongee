import { useEffect } from 'react'

/** Alarmes de l'ordinateur, par ordre de priorité décroissante. */
export type AlarmKind = 'ceiling' | 'fast' | 'ppo2'

/** Motif sonore : bips [fréquence (Hz), début (s), durée (s)] répétés toutes les `period` s. */
const PATTERNS: Record<AlarmKind, { period: number; beeps: [number, number, number][] }> = {
  // Plafond / palier : deux tons alternés, lents
  ceiling: { period: 1.2, beeps: [[1800, 0, 0.25], [1350, 0.32, 0.25]] },
  // Vitesse : bips aigus rapprochés
  fast: { period: 0.7, beeps: [[2600, 0, 0.07], [2600, 0.14, 0.07], [2600, 0.28, 0.07]] },
  // ppO₂ : bip long
  ppo2: { period: 1.6, beeps: [[2200, 0, 0.45]] },
}

let ctx: AudioContext | null = null

/**
 * Crée ou réveille le contexte audio. Les navigateurs n'autorisent le son qu'après une action
 * de l'utilisateur : à appeler depuis un gestionnaire de clic (lecture, bouton son).
 */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
  } catch {
    // Web Audio indisponible : alarmes visuelles seulement
  }
}

function playPattern(kind: AlarmKind) {
  if (!ctx || ctx.state !== 'running') return
  const now = ctx.currentTime
  for (const [freq, start, dur] of PATTERNS[kind].beeps) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.value = freq
    // Enveloppe courte pour éviter les clics
    gain.gain.setValueAtTime(0, now + start)
    gain.gain.linearRampToValueAtTime(0.06, now + start + 0.01)
    gain.gain.setValueAtTime(0.06, now + start + dur - 0.01)
    gain.gain.linearRampToValueAtTime(0, now + start + dur)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now + start)
    osc.stop(now + start + dur + 0.02)
  }
}

/** Joue le motif de l'alarme en boucle tant qu'elle est active et que le son est permis. */
export function useAlarmSound(kind: AlarmKind | null, enabled: boolean) {
  useEffect(() => {
    if (!kind || !enabled) return
    playPattern(kind)
    const id = window.setInterval(() => playPattern(kind), PATTERNS[kind].period * 1000)
    return () => window.clearInterval(id)
  }, [kind, enabled])
}
