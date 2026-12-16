import type { Game, Person } from '../types'
import { linesFromGame } from './LineupEditor'
import { LineDot, placeColor } from './ui'

interface Props {
  games: Game[]
  people: Map<number, Person>
  withDefense: boolean
  /** Hva rekkene rangeres på i hver kamp */
  basis: 'pts' | 'g'
}

export interface RankedLine {
  id: number
  ids: number[]
  g: number
  pts: number
  score: number
  /** Plass i kampen (delt ved likt antall) */
  place: number
  color: string
}

/** Rekkene i en kamp, sortert og rangert på poeng eller mål; like tall gir lik plass og farge. */
export function rankLines(game: Game, withDefense: boolean, basis: 'pts' | 'g'): RankedLine[] {
  const lines = linesFromGame(game)
    .map((line) => {
      const ids = (withDefense ? [...line.forwards, ...line.defense] : line.forwards).filter(Boolean)
      const ps = ids.map((id) => game.players.get(id)!).filter(Boolean)
      const g = ps.reduce((s, p) => s + p.g, 0)
      const pts = ps.reduce((s, p) => s + p.g + p.a, 0)
      return { id: line.id, ids, g, pts, score: basis === 'g' ? g : pts }
    })
    .filter((l) => l.ids.length > 0)
    .sort((a, b) => b.score - a.score || a.id - b.id)
  const distinct = [...new Set(lines.map((l) => l.score))]
  return lines.map((l) => ({
    ...l,
    place: lines.filter((o) => o.score > l.score).length + 1,
    color: placeColor(distinct.indexOf(l.score), distinct.length),
  }))
}

/**
 * Rekkene slik de sto i hver kamp, med mål og poeng per rekke i den kampen.
 * Rekkene sorteres og fargelegges fra grønn til rød etter poeng (eller mål) innad i kampen; like tall gir lik plass og farge.
 */
export function GameHistory({ games, people, withDefense, basis }: Props) {
  const name = (id: number) => people.get(id)?.short ?? '?'

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[...games].reverse().map((game) => {
        const lines = rankLines(game, withDefense, basis)
        const result = game.gf > game.ga ? 'S' : game.gf < game.ga ? 'T' : 'U'

        return (
          <article key={game.id} className="rounded-xl border border-line bg-surface p-3">
            <header className="mb-2 flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <span className="num text-sm font-semibold text-ink">
                  {game.date.slice(8, 10)}.{game.date.slice(5, 7)}
                </span>
                <span className="ml-2 truncate text-sm text-ink-2">
                  {game.home ? 'mot' : '@'} {game.opponent}
                </span>
              </div>
              <span className="num shrink-0 text-sm font-semibold text-ink">
                <span className="mr-1.5 text-[11px] font-medium text-ink-3">{result}</span>
                {game.gf}–{game.ga}
              </span>
            </header>
            <ul className="space-y-1.5">
              {lines.map((l) => {
                const c = l.color
                return (
                  <li key={l.id} className="flex items-center gap-2.5 rounded-lg py-1.5 pr-2.5 pl-2" style={{ background: `${c}14`, boxShadow: `inset 3px 0 0 ${c}` }}>
                    <span className="num w-5 text-center text-[11px] font-semibold" style={{ color: c }} title="Plass i kampen">
                      #{l.place}
                    </span>
                    <LineDot id={l.id} className="size-2" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-ink">{l.id}. rekke</div>
                      <div className="truncate text-[11px] text-ink-2" title={l.ids.map(name).join(', ')}>
                        {l.ids.map(name).join(', ')}
                      </div>
                    </div>
                    <div className="num shrink-0 text-right">
                      <div className="text-sm font-semibold text-ink">{basis === 'g' ? `${l.g} mål` : `${l.pts} p`}</div>
                      <div className="text-[11px] text-ink-3">{basis === 'g' ? `${l.pts} p` : `${l.g} mål`}</div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </article>
        )
      })}
    </div>
  )
}

