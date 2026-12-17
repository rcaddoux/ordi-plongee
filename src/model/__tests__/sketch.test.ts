import { describe, expect, test } from 'vitest'
import { type SketchPoint, insertVertex, moveVertex, removeVertex, simplify, sketchToProfile } from '../sketch'

const opts = { maxDepth: 40, maxTime: 60 }

/** Tracé « à la main » : points tous les 0,05 min le long des sommets, avec un léger tremblement. */
function hand(vertices: [number, number][], jitter = 0.3): SketchPoint[] {
  let seed = 1
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2
  const pts: SketchPoint[] = []
  for (let i = 1; i < vertices.length; i++) {
    const [t0, d0] = vertices[i - 1]
    const [t1, d1] = vertices[i]
    const n = Math.max(2, Math.round((t1 - t0) / 0.05))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const f = k / n
      pts.push({ t: t0 + (t1 - t0) * f, d: d0 + (d1 - d0) * f + rnd() * jitter })
    }
  }
  return pts
}

describe('conversion du dessin en segments', () => {
  test('simplification : une droite bruitée se réduit à ses extrémités', () => {
    const line = Array.from({ length: 50 }, (_, i): [number, number] => [i / 49, 0.5 + (i % 2 ? 0.002 : -0.002)])
    expect(simplify(line, 0.01)).toHaveLength(2)
  })

  test('plongée carrée avec palier, tracée à la main', () => {
    const p = sketchToProfile(hand([[0, 0], [2, 30], [22, 30], [24.5, 5], [27.5, 5], [28, 0]]), opts)
    expect(p.map((s) => s.depth)).toEqual([30, 30, 5, 5, 0])
    const durations = p.map((s) => s.duration)
    ;[2, 20, 2.5, 3, 0.5].forEach((d, i) => expect(Math.abs(durations[i] - d)).toBeLessThanOrEqual(0.6))
    expect(durations.reduce((a, b) => a + b, 0)).toBeCloseTo(28, 0)
    // Durées arrondies à 0,1 min, sans résidu flottant
    for (const d of durations) expect(String(d)).toMatch(/^\d+(\.\d)?$/)
  })

  test('fond légèrement descendant : profondeur moyenne du tracé, pas celle de l’angle', () => {
    // Descente jusqu'à 25 m puis fond qui glisse de 25 à 25,5 m, avec tremblement
    const p = sketchToProfile(hand([[0, 0], [1.5, 25], [20, 25.5], [24, 5], [28, 5.3], [29, 0]], 0.4), {
      maxDepth: 30,
      maxTime: 60,
    })
    expect(p.map((s) => s.depth)).toEqual([25, 25, 5, 5, 0])
  })

  test('zone étroite (mobile) : un petit angle avant le fond ne crée pas de faux palier', () => {
    // Tracé au doigt sur 316 × 516 px (60 min × 30 m), tremblement de 1,5 px
    let seed = 3
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2
    const verts = [[0, 0], [1.5, 25], [20, 25.5], [24, 5], [28, 5.3], [29, 0]]
    const px: SketchPoint[] = []
    for (let i = 1; i < verts.length; i++)
      for (let k = 0; k < 25; k++) {
        const f = k / 25
        const [t0, d0] = verts[i - 1]
        const [t1, d1] = verts[i]
        px.push({ t: t0 + (t1 - t0) * f + (rnd() * 1.5 * 60) / 316, d: d0 + (d1 - d0) * f + (rnd() * 1.5 * 30) / 516 })
      }
    px.push({ t: 29, d: 0 })
    expect(sketchToProfile(px, { maxDepth: 30, maxTime: 60 }).map((s) => s.depth)).toEqual([25, 25, 5, 5, 0])
  })

  test("tracé arrêté au fond : le profil s'arrête en profondeur (l'ordinateur remontera)", () => {
    const p = sketchToProfile(hand([[0, 0], [2, 20], [30, 20]]), opts)
    expect(p.map((s) => s.depth)).toEqual([20, 20])
    expect(p[1].duration).toBeCloseTo(28, 0)
  })

  test('départ en profondeur : une descente depuis la surface est ajoutée', () => {
    const p = sketchToProfile([{ t: 5, d: 20 }, { t: 25, d: 20 }], opts)
    expect(p[0]).toEqual({ depth: 20, duration: 5 })
    expect(p[1]).toEqual({ depth: 20, duration: 20 })
  })

  test('départ en surface après 0 min : le tracé est ramené à la mise à l’eau', () => {
    const p = sketchToProfile([{ t: 4, d: 0 }, { t: 6, d: 20 }, { t: 16, d: 20 }], opts)
    expect(p[0]).toEqual({ depth: 20, duration: 2 })
  })

  test('retour en arrière dans le temps ignoré, profondeurs bornées', () => {
    const p = sketchToProfile([{ t: 0, d: 0 }, { t: 2, d: 55 }, { t: 1, d: 10 }, { t: 12, d: 55 }], opts)
    expect(p.every((s) => s.depth <= 40)).toBe(true)
    expect(p.map((s) => s.depth)).toEqual([40, 40])
  })

  test('tracé trop court : aucun segment', () => {
    expect(sketchToProfile([{ t: 1, d: 3 }], opts)).toEqual([])
  })
})

