import { useState } from 'react'
import prev from '../data/season2526.json'
import type { Game } from '../types'

interface Props {
  /** Kampene denne sesongen, for å sammenligne poeng per kamp */
  games: Game[]
}

const fmt = (v: number, d = 2) => v.toFixed(d).replace('.', ',')

type Key = 'name' | 'gp' | 'g' | 'a' | 'pts' | 'ppk' | 'shotPct' | 'now' | 'shotPctNow'
const COLS: { key: Key; label: string; title?: string; hideMobile?: boolean }[] = [
  { key: 'gp', label: 'K', title: 'Kamper' },
  { key: 'g', label: 'Mål' },
  { key: 'a', label: 'Assist' },
  { key: 'pts', label: 'Poeng' },
  { key: 'ppk', label: 'P/K', title: 'Poeng per kamp 2025/26' },
  { key: 'shotPct', label: 'Skudd %', title: 'Skuddprosent 2025/26' },
  { key: 'now', label: 'P/K nå', title: 'Poeng per kamp denne sesongen (U18 1.div 2026/27)' },
  { key: 'shotPctNow', label: 'Skudd % nå', title: 'Skuddprosent denne sesongen (U18 1.div 2026/27)' },
]

/** Stange-spillernes poeng i U18 2.div 2025/26 (avsluttet sesong, fast øyeblikksbilde fra hockey.no). */
export function PrevSeasonTable({ games }: Props) {
  const [sort, setSort] = useState<{ key: Key; dir: 'asc' | 'desc' }>({ key: 'pts', dir: 'desc' })
  // Poeng og kamper denne sesongen per spiller, for sammenligning.
  const now = new Map<number, { gp: number; pts: number; g: number; shots: number }>()
  for (const g of games)
    for (const p of g.players.values()) {
      const n = now.get(p.personId) ?? { gp: 0, pts: 0, g: 0, shots: 0 }
      if (p.line != null) n.gp++
      n.pts += p.g + p.a
      n.g += p.g
      n.shots += p.shots
      now.set(p.personId, n)
    }

  const short = (p: { firstName: string; lastName: string }) => `${p.firstName.split(' ')[0]} ${p.lastName}`
  const rows = prev.players
    .filter((p) => p.gp > 0)
    .map((p) => {
      const n = now.get(p.personId)
      const pts = p.g + p.a
      return { ...p, pts, ppk: p.gp ? pts / p.gp : 0, shotPct: p.shots ? p.g / p.shots : 0, now: n && n.gp ? n.pts / n.gp : null, shotPctNow: n && n.shots ? n.g / n.shots : null }
    })
  // Sorterbar verdi; spillere uten tall i år havner nederst uansett retning.
  const val = (r: (typeof rows)[number]) => (sort.key === 'name' ? 0 : sort.key === 'now' ? r.now : sort.key === 'shotPctNow' ? r.shotPctNow : r[sort.key])
  rows.sort((a, b) => {
    if (sort.key === 'name') return (sort.dir === 'asc' ? 1 : -1) * a.lastName.localeCompare(b.lastName, 'nb')
    const va = val(a), vb = val(b)
    if (va === null || vb === null) return va === null ? (vb === null ? 0 : 1) : -1
    return (sort.dir === 'asc' ? 1 : -1) * (va - vb) || b.pts - a.pts
  })
  const placeOf = (r: (typeof rows)[number]) => {
    const v = val(r)
    return v === null ? null : rows.findIndex((x) => val(x) === v) + 1
  }
  const click = (key: Key) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }))
  const arrow = (key: Key) => (sort.key === key ? (sort.dir === 'desc' ? ' ▼' : ' ▲') : '')
  const th = 'cursor-pointer select-none hover:text-ink'

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="stick-first w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] tracking-[0.06em] text-ink-3 uppercase">
              <th className={`px-2 pb-2 text-left font-semibold ${th}`} onClick={() => click('name')}>
                Spiller{arrow('name')}
              </th>
              {COLS.map((c) => (
                <th
                  key={c.key}
                  title={c.title}
                  onClick={() => click(c.key)}
                  className={`px-2 pb-2 text-right font-semibold whitespace-nowrap ${th} ${sort.key === c.key ? 'text-ink' : ''} ${c.hideMobile ? 'hidden sm:table-cell' : ''}`}
                >
                  {c.label}
                  {arrow(c.key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const ppk = p.ppk
              const ppkNow = p.now
              const place = placeOf(p)
              return (
                <tr key={p.personId} className="border-b border-line/70 last:border-0">
                  <td className="px-2 py-1.5 whitespace-nowrap">
                    <span className="num mr-2 inline-block w-6 text-right text-xs font-semibold text-ink-2">{sort.key === 'name' || place === null ? '' : `${place}.`}</span>
                    <span className="font-medium text-ink">{short(p)}</span>
                  </td>
                  <td className="num px-2 py-1.5 text-right text-ink-3">{p.gp}</td>
                  <td className="num px-2 py-1.5 text-right text-ink-2">{p.g}</td>
                  <td className="num px-2 py-1.5 text-right text-ink-2">{p.a}</td>
                  <td className="num px-2 py-1.5 text-right font-semibold text-ink">{p.pts}</td>
                  <td className="num px-2 py-1.5 text-right text-ink-2">{fmt(ppk)}</td>
                  <td className="num px-2 py-1.5 text-right text-ink-3">{p.shots ? `${fmt((p.g / p.shots) * 100, 1)} %` : '–'}</td>
                  <td className={`num px-2 py-1.5 text-right ${ppkNow === null ? 'text-ink-3' : ppkNow >= ppk ? 'font-semibold text-emerald-700' : 'font-semibold text-red-600'}`}>
                    {ppkNow === null ? '–' : fmt(ppkNow)}
                  </td>
                  <td
                    className={`num px-2 py-1.5 text-right ${p.shotPctNow === null ? 'text-ink-3' : p.shots && p.shotPctNow >= p.g / p.shots ? 'font-semibold text-emerald-700' : 'font-semibold text-red-600'}`}
                  >
                    {p.shotPctNow === null ? '–' : `${fmt(p.shotPctNow * 100, 1)} %`}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-2">
        {prev.name}, seriekamper (ikke treningskamper). «P/K nå» og «Skudd % nå» er tallene i U18 1.div denne sesongen – grønn = like bra eller bedre enn i fjor, rød = dårligere. Skudd føres ikke alltid i hockey live, så skuddprosenten er heller for høy enn for lav. Merk at det er en divisjon høyere i år.
      </p>
    </div>
  )
}
