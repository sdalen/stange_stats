import type { Game, Line, Person } from '../types'
import { metricValue, total, type MetricKey } from './games'
import { SUGGEST_ALWAYS, SUGGEST_EXCLUDE } from '../config'

/** Standard: spillere med færre kamper enn dette tas ikke med (holder ute innlånte med 1–2 kamper). */
export const SUGGEST_MIN_GAMES = 3

export const SUGGESTIONS: { key: MetricKey; label: string }[] = [
  { key: 'pts', label: 'Flest poeng' },
  { key: 'g', label: 'Flest mål' },
  { key: 'pm', label: 'Høyest +/-' },
  { key: 'a', label: 'Flest assist' },
  { key: 'ppk', label: 'Flest poeng per kamp' },
  { key: 'gpk', label: 'Flest mål per kamp' },
  { key: 'shotPct', label: 'Høyest skuddprosent' },
  { key: 'onIce', label: 'Oftest på isen ved mål' },
]

/** Hvor mye spilleren heller mot venstre side: >0 venstre (LW/LD), <0 høyre (RW/RD). */
const leftLean = (p: Person) => (p.posCount.LW ?? 0) + (p.posCount.LD ?? 0) - (p.posCount.RW ?? 0) - (p.posCount.RD ?? 0)

/** Setter to spillere på venstre/høyre plass: den som oftest spiller venstre, får venstre side. */
function sides(a: Person | undefined, b: Person | undefined): [number, number] {
  if (!a || !b) return [a?.personId ?? 0, b?.personId ?? 0]
  return leftLean(a) >= leftLean(b) ? [a.personId, b.personId] : [b.personId, a.personId]
}

/**
 * Rangerer spillerne på valgt måletall over hele sesongen.
 * - Center: de fire beste blant spillere som spiller center (Person.center) får én rekke hver.
 * - Ving: de beste av de øvrige løperne, to per rekke, plassert på sin vanlige side (LW/RW).
 * - Backer: to per rekke, på sin vanlige side (LD/RD).
 * 5. rekke: de to neste løperne på rangeringen, på sin vanlige plass (LW, C eller RW).
 */
export function suggestLines(
  games: Game[],
  people: Map<number, Person>,
  key: MetricKey,
  plusMinus: Map<number, number>,
  minGames = SUGGEST_MIN_GAMES,
): Line[] {
  const all = games.flatMap((g) => [...g.players.values()])
  const ranked = [...people.values()]
    .map((person) => {
      const t = total(all.filter((p) => p.personId === person.personId), plusMinus)
      return { person, t, value: metricValue(t, key) }
    })
    .filter((r) => !SUGGEST_EXCLUDE.has(r.person.personId) && (r.t.gp >= minGames || SUGGEST_ALWAYS.has(r.person.personId)))
    .sort((a, b) => b.value - a.value || b.t.g + b.t.a - (a.t.g + a.t.a) || b.t.gp - a.t.gp)
    .map((r) => r.person)

  const forwards = ranked.filter((p) => !p.defense)
  const centers = forwards.filter((p) => p.center).slice(0, 4)
  const wings = forwards.filter((p) => !centers.includes(p))
  // Mangler det centre, tar de beste gjenværende løperne C-plassen (markeres i rekkevelgeren).
  while (centers.length < 4 && wings.length > 8) centers.push(wings.splice(8, 1)[0])
  const backs = ranked.filter((p) => p.defense)

  return [1, 2, 3, 4, 5].map((id) => {
    if (id === 5) {
      // 5. rekke: de to beste løperne som ikke fikk plass i 1.–4. rekke, på sin vanlige plass (LW, C, RW).
      const used = new Set([...centers.slice(0, 4), ...wings.slice(0, 8)])
      const extra = forwards.filter((p) => !used.has(p)).slice(0, 2)
      const fw = [0, 0, 0]
      for (const p of extra) {
        // Foretrukket plass først; en ving går heller til motsatt ving enn til C.
        const order = p.mainPos === 'C' ? [1, 0, 2] : p.mainPos === 'RW' ? [2, 0, 1] : [0, 2, 1]
        fw[order.find((i) => fw[i] === 0)!] = p.personId
      }
      while (fw.length && fw[fw.length - 1] === 0) fw.pop()
      return { id, forwards: fw, defense: [] }
    }
    const i = id - 1
    const [lw, rw] = sides(wings[i * 2], wings[i * 2 + 1])
    const [ld, rd] = sides(backs[i * 2], backs[i * 2 + 1])
    const trim = (xs: number[]) => {
      while (xs.length && xs[xs.length - 1] === 0) xs.pop()
      return xs
    }
    return { id, forwards: trim([lw, centers[i]?.personId ?? 0, rw]), defense: trim([ld, rd]) }
  })
}
