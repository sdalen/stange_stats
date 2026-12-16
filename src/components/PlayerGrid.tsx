import { useEffect, useMemo, useState } from 'react'
import type { Game, Person } from '../types'
import { formatMetric, metricValue, total, METRICS, type MetricKey } from '../lib/games'
import { LINE_COLORS, SUGGEST_EXCLUDE } from '../config'

interface Props {
  games: Game[]
  people: Map<number, Person>
  metric: MetricKey
  metrics: MetricKey[]
  plusMinus: Map<number, number>
  /** Klikk på en måletall-kolonne gjør den til valgt måletall (farge i kampene) */
  onMetric: (k: MetricKey) => void
}

type SortKey = 'name' | 'gp' | MetricKey

/** Én rad per spiller: rekke + valgt måletall i hver kamp, og summer for valgte kamper. */
export function PlayerGrid({ games, people, metric, metrics, plusMinus, onMetric }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: metric,
    dir: 'desc',
  })
  // Bytter man måletall i verktøylinjen, sorteres det på det.
  useEffect(() => setSort((s) => (s.key === metric ? s : { key: metric, dir: 'desc' })), [metric])

  const clickSort = (key: SortKey) => {
    if (key !== 'name' && key !== 'gp') onMetric(key)
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }))
  }

  const rows = useMemo(() => {
    return [...people.values()]
      .filter((p) => !SUGGEST_EXCLUDE.has(p.personId))
      .map((person) => {
        const pgs = games.map((g) => g.players.get(person.personId))
        const t = total(
          pgs.filter((p) => p !== undefined),
          plusMinus,
        )
        return { person, pgs, t }
      })
      .filter((r) => r.t.gp > 0)
      .sort((a, b) => {
        const sign = sort.dir === 'asc' ? 1 : -1
        if (sort.key === 'name') return sign * a.person.lastName.localeCompare(b.person.lastName, 'nb')
        const va = sort.key === 'gp' ? a.t.gp : metricValue(a.t, sort.key)
        const vb = sort.key === 'gp' ? b.t.gp : metricValue(b.t, sort.key)
        return sign * (va - vb) || b.t.g + b.t.a - (a.t.g + a.t.a)
      })
  }, [games, people, plusMinus, sort])

  // Plassering etter valgt sortering; likt tall gir delt plass (1, 2, 2, 4). Navnesortering gir ingen plass.
  const sortVal = (t: (typeof rows)[number]['t']) => (sort.key === 'gp' ? t.gp : sort.key === 'name' ? 0 : metricValue(t, sort.key))
  const placeOf = (i: number) => {
    const v = sortVal(rows[i].t)
    return rows.findIndex((r) => sortVal(r.t) === v) + 1
  }

  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir === 'desc' ? ' ▼' : ' ▲') : '')
  const thSort = 'cursor-pointer select-none hover:text-ink'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-4 rounded-sm" style={{ background: LINE_COLORS[n] }} />
            {n}. rekke
          </span>
        ))}
        <span className="text-ink-3">·</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="num inline-flex h-5 w-9 items-center justify-center rounded text-[11px] font-semibold text-white" style={{ background: LINE_COLORS[1] }}>
            2/1
          </span>
          mål/assist i kampen
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="num inline-flex h-5 w-9 items-center justify-center rounded text-[11px] text-ink-3" style={{ boxShadow: `inset 0 0 0 1.5px ${LINE_COLORS[1]}` }}>
            0/0
          </span>
          spilte, ingen poeng
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex w-4 justify-center text-ink-3">·</span>
          ikke med
        </span>
      </div>
      {/* Mobil: én rad per spiller med en stripe av kampene under */}
      <div className="space-y-2 sm:hidden">
        <label className="flex items-center gap-2 text-xs text-ink-2">
          Sorter på
          <select
            value={sort.key}
            onChange={(e) => {
              const key = e.target.value as SortKey
              if (key !== 'name' && key !== 'gp') onMetric(key)
              setSort({ key, dir: key === 'name' ? 'asc' : 'desc' })
            }}
            className="rounded-lg border border-line-strong bg-surface px-2 py-1 text-xs font-medium text-ink"
          >
            <option value="name">Navn</option>
            <option value="gp">Kamper</option>
            {metrics.map((k) => (
              <option key={k} value={k}>
                {METRICS.find((m) => m.key === k)!.label}
              </option>
            ))}
          </select>
        </label>
        <ol className="divide-y divide-line">
          {rows.map(({ person, pgs, t }, i) => (
            <li key={person.personId} className="py-2">
              <div className="flex items-baseline gap-1.5">
                <span className="num w-6 text-right text-[11px] font-semibold text-ink-2">{sort.key === 'name' ? '' : `${placeOf(i)}.`}</span>
                <span className="num w-5 text-right text-[11px] text-ink-3">{person.number}</span>
                <span className={`font-medium ${person.defense ? 'text-ink-2' : 'text-ink'}`}>{person.short}</span>
                {person.defense && <span className="text-[10px] text-ink-2">B</span>}
                <span className="num ml-auto text-xs whitespace-nowrap text-ink-2">
                  {t.gp} k · <span className="font-semibold text-ink">{t.g + t.a} p</span> ({t.g}+{t.a})
                  {sort.key !== 'name' && sort.key !== 'gp' && sort.key !== 'pts' && (
                    <>
                      {' '}
                      · {METRICS.find((m) => m.key === sort.key)!.short} <span className="font-semibold text-ink">{formatMetric(metricValue(t, sort.key), sort.key)}</span>
                    </>
                  )}
                </span>
              </div>
              <div className="mt-1 grid gap-0.5 pl-12" style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))` }}>
                {pgs.map((p, gi) => {
                  const pts = p ? p.g + p.a : 0
                  return p?.line ? (
                    <span
                      key={games[gi].id}
                      className="num flex h-5 items-center justify-center rounded-sm text-[9px] font-semibold"
                      style={pts ? { background: LINE_COLORS[p.line], color: '#fff' } : { boxShadow: `inset 0 0 0 1.5px ${LINE_COLORS[p.line]}`, color: 'var(--color-ink-3)' }}
                      title={`${games[gi].date.slice(8, 10)}.${games[gi].date.slice(5, 7)} ${games[gi].opponent}: ${p.line}. rekke · ${p.g} mål, ${p.a} assist`}
                    >
                      {pts ? `${p.g}/${p.a}` : ''}
                    </span>
                  ) : (
                    <span key={games[gi].id} className="flex h-5 items-center justify-center text-ink-3">
                      ·
                    </span>
                  )
                })}
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="hidden overflow-x-auto sm:block">
        <table className="stick-first w-full text-xs">
          <thead>
            <tr className="text-[11px] tracking-[0.04em] text-ink-3">
              <th className={`px-1.5 py-1 text-left font-medium ${thSort}`} onClick={() => clickSort('name')}>
                Spiller{arrow('name')}
              </th>
              {games.map((g) => (
                <th key={g.id} className="num px-0.5 py-1 text-center font-normal" title={`${g.date} ${g.opponent} ${g.gf}–${g.ga}`}>
                  {g.date.slice(8, 10)}.{g.date.slice(5, 7)}
                </th>
              ))}
              <th className={`px-1.5 py-1 text-right font-medium ${thSort}`} onClick={() => clickSort('gp')} title="Kamper">
                K{arrow('gp')}
              </th>
              {metrics.map((k) => {
                const m = METRICS.find((x) => x.key === k)!
                return (
                  <th key={k} title={m.help} onClick={() => clickSort(k)} className={`px-1.5 py-1 text-right font-medium whitespace-nowrap ${thSort} ${k === metric ? 'text-ink' : ''}`}>
                    {m.short}
                    {arrow(k)}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ person, pgs, t }, i) => {
              return (
                <tr key={person.personId} className="border-t border-line/70 hover:bg-canvas/70">
                  <td className="px-1.5 py-0.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="num w-6 text-right text-[11px] font-semibold text-ink-2" title="Plassering etter valgt sortering (likt gir delt plass)">
                        {sort.key === 'name' ? '' : `${placeOf(i)}.`}
                      </span>
                      <span className="num w-5 text-right text-[11px] text-ink-3" title="Draktnummer">
                        {person.number}
                      </span>
                      <span className={`font-medium ${person.defense ? 'text-ink-2' : 'text-ink'}`}>{person.short}</span>
                      {person.defense && <span className="text-[10px] text-ink-2">B</span>}
                    </span>
                  </td>
                  {pgs.map((p, i) => {
                    const pts = p ? p.g + p.a : 0
                    return (
                      <td key={games[i].id} className="px-0.5 py-0.5 text-center">
                        {p?.line ? (
                          <span
                            className="num inline-flex h-5 w-9 items-center justify-center rounded text-[11px] font-semibold"
                            style={
                              pts
                                ? {
                                    background: LINE_COLORS[p.line],
                                    color: '#ffffff',
                                  }
                                : {
                                    boxShadow: `inset 0 0 0 1.5px ${LINE_COLORS[p.line]}`,
                                    color: 'var(--color-ink-3)',
                                    fontWeight: 500,
                                  }
                            }
                            title={`${games[i].opponent}: ${p.line}. rekke · ${p.g} mål, ${p.a} assist`}
                          >
                            {p.g}/{p.a}
                          </span>
                        ) : (
                          <span className="text-ink-3">·</span>
                        )}
                      </td>
                    )
                  })}
                  <td className="num px-1.5 py-0.5 text-right text-ink-2">{t.gp}</td>
                  {metrics.map((k) => (
                    <td key={k} className={`num px-1.5 py-0.5 text-right ${k === metric ? 'font-semibold text-ink' : ''}`}>
                      {formatMetric(metricValue(t, k), k)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
