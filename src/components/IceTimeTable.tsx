import type { Game, Person } from '../types'
import { metricValue, total } from '../lib/games'
import { ICE_TIME_BY_LINE, LINE_COLORS, SUGGEST_EXCLUDE } from '../config'

interface Props {
  games: Game[]
  people: Map<number, Person>
  /** Minste antall kamper for å komme med i tabellen */
  minGames?: number
  /** Anslått istid per rekke (minutter per kamp) */
  iceTime: Record<number, number>
  onIceTime: (v: Record<number, number>) => void
}

const fmt = (v: number, d = 2) => v.toFixed(d).replace('.', ',')

/** Løperne rangert på poeng per 10 minutter anslått istid. */
export function IceTimeTable({ games, people, minGames = 3, iceTime, onIceTime }: Props) {
  const isDefault = [1, 2, 3, 4, 5].every((l) => iceTime[l] === ICE_TIME_BY_LINE[l])
  const rows = [...people.values()]
    .filter((p) => !p.defense && !SUGGEST_EXCLUDE.has(p.personId))
    .map((person) => {
      const pgs = games.map((g) => g.players.get(person.personId)).filter((p) => p !== undefined)
      const t = total(pgs)
      // Hvilken rekke han oftest gikk i (for fargeprikken).
      const lineCount = new Map<number, number>()
      for (const p of pgs) if (p.line) lineCount.set(p.line, (lineCount.get(p.line) ?? 0) + 1)
      const mainLine = [...lineCount].sort((a, b) => b[1] - a[1])[0]?.[0]
      return { person, t, mainLine, p10: metricValue(t, 'p10'), g10: metricValue(t, 'g10') }
    })
    .filter((r) => r.t.gp >= minGames && r.t.toi > 0)
    .sort((a, b) => b.p10 - a.p10 || b.t.g + b.t.a - (a.t.g + a.t.a))
  const max = Math.max(...rows.map((r) => r.p10), 1e-9)
  const placeOf = (v: number) => rows.filter((r) => r.p10 > v + 1e-9).length + 1

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-line bg-raised/60 px-3 py-2.5 text-xs text-ink-2">
        <p className="mb-1.5 font-semibold text-ink">Minutter per kamp per rekke (anslag, ikke målt – hockey live har ikke istid)</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {[1, 2, 3, 4, 5].map((l) => (
            <label key={l} className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-full" style={{ background: LINE_COLORS[l] }} />
              {l}. {l === 5 ? 'løper' : 'rekke'}:
              <input
                type="number"
                min={0}
                max={60}
                step={0.5}
                value={iceTime[l]}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (Number.isFinite(v) && v >= 0 && v <= 60) onIceTime({ ...iceTime, [l]: v })
                }}
                className="num w-16 rounded-md border border-line-strong bg-surface px-1.5 py-0.5 text-right font-semibold text-ink"
                aria-label={`Minutter per kamp, ${l}. ${l === 5 ? 'løper' : 'rekke'}`}
              />
              min
            </label>
          ))}
          {!isDefault && (
            <button onClick={() => onIceTime(ICE_TIME_BY_LINE)} className="rounded-md border border-line-strong bg-surface px-2 py-0.5 font-medium text-ink hover:bg-canvas">
              Tilbake til standard
            </button>
          )}
        </div>
        <p className="mt-1.5">
          Hver spiller får istid etter rekka han gikk i, kamp for kamp. Endre minuttene over for å prøve andre anslag – 1. og 2. rekke inkluderer PP og boxplay. Standard: 22,5 / 22,5 / 10 / 5 / 3.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="stick-first w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] tracking-[0.06em] text-ink-3 uppercase">
              <th className="px-2 pb-2 text-left font-semibold">Spiller</th>
              <th className="px-2 pb-2 text-right font-semibold" title="Kamper">
                K
              </th>
              <th className="px-2 pb-2 text-right font-semibold" title="Mål + assist">
                Poeng
              </th>
              <th className="px-2 pb-2 text-right font-semibold" title="Anslått istid totalt">
                Istid
              </th>
              <th className="hidden px-2 pb-2 text-right font-semibold sm:table-cell" title="Anslått istid per kamp">
                Min / kamp
              </th>
              <th className="px-2 pb-2 text-right font-semibold">Poeng / 10 min</th>
              <th className="hidden px-2 pb-2 text-right font-semibold sm:table-cell">Mål / 10 min</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ person, t, mainLine, p10, g10 }) => (
              <tr key={person.personId} className="border-b border-line/70 last:border-0">
                <td className="px-2 py-1.5 whitespace-nowrap">
                  <span className="num mr-2 inline-block w-6 text-right text-xs font-semibold text-ink-2">{placeOf(p10)}.</span>
                  {mainLine && <span className="mr-1.5 inline-block size-2 rounded-full" style={{ background: LINE_COLORS[mainLine] }} title={`Oftest ${mainLine}. rekke`} />}
                  <span className="font-medium text-ink">{person.short}</span>
                </td>
                <td className="num px-2 py-1.5 text-right text-ink-3">{t.gp}</td>
                <td className="num px-2 py-1.5 text-right text-ink-2">
                  {t.g + t.a}{' '}
                  <span className="text-[11px] text-ink-3">
                    ({t.g}+{t.a})
                  </span>
                </td>
                <td className="num px-2 py-1.5 text-right text-ink-2">{Math.round(t.toi)} min</td>
                <td className="num hidden px-2 py-1.5 text-right text-ink-3 sm:table-cell">{fmt(t.toi / t.gp, 1)}</td>
                <td className="px-2 py-1.5">
                  <div className="flex items-center justify-end gap-2">
                    <div className="hidden h-1.5 w-24 rounded-full bg-line sm:block">
                      <div className="ml-auto h-1.5 rounded-full bg-ink" style={{ width: `${(p10 / max) * 100}%` }} />
                    </div>
                    <span className="num w-10 text-right font-semibold text-ink">{fmt(p10)}</span>
                  </div>
                </td>
                <td className="num hidden px-2 py-1.5 text-right text-ink-2 sm:table-cell">{fmt(g10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-2">
        Bare løpere med minst {minGames} kamper. Prikken viser rekka spilleren oftest gikk i. 1. og 2. rekke er satt til samme istid; spillere med mye boxplay kommer dermed litt dårligere ut, siden det er
        vanskelig å produsere i boxplay.
      </p>
    </div>
  )
}
