import type { Game, Line, Person } from '../types'
import { LineDot, placeColor } from './ui'

interface Props {
  games: Game[]
  lines: Line[]
  people: Map<number, Person>
  withDefense: boolean
  basis: 'pts' | 'g'
  /** Fjern spilleren med flest poeng/mål i perioden fra hver rekke (rekker med minst to spillere) */
  withoutTop: boolean
}

const SLOT = ['LW', 'C', 'RW']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des']

/**
 * Rekkene i oppsettet, kamp for kamp: hver spillers poeng (eller mål) i kampen, uansett hvilken rekke han faktisk gikk i,
 * legges sammen til en sum for rekka. Rekkene rangeres så mot hverandre i hver kamp (delt plass ved likt).
 */
export function LineupHistory({ games, lines, people, withDefense, basis, withoutTop }: Props) {
  const val = (g: Game, id: number) => {
    const p = g.players.get(id)
    if (!p) return null
    return basis === 'g' ? p.g : p.g + p.a
  }
  const periodTotal = (id: number) => games.reduce((s, g) => s + (val(g, id) ?? 0), 0)
  const rows = lines
    .map((line) => {
      const all = (withDefense ? [...line.forwards, ...line.defense] : line.forwards).filter(Boolean)
      // Toppspilleren: flest poeng/mål i perioden (ved likt: den første i rekka).
      const top = withoutTop && all.length > 1 ? all.reduce((best, id) => (periodTotal(id) > periodTotal(best) ? id : best)) : null
      return { line, all, ids: all.filter((id) => id !== top), removed: top }
    })
    .filter((r) => r.ids.length > 0)

  // Per kamp: rekkas sum (null = ingen av spillerne spilte) og plass blant rekkene som var med.
  const perGame = games.map((g) => {
    const sums = rows.map((r) => {
      const vs = r.ids.map((id) => val(g, id)).filter((v) => v !== null)
      return vs.length ? vs.reduce((s, v) => s + v, 0) : null
    })
    const present = sums.filter((s) => s !== null)
    const distinct = [...new Set(present)].sort((a, b) => b - a)
    return sums.map((s) => (s === null ? null : { sum: s, place: present.filter((o) => o > s).length + 1, color: placeColor(distinct.indexOf(s), distinct.length) }))
  })

  const summary = rows.map((_, ri) => {
    const cells = perGame.map((pg) => pg[ri]).filter((c) => c !== null)
    const counts = [1, 2, 3, 4, 5].map((p) => cells.filter((c) => c.place === p).length)
    return {
      counts,
      n: cells.length,
      total: cells.reduce((s, c) => s + c.sum, 0),
      avg: cells.length ? cells.reduce((s, c) => s + c.place, 0) / cells.length : NaN,
    }
  })
  // Samlet plass etter rekkas sum (poengsummen), så snittplass ved likt.
  const order = rows.map((_, i) => i).sort((a, b) => summary[b].total - summary[a].total || summary[a].avg - summary[b].avg)
  const totals = [...new Set(order.map((i) => summary[i].total))]
  const unit = basis === 'g' ? 'mål' : 'p'
  const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(1).replace('.', ',') : '–')
  const name = (id: number) => people.get(id)?.short ?? '?'

  return (
    <div className="space-y-5">
      {/* Mobil: kort per rekke med plasseringsfordeling og en fargestripe per kamp */}
      <div className="space-y-2 sm:hidden">
        {order.map((ri) => {
          const { line, ids, removed } = rows[ri]
          const s = summary[ri]
          const c = placeColor(totals.indexOf(s.total), totals.length)
          const place = order.filter((o) => summary[o].total > s.total).length + 1
          return (
            <div key={line.id} className="rounded-xl border border-line p-3" style={{ background: `${c}0f`, boxShadow: `inset 4px 0 0 ${c}` }}>
              <div className="flex items-start gap-2 pl-1">
                <span className="num w-8 text-xl font-bold" style={{ color: c }}>
                  {place}.
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-semibold text-ink">
                    <LineDot id={line.id} />
                    {line.id}. rekke
                  </div>
                  <div className="text-[11px] leading-snug text-ink-2">
                    {ids.map(name).join(', ')}
                    {removed && <span className="ml-1.5 text-ink-3 line-through">{name(removed)}</span>}
                  </div>
                </div>
                <div className="text-right">
                  <div className="num text-xl font-bold text-ink">{s.total}</div>
                  <div className="text-[10px] text-ink-3">{unit}</div>
                </div>
              </div>
              {/* Fordeling av plasseringene: 1. (grønn) → 5. (rød) */}
              <div className="mt-2 flex h-5 overflow-hidden rounded-md pl-1">
                {s.counts.map((x, i) =>
                  x ? (
                    <div
                      key={i}
                      className="num flex items-center justify-center text-[10px] font-bold text-white"
                      style={{ width: `${(x / s.n) * 100}%`, background: placeColor(i, 5) }}
                      title={`${x} kamper som nr. ${i + 1}`}
                    >
                      {x}
                    </div>
                  ) : null,
                )}
              </div>
              <div className="mt-0.5 pl-1 text-[10px] text-ink-3">
                {s.counts.map((x, i) => (x ? `${x}× nr. ${i + 1}` : null)).filter(Boolean).join(' · ')} · {s.n} kamper
              </div>
              {/* Kamp for kamp */}
              <div className="mt-2 grid gap-0.5 pl-1" style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))` }}>
                {perGame.map((pg, gi) => {
                  const cell = pg[ri]
                  return (
                    <div
                      key={games[gi].id}
                      className="num flex h-6 items-center justify-center rounded-sm text-[10px] font-bold"
                      style={cell ? { background: cell.color, color: '#fff' } : { background: 'var(--color-line)', color: 'var(--color-ink-3)' }}
                      title={`${games[gi].date.slice(8, 10)}.${games[gi].date.slice(5, 7)} ${games[gi].opponent}${cell ? `: nr. ${cell.place}, ${cell.sum} ${unit}` : ': ikke med'}`}
                    >
                      {cell ? cell.sum : '·'}
                    </div>
                  )
                })}
                {games.map((g) => (
                  <div key={g.id} className="num text-center text-[8px] leading-tight text-ink-3">
                    {Number(g.date.slice(8, 10))}
                  </div>
                ))}
                {games.map((g, gi) => (
                  <div key={g.id} className="overflow-visible text-[8px] leading-tight font-semibold whitespace-nowrap text-ink-2">
                    {gi === 0 || games[gi - 1].date.slice(5, 7) !== g.date.slice(5, 7) ? MONTHS[Number(g.date.slice(5, 7)) - 1] : ''}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
        <div className="flex items-baseline justify-between px-1 pt-1 text-sm">
          <span className="font-semibold text-ink-2">Totalt</span>
          <span className="num">
            <span className="text-lg font-bold text-ink">{summary.reduce((sum, x) => sum + x.total, 0)}</span>
            {withoutTop && <span className="text-ink-3"> / {rows.reduce((sum, r) => sum + r.all.reduce((t, id) => t + periodTotal(id), 0), 0)}</span>}
          </span>
        </div>
        <p className="px-1 text-[10px] text-ink-3">Ruter = rekkas {unit} i hver kamp (under: dato og måned), farget etter plass i kampen: grønn best, rød dårligst.</p>
      </div>
      {/* Oppsummering: plasseringer og sum for hele perioden */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="stick-first w-full min-w-[760px] table-fixed border-collapse text-sm">
          <colgroup>
            <col className="w-44 sm:w-64 lg:w-auto" />
            <col className="w-28" />
            <col className="w-6" />
            <col className="w-16" />
            <col className="w-16" />
            <col className="w-16" />
            <col className="w-16" />
            <col className="w-16" />
            <col className="w-20" />
            <col className="w-24" />
          </colgroup>
          <thead>
            <tr className="border-b border-line text-[11px] tracking-[0.06em] text-ink-3 uppercase">
              <th className="px-2 pb-2 text-left font-semibold">Plass · rekke</th>
              <th className="px-2 pb-2 text-right font-semibold">Sum {unit}</th>
              <th className="w-6" />
              {[1, 2, 3, 4, 5].map((p) => (
                <th key={p} className="px-2 pb-2 text-center font-semibold">
                  <span style={{ color: placeColor(p - 1, 5) }}>{p}.</span>
                </th>
              ))}
              <th className="px-2 pb-2 text-right font-semibold">Kamper</th>
              <th className="px-2 pb-2 text-right font-semibold" title="Snittet av rekkas plass i kampene (lavest er best)">
                Snittplass
              </th>
            </tr>
          </thead>
          <tbody>
            {order.map((ri) => {
              const { line, ids, removed } = rows[ri]
              const s = summary[ri]
              const c = placeColor(totals.indexOf(s.total), totals.length)
              const place = order.filter((o) => summary[o].total > s.total).length + 1
              return (
                <tr key={line.id} className="border-b border-line last:border-0" style={{ background: `${c}0f` }}>
                  <td className="px-2 py-2.5" style={{ boxShadow: `inset 4px 0 0 ${c}`, ['--row-tint' as string]: `linear-gradient(${c}0f, ${c}0f)` }}>
                    <div className="flex items-center gap-2 pl-2">
                      <span className="num w-9 shrink-0 text-lg font-bold" style={{ color: c }}>
                        {place}.
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-medium text-ink">
                          <LineDot id={line.id} />
                          {line.id}. rekke
                          {order.filter((o) => summary[o].total === s.total).length > 1 && <span className="text-[10px] font-normal text-ink-3">delt</span>}
                        </div>
                        <div className="text-[11px] leading-snug text-ink-2 lg:truncate">
                          {ids.map(name).join(', ')}
                          {removed && (
                            <span className="ml-1.5 text-ink-3 line-through" title={`Tatt ut: ${periodTotal(removed)} ${unit} i perioden`}>
                              {name(removed)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="num px-2 py-2.5 text-right text-lg font-bold text-ink">{s.total}</td>
                  <td />
                  {s.counts.map((x, i) => (
                    <td key={i} className="px-2 py-2.5 text-center">
                      {x ? (
                        <span
                          className="num inline-flex h-7 min-w-8 items-center justify-center rounded-md px-2 font-bold"
                          style={{ background: `${placeColor(i, 5)}24`, color: placeColor(i, 5), boxShadow: `inset 0 0 0 1px ${placeColor(i, 5)}55` }}
                        >
                          {x}
                        </span>
                      ) : (
                        <span className="text-ink-3">·</span>
                      )}
                    </td>
                  ))}
                  <td className="num px-2 py-2.5 text-right text-ink-2">{s.n}</td>
                  <td className="num px-2 py-2.5 text-right text-ink-2">{fmt(s.avg)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line-strong">
              <td className="px-2 py-2.5 pl-[3.25rem] text-xs font-semibold whitespace-nowrap text-ink-2">Totalt</td>
              <td className="num px-2 py-2.5 text-right whitespace-nowrap">
                <span className="text-lg font-bold text-ink">{summary.reduce((sum, x) => sum + x.total, 0)}</span>
                {withoutTop && (
                  <span className="text-sm font-medium text-ink-3" title="Totalt med toppscorerne">
                    {' '}
                    / {rows.reduce((sum, r) => sum + r.all.reduce((t, id) => t + periodTotal(id), 0), 0)}
                  </span>
                )}
              </td>
              <td colSpan={8} />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Kamp for kamp: rekkas plass og sum, og hver spillers bidrag */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="stick-first w-full min-w-[900px] table-fixed border-collapse text-xs">
          <colgroup>
            <col className="w-36 sm:w-44" />
            {games.map((g) => (
              <col key={g.id} />
            ))}
            <col className="w-14" />
          </colgroup>
          <thead>
            <tr className="text-[11px] tracking-[0.04em] text-ink-3">
              <th className="px-1.5 py-1 text-left font-medium">Rekke / spiller</th>
              {games.map((g) => (
                <th key={g.id} className="num px-0.5 py-1 text-center font-normal" title={`${g.date} ${g.opponent} ${g.gf}–${g.ga}`}>
                  {g.date.slice(8, 10)}.{g.date.slice(5, 7)}
                </th>
              ))}
              <th className="px-1.5 py-1 text-right font-medium">Sum</th>
            </tr>
          </thead>
          {order.map((ri) => {
            const { line, all, removed } = rows[ri]
            return (
              <tbody key={line.id} className="border-t-2 border-line">
                <tr>
                  <td className="px-1.5 pt-2 pb-1 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                      <LineDot id={line.id} className="size-2" />
                      {line.id}. rekke
                    </span>
                  </td>
                  {perGame.map((pg, gi) => {
                    const c = pg[ri]
                    return (
                      <td key={games[gi].id} className="px-0.5 pt-2 pb-1 text-center">
                        {c ? (
                          <span
                            className="num inline-flex h-6 w-12 items-center justify-center gap-1 rounded font-semibold text-white"
                            style={{ background: c.color }}
                            title={`${games[gi].opponent}: nr. ${c.place} · ${c.sum} ${unit}`}
                          >
                            <span className="text-[10px] opacity-80">#{c.place}</span>
                            {c.sum}
                          </span>
                        ) : (
                          <span className="text-ink-3">·</span>
                        )}
                      </td>
                    )
                  })}
                  <td className="num px-1.5 pt-2 pb-1 text-right font-semibold text-ink">{summary[ri].total}</td>
                </tr>
                {all.map((id) => {
                  const vs = games.map((g) => val(g, id))
                  const out = id === removed
                  return (
                    <tr key={id} className={out ? 'text-ink-3 line-through opacity-50' : 'text-ink-2'} title={out ? 'Tatt ut (toppscorer) – ikke med i rekkas sum' : undefined}>
                      <td className="px-1.5 py-0.5 pl-5 whitespace-nowrap">
                        <span className="mr-1.5 inline-block w-5 text-[10px] font-semibold text-ink-3">{line.forwards.indexOf(id) >= 0 ? (SLOT[line.forwards.indexOf(id)] ?? 'F') : 'D'}</span>
                        {name(id)}
                      </td>
                      {vs.map((v, gi) => (
                        <td key={games[gi].id} className={`num px-0.5 py-0.5 text-center ${v && !out ? 'font-semibold text-ink' : 'text-ink-3'}`}>
                          {v === null ? '·' : v}
                        </td>
                      ))}
                      <td className="num px-1.5 py-0.5 text-right">{vs.reduce<number>((s, v) => s + (v ?? 0), 0)}</td>
                    </tr>
                  )
                })}
              </tbody>
            )
          })}
        </table>
      </div>
    </div>
  )
}
