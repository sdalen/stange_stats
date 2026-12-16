import type { Game, Line, Person } from '../types'
import { formatMetric, metricValue, total, METRICS, type MetricKey } from '../lib/games'
import { SUGGEST_EXCLUDE } from '../config'
import { LineDot } from './ui'

interface Props {
  games: Game[]
  people: Map<number, Person>
  lines: Line[]
  plusMinus: Map<number, number>
  /** Måletallet spillerne rangeres på */
  metric: MetricKey
  /** Kampgrensen forslaget ble laget med; spillere under den merkes */
  minGames?: number
}

/** Spillerne som ikke står i rekkene over, rangert på måletallet, med rekka de oftest gikk i. */
export function OutsideList({ games, people, lines, plusMinus, metric, minGames }: Props) {
  const inLines = new Set(lines.flatMap((l) => [...l.forwards, ...l.defense]).filter(Boolean))
  const all = games.flatMap((g) => [...g.players.values()])
  const rows = [...people.values()]
    .filter((p) => !inLines.has(p.personId) && !SUGGEST_EXCLUDE.has(p.personId))
    .map((person) => {
      const mine = all.filter((x) => x.personId === person.personId)
      const t = total(mine, plusMinus)
      const lc = new Map<number, number>()
      for (const r of mine) if (r.line) lc.set(r.line, (lc.get(r.line) ?? 0) + 1)
      const usualLine = [...lc].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null
      return { person, value: metricValue(t, metric), gp: t.gp, usualLine }
    })
    .filter((r) => r.gp > 0)
    .sort((a, b) => b.value - a.value || b.gp - a.gp)
  if (!rows.length) return null
  const label = METRICS.find((m) => m.key === metric)?.label ?? metric

  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">
        Utenfor rekkene · rangert på {label.toLowerCase()} · ({rows.length})
      </p>
      <ol className="flex flex-wrap gap-2 text-sm">
        {rows.map((r, i) => (
          <li key={r.person.personId} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1">
            <span className="num text-xs text-ink-3">{i + 1}.</span>
            <span className={`font-medium ${r.person.defense ? 'text-ink-2' : 'text-ink'}`}>{r.person.short}</span>
            {r.person.defense && <span className="text-[10px] text-ink-2">B</span>}
            {r.usualLine && (
              <span className="inline-flex items-center gap-1 text-xs text-ink-3">
                <LineDot id={r.usualLine} className="size-1.5" />
                {r.usualLine}. rekke
              </span>
            )}
            <span className="num text-xs text-ink-2">
              · <span className="font-semibold text-ink">{formatMetric(r.value, metric)}</span> · {r.gp} k
              {minGames && r.gp < minGames && <span className="ml-1 rounded bg-amber-500/15 px-1 py-px text-[10px] font-medium text-amber-800">under {minGames} k</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
