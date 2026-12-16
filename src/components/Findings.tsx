import type { Game, Line, Person } from '../types'
import { formatMetric, metricValue, total, METRICS, type MetricKey, type Totals } from '../lib/games'
import { LINE_COLORS } from '../config'
import { LineDot, placeColor, rankOf } from './ui'

interface Props {
  games: Game[]
  lines: Line[]
  people: Map<number, Person>
  metrics: MetricKey[]
  withDefense: boolean
  plusMinus: Map<number, number>
}

/** Rekker med færre spillerkamper enn dette har for lite grunnlag og kåres ikke som best. */
export const MIN_PLAYER_GAMES = 10

interface LineRow {
  line: Line
  ids: number[]
  totals: Totals
  thin: boolean
}

/**
 * Spillerne i oppsettet, summert over valgte kamper (uansett hvilken rekke de gikk i).
 * Viser kamper per spiller slik at rekker med få kamper ikke sammenlignes ukritisk.
 */
export function Findings({ games, lines, metrics, withDefense, plusMinus }: Props) {
  const all = games.flatMap((g) => [...g.players.values()])
  const rows: LineRow[] = lines.map((line) => {
    const ids = (withDefense ? [...line.forwards, ...line.defense] : line.forwards).filter(Boolean)
    const totals = total(
      all.filter((p) => ids.includes(p.personId)),
      plusMinus,
    )
    return { line, ids, totals, thin: ids.length > 0 && totals.gp < MIN_PLAYER_GAMES }
  })
  const visible = rows.filter((r) => r.ids.length > 0)
  const ranked = visible.filter((r) => !r.thin)

  // Plass per måletall (konkurranserangering: 1, 2, 2, 4) blant rekkene som rangeres.
  const placeOf = (r: LineRow, k: MetricKey) =>
    rankOf(
      ranked.map((x) => metricValue(x.totals, k)),
      metricValue(r.totals, k),
    )
  // Samlet: snittet av plassene over valgte måletall (lavest best). Likt snitt gir delt plass.
  const avgOf = (r: LineRow) => metrics.reduce((sum, k) => sum + placeOf(r, k), 0) / metrics.length
  const overall = ranked
    .map((r) => ({ r, avg: avgOf(r) }))
    .sort((a, b) => a.avg - b.avg || a.r.line.id - b.r.line.id)
    .map((x, _, arr) => ({ ...x, place: arr.filter((o) => o.avg < x.avg - 1e-9).length + 1 }))
  const overallOf = new Map(overall.map((o) => [o.r.line.id, o]))
  const shared = (place: number) => overall.filter((o) => o.place === place).length > 1
  const fmtAvg = (v: number) => v.toFixed(1).replace('.', ',')

  // Sjanse per kamp: rekkas mål/poeng delt på kampene der minst én av spillerne spilte (kan gå over 100 %).
  const chanceOf = (r: LineRow) => {
    const played = games.filter((g) => r.ids.some((id) => g.players.has(id))).length
    return { played, g: played ? r.totals.g / played : 0, pts: played ? (r.totals.g + r.totals.a) / played : 0, ptsTotal: r.totals.g + r.totals.a }
  }
  const pct = (v: number) => `${Math.round(v * 100)} %`

  // Rekkefølge i tabellen: etter samlet plass, rekker med lite grunnlag nederst.
  const ordered = [...overall.map((o) => o.r), ...visible.filter((r) => r.thin)]
  const avgs = [...new Set(overall.map((o) => o.avg.toFixed(6)))]
  const colorOf = (r: LineRow) => (r.thin ? 'var(--color-line-strong)' : placeColor(avgs.indexOf(overallOf.get(r.line.id)!.avg.toFixed(6)), avgs.length))

  const cols = metrics.map((k) => {
    const vals = ranked.map((r) => metricValue(r.totals, k))
    return { m: METRICS.find((x) => x.key === k)!, max: Math.max(...vals), scale: Math.max(...visible.map((r) => Math.abs(metricValue(r.totals, k))), 1e-9) }
  })

  return (
    <div className="space-y-3">
      {/* Mobil: ett kort per rekke i stedet for bred tabell */}
      <ol className="space-y-2 sm:hidden">
        {ordered.map((r) => {
          const c = chanceOf(r)
          const o = overallOf.get(r.line.id)
          const col = colorOf(r)
          return (
            <li key={r.line.id} className="rounded-xl border border-line p-3" style={{ background: r.thin ? undefined : `${col}0f`, boxShadow: `inset 4px 0 0 ${col}` }}>
              <div className="flex items-center gap-2 pl-1">
                <span className="num w-8 text-xl font-bold" style={{ color: r.thin ? 'var(--color-ink-3)' : col }}>
                  {o ? `${o.place}.` : '–'}
                </span>
                <LineDot id={r.line.id} />
                <span className="font-semibold text-ink">{r.line.id}. rekke</span>
                {o && shared(o.place) && <span className="text-[10px] text-ink-3">delt</span>}
                {r.thin && <span className="text-[11px] text-ink-3">lite grunnlag*</span>}
                <span className="num ml-auto text-xs text-ink-3">{o ? `snitt ${fmtAvg(o.avg)}` : `${r.totals.gp} k`}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 pl-1">
                <div className="rounded-lg bg-surface/70 px-2.5 py-1.5">
                  <div className="text-[10px] tracking-[0.06em] text-ink-3 uppercase">Sjanse mål</div>
                  <div className="num text-lg font-bold text-ink">{pct(c.g)}</div>
                  <div className="num text-[10px] text-ink-3">
                    {r.totals.g} mål på {c.played} k
                  </div>
                </div>
                <div className="rounded-lg bg-surface/70 px-2.5 py-1.5">
                  <div className="text-[10px] tracking-[0.06em] text-ink-3 uppercase">Sjanse poeng</div>
                  <div className="num text-lg font-bold text-ink">{pct(c.pts)}</div>
                  <div className="num text-[10px] text-ink-3">
                    {c.ptsTotal} p på {c.played} k
                  </div>
                </div>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 pl-1 text-sm">
                {cols.map(({ m, max }) => {
                  const v = metricValue(r.totals, m.key)
                  const best = !r.thin && v === max && max > 0
                  return (
                    <div key={m.key} className="flex items-baseline justify-between gap-2 border-b border-line/60 py-0.5">
                      <dt className="truncate text-xs text-ink-2">{m.label}</dt>
                      <dd className={`num whitespace-nowrap ${best ? 'font-bold text-ink' : 'text-ink'}`}>
                        {!r.thin && <span className="mr-1 text-[10px] text-ink-3">#{placeOf(r, m.key)}</span>}
                        {formatMetric(v, m.key)}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </li>
          )
        })}
      </ol>

      <div className="hidden overflow-x-auto sm:block">
        <table className="stick-first w-full table-fixed border-collapse text-sm" style={{ minWidth: 540 + cols.length * 110 }}>
          <thead>
            <tr className="border-b border-line text-[11px] tracking-[0.06em] text-ink-3 uppercase">
              <th className="w-40 px-2 pb-2 text-left font-semibold" title="Samlet plassering: snittet av plassene på de valgte måletallene">
                Plass · rekke
              </th>
              <th className="w-12 px-2 text-right font-semibold" title="Spillerkamper">
                K
              </th>
              <th className="w-28 px-2 text-right font-semibold" title="Rekkas mål delt på antall kamper der minst én av spillerne spilte. Over 100 % = mer enn ett mål per kamp i snitt">
                Sjanse mål
              </th>
              <th className="w-28 px-2 text-right font-semibold" title="Rekkas poeng delt på antall kamper der minst én av spillerne spilte. Over 100 % = mer enn ett poeng per kamp i snitt">
                Sjanse poeng
              </th>
              {cols.map(({ m }) => (
                <th key={m.key} className="px-2 text-right font-semibold" title={m.help}>
                  {m.label}
                </th>
              ))}
              <th className="w-24 px-2 text-right font-semibold" title="Snittet av plassene over valgte måletall">
                Snittplass
              </th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((r) => (
              <tr
                key={r.line.id}
                className={`border-b border-line last:border-0 ${r.thin ? 'text-ink-3' : 'text-ink-2'}`}
                style={{ background: r.thin ? undefined : `${colorOf(r)}0f` }}
                title={r.thin ? `Lite grunnlag: ${r.totals.gp} spillerkamper` : undefined}
              >
                <td
                  className="px-2 py-3 whitespace-nowrap"
                  style={{ boxShadow: `inset 4px 0 0 ${colorOf(r)}`, ['--row-tint' as string]: r.thin ? undefined : `linear-gradient(${colorOf(r)}0f, ${colorOf(r)}0f)` }}
                >
                  <span className="inline-block w-12 pl-2 align-middle">
                    {r.thin ? (
                      <span className="text-xs text-ink-3">–</span>
                    ) : (
                      <span className="num text-lg font-bold" style={{ color: colorOf(r) }} title={shared(overallOf.get(r.line.id)!.place) ? 'Delt plass' : undefined}>
                        {overallOf.get(r.line.id)!.place}.
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-2 align-middle font-medium text-ink">
                    <LineDot id={r.line.id} />
                    {r.line.id}. rekke
                    {r.thin && <span className="text-amber-500">*</span>}
                    {!r.thin && shared(overallOf.get(r.line.id)!.place) && <span className="text-[10px] font-normal text-ink-3">delt</span>}
                  </span>
                </td>
                <td className="num px-2 py-3 text-right text-ink-3">{r.totals.gp}</td>
                {(() => {
                  const c = chanceOf(r)
                  return (
                    <>
                      <td className="px-2 py-3 text-right">
                        <div className={`num font-semibold ${r.thin ? 'italic' : 'text-ink'}`}>{pct(c.g)}</div>
                        <div className="num text-[11px] text-ink-3">
                          {r.totals.g} mål på {c.played} k
                        </div>
                      </td>
                      <td className="border-r border-line px-2 py-3 text-right">
                        <div className={`num font-semibold ${r.thin ? 'italic' : 'text-ink'}`}>{pct(c.pts)}</div>
                        <div className="num text-[11px] text-ink-3">
                          {c.ptsTotal} p på {c.played} k
                        </div>
                      </td>
                    </>
                  )
                })()}
                {cols.map(({ m, max, scale }) => {
                  const v = metricValue(r.totals, m.key)
                  const isBest = !r.thin && v === max && max > 0
                  return (
                    <td key={m.key} className="px-2 py-3 text-right">
                      <div className={`num inline-flex items-center justify-end gap-1.5 ${isBest ? 'text-base font-semibold text-ink' : 'font-medium'} ${r.thin ? 'italic' : ''}`}>
                        {!r.thin && <span className={`text-[10px] font-medium ${isBest ? 'text-ink' : 'text-ink-3'}`}>#{placeOf(r, m.key)}</span>}
                        {formatMetric(v, m.key)}
                      </div>
                      <div className="mt-1.5 ml-auto h-0.5 w-full max-w-24 rounded-full bg-line">
                        <div
                          className="ml-auto h-0.5 rounded-full"
                          style={{ width: `${(Math.abs(v) / scale) * 100}%`, background: LINE_COLORS[r.line.id], opacity: r.thin ? 0.35 : isBest ? 1 : 0.55 }}
                        />
                      </div>
                    </td>
                  )
                })}
                <td className="num px-2 py-3 text-right text-ink-2">{r.thin ? '–' : fmtAvg(overallOf.get(r.line.id)!.avg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-2">
        Sortert etter samlet plass: snittet av plassene på de {metrics.length} valgte måletallene (grønn = best, rød = dårligst). Sjanse per kamp = rekkas mål eller poeng delt på kampene der minst én
        av spillerne spilte; over 100 % betyr mer enn ett per kamp i snitt. Teller ikke med i plasseringen.
      </p>
      {metrics.includes('shotPct') && <p className="text-xs text-ink-2">Skudd %: Skudd føres ikke alltid i hockey live. Mål telles alltid, så skuddprosenten er heller for høy enn for lav.</p>}
      {visible.some((r) => r.thin) && <p className="text-xs text-ink-2">* Lite grunnlag (under {MIN_PLAYER_GAMES} spillerkamper) – vises, men kåres ikke.</p>}
    </div>
  )
}