describe('édition des sommets', () => {
  const p = [
    { depth: 30, duration: 2 },
    { depth: 30, duration: 20 },
    { depth: 5, duration: 2.5 },
    { depth: 0, duration: 0.5 },
  ]

  test('déplacer un sommet recalcule les deux segments voisins', () => {
    // Fin du fond (sommet 2, à 22 min) déplacée à 23 min et 32 m
    const q0 = moveVertex(p, 2, 23.04, 31.6, 40)
    expect(q0[1]).toEqual({ depth: 32, duration: 21 })
    expect(q0[2]).toEqual({ depth: 5, duration: 1.5 })
    // Trop loin à droite : bloqué 0,1 min avant le sommet suivant (24,5 min)
    const q = moveVertex(p, 2, 25.04, 31.6, 40)
    expect(q[1]).toEqual({ depth: 32, duration: 22.4 })
    // Le sommet suivant (24,5 min) ne bouge pas : la remontée dure 24,5 − 25 → bornée à 0,1 min avant lui
    expect(q[2].depth).toBe(5)
    expect(q[2].duration).toBeCloseTo(0.1)
  })

  test('le temps reste entre les sommets voisins, la profondeur dans la zone', () => {
    const q = moveVertex(p, 2, 100, 99, 40)
    expect(q[1]).toEqual({ depth: 40, duration: 22.4 })
    expect(q[2].duration).toBeCloseTo(0.1)
    const r = moveVertex(p, 1, -5, -3, 40)
    expect(r[0]).toEqual({ depth: 0, duration: 0.1 })
    expect(r[1].duration).toBeCloseTo(21.9)
  })

  test('le dernier sommet peut aller au-delà, le profil s’allonge', () => {
    const q = moveVertex(p, 4, 40, 0, 40)
    expect(q[3]).toEqual({ depth: 0, duration: 15.5 })
  })

  test('ajouter un sommet coupe le segment en deux, sur le tracé', () => {
    // Remontée 30 → 5 m entre 22 et 24,5 min : sommet ajouté à 23 min (20 m)
    const q = insertVertex(p, 2, 23.02)!
    expect(q).toHaveLength(5)
    expect(q[2]).toEqual({ depth: 20, duration: 1 })
    expect(q[3]).toEqual({ depth: 5, duration: 1.5 })
    // Sur la descente depuis la surface (segment 0)
    expect(insertVertex(p, 0, 1)![0]).toEqual({ depth: 15, duration: 1 })
    // Le profil total ne change pas
    const sum = (l: { duration: number }[]) => l.reduce((a, s) => a + s.duration, 0)
    expect(sum(q)).toBeCloseTo(sum(p))
  })

  test('pas de sommet ajouté trop près d’une extrémité', () => {
    expect(insertVertex(p, 2, 22.02)).toBeNull()
    expect(insertVertex(p, 9, 1)).toBeNull()
  })

  test('supprimer un sommet fusionne les segments voisins', () => {
    expect(removeVertex(p, 3)).toEqual([
      { depth: 30, duration: 2 },
      { depth: 30, duration: 20 },
      { depth: 0, duration: 3 },
    ])
    expect(removeVertex(p, 4)).toHaveLength(3)
    expect(removeVertex([{ depth: 20, duration: 1 }], 1)).toHaveLength(1)
  })
})
