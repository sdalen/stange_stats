import type { Game, Line, Person } from '../types'
import { formatMetric, metricValue, total, METRICS, type MetricKey } from '../lib/games'
import { LINE_COLORS } from '../config'
import { FORWARD_SLOTS, DEFENSE_SLOTS } from './LineupEditor'
import { LineDot } from './ui'

interface Props {
  games: Game[]
  lines: Line[]
  people: Map<number, Person>
  metrics: MetricKey[]
  withDefense: boolean
  plusMinus: Map<number, number>
}

/** Måletall som er summer, og der en andel av rekkas total gir mening. Snitt og +/- vises bare som tall. */
const SHARE_KEYS = new Set<MetricKey>(['g', 'a', 'pts', 'shots', 'onIce'])

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null)

/**
 * Hver spiller i rekka med sesongtallene sine og andelen av rekkas mål, poeng osv.
 * Rekkas total er summen av spillerne som telles med (løpere, og backer hvis det er valgt).
 */
export function LineBreakdown({ games, lines, people, metrics, withDefense, plusMinus }: Props) {
  const all = games.flatMap((g) => [...g.players.values()])
  const totalsOf = (ids: number[]) => total(all.filter((p) => ids.includes(p.personId)), plusMinus)

  const blocks = lines
    .map((line) => {
      const slots = [
        ...line.forwards.map((id, i) => ({ id, slot: FORWARD_SLOTS[i] ?? '+', back: false })),
        ...(withDefense ? line.defense.map((id, i) => ({ id, slot: DEFENSE_SLOTS[i] ?? '+', back: true })) : []),
      ].filter((s) => s.id)
      return { line, slots, lineTotals: totalsOf(slots.map((s) => s.id)) }
    })
    .filter((b) => b.slots.length > 0)

  const cols = metrics.map((k) => METRICS.find((m) => m.key === k)!)

  return (
    <div className="overflow-x-auto">
      <table className="stick-first w-full text-xs">
        <thead>
          <tr className="text-[11px] tracking-[0.06em] text-ink-3 uppercase">
            <th className="px-2 py-1 text-left font-medium">Spiller</th>
            <th className="px-2 py-1 text-right font-medium" title="Kamper">
              K
            </th>
            {cols.map((m) => (
              <th key={m.key} className="px-2 py-1 text-left font-medium" title={m.help}>
                {m.label}
                {SHARE_KEYS.has(m.key) && <span className="font-normal"> · andel</span>}
              </th>
            ))}
          </tr>
        </thead>
        {blocks.map(({ line, slots, lineTotals }) => (
          <tbody key={line.id} className="border-t border-line">
            {slots.map(({ id, slot, back }) => {
              const person = people.get(id)
              const t = totalsOf([id])
              return (
                <tr key={id} className="hover:bg-canvas/70">
                  <td className="px-2 py-1 whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <span className={`w-6 text-center text-[10px] font-bold ${slot === 'C' ? 'text-ink' : 'text-ink-3'}`}>{slot}</span>
                      <span className={`font-medium ${back ? 'text-ink-2' : 'text-ink'}`}>{person?.short ?? id}</span>
                    </span>
                  </td>
                  <td className="num px-2 py-1 text-right text-ink-2">{t.gp}</td>
                  {cols.map((m) => {
                    const v = metricValue(t, m.key)
                    const share = SHARE_KEYS.has(m.key) ? pct(v, metricValue(lineTotals, m.key)) : null
                    return (
                      <td key={m.key} className="px-2 py-1">
                        <div className="flex items-center gap-2">
                          <span className="num w-12 shrink-0 text-right font-medium text-ink">{formatMetric(v, m.key)}</span>
                          {SHARE_KEYS.has(m.key) && (
                            <span className="flex min-w-24 flex-1 items-center gap-1.5">
                              <span className="h-1.5 flex-1 rounded-full bg-line">
                                <span
                                  className="block h-1.5 rounded-full"
                                  style={{ width: `${share ?? 0}%`, background: LINE_COLORS[line.id] }}
                                />
                              </span>
                              <span className="num w-11 text-right whitespace-nowrap text-ink-2">{share === null ? '–' : `${share} %`}</span>
                            </span>
                          )}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            <tr className="bg-canvas/70 font-semibold" style={{ ['--row-tint' as string]: 'linear-gradient(rgb(244 244 242 / 0.7), rgb(244 244 242 / 0.7))' }}>
              <td className="px-2 py-1">
                <span className="inline-flex items-center gap-2 text-ink">
                  <LineDot id={line.id} className="ml-2 size-2.5" /> {line.id}. rekke totalt
                </span>
              </td>
              <td className="num px-2 py-1 text-right text-ink-2">{lineTotals.gp}</td>
              {cols.map((m) => (
                <td key={m.key} className="px-2 py-1">
                  <span className="num inline-block w-12 text-right text-ink">{formatMetric(metricValue(lineTotals, m.key), m.key)}</span>
                </td>
              ))}
            </tr>
          </tbody>
        ))}
      </table>
      <p className="mt-2 text-xs text-ink-2">Andel = spillerens del av rekkas total for måletallet.</p>
    </div>
  )
}
