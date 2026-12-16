import { useState } from 'react'
import type { Game, Line, Person } from '../types'
import type { MetricKey } from '../lib/games'
import { suggestLines, SUGGESTIONS, SUGGEST_MIN_GAMES } from '../lib/suggest'
import { usePersistentState } from '../usePersistentState'

interface Props {
  games: Game[]
  people: Map<number, Person>
  plusMinus: Map<number, number>
  /** +/- finnes bare for hele sesongen */
  pmAvailable: boolean
  /** Kalles med navnet på grunnlaget og de ferdige rekkene */
  onMake: (label: string, lines: Line[]) => void
}

/** Setter sammen rekker fra sesongstatistikken (se suggestLines). */
export function SuggestPanel({ games, people, plusMinus, pmAvailable, onMake }: Props) {
  const [basis, setBasis] = usePersistentState<MetricKey>('stange-stats:basis', 'pts', (v) =>
    SUGGESTIONS.some((x) => x.key === v) ? (v as MetricKey) : undefined,
  )
  const [minGames, setMinGames] = usePersistentState('stange-stats:minGames', SUGGEST_MIN_GAMES, (v) => (typeof v === 'number' && v >= 1 ? v : undefined))
  const [made, setMade] = useState(false)
  const options = SUGGESTIONS.filter((x) => pmAvailable || x.key !== 'pm')
  const basisKey = options.some((x) => x.key === basis) ? basis : 'pts'
  const basisLabel = SUGGESTIONS.find((x) => x.key === basisKey)!.label

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <select
        value={basisKey}
        onChange={(e) => setBasis(e.target.value as MetricKey)}
        className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-medium text-ink"
      >
        {options.map((sug) => (
          <option key={sug.key} value={sug.key}>
            {sug.label}
          </option>
        ))}
      </select>
      <button
        onClick={() => {
          onMake(basisLabel, suggestLines(games, people, basisKey, plusMinus, minGames))
          setMade(true)
        }}
        className="rounded-lg bg-ink px-3.5 py-1.5 font-medium text-canvas hover:bg-ink/85"
      >
        Lag rekker
      </button>
      <label className="flex items-center gap-1.5 text-xs text-ink">
        min.
        <input
          type="number"
          min={1}
          max={13}
          value={minGames}
          onChange={(e) => setMinGames(Math.max(1, Number(e.target.value) || 1))}
          className="w-12 rounded-lg border border-line-strong bg-surface px-1.5 py-1 text-center text-xs"
        />
        kamper
      </label>
      <span className="text-xs text-ink-2">Én center per rekke, vinger og backer på sin vanlige side, to 5.-løpere på 5. rekke</span>
      {made && <span className="text-xs text-emerald-400">✓ Rekkene er satt inn under</span>}
    </div>
  )
}
