import type { Game, Line, LineSource, Person } from '../types'
import { SUGGEST_EXCLUDE } from '../config'
import { isD } from '../lib/games'
import { LineDot } from './ui'

interface Props {
  lines: Line[]
  people: Map<number, Person>
  games: Game[]
  onChange: (lines: Line[]) => void
  /** Siste spilte kamp – rekkene derfra er grunnoppsettet */
  lastGame: Game | undefined
  /** Tilbake til rekkene fra siste kamp */
  onReset: () => void
  /** Hvor rekkene kommer fra, og om de er endret for hånd etterpå */
  source: LineSource
  edited: boolean
  /** Kampen er rettet for hånd (lagret i nettleseren) */
  corrected: boolean
  onResetCorrections: () => void
  /** Statistikken gjelder perioden før kampen rekkene er hentet fra */
  statsBeforeSource: boolean
  onStatsBeforeSource: () => void
  /** Kampen etter statistikkperioden; da kan utvalget begrenses til troppen i den kampen */
  rosterGame: Game | undefined
  rosterOnly: boolean
  onRosterOnly: (on: boolean) => void
  /** Spillere som kan velges (troppen), eller alle */
  pickable: Set<number> | undefined
  /** Rekker hentet fra en kamp. Kamputvalget endres ikke, så tallene gjelder fortsatt valgte kamper. */
  onLoadGame: (game: Game) => void
}

/** Minst `min` felt, og alltid nok til alle spillerne i rekka. */
const slots = (n: number, min: number) => Array.from({ length: Math.max(n, min) }, (_, i) => i)

export const FORWARD_SLOTS = ['LW', 'C', 'RW']
export const DEFENSE_SLOTS = ['LD', 'RD']

/**
 * Plasserer spillere på faste plasser etter posisjonen i laguttaket. Den som står som CE, havner på C osv.
 * Spillere uten ledig plass for sin posisjon fyller de ledige plassene, og overskudd legges til sist.
 */
function placeBySlots(ps: { personId: number; pos: string }[], slots: string[]): number[] {
  const want = (pos: string) => (pos === 'CE' ? 'C' : pos)
  const out: (number | undefined)[] = slots.map(() => undefined)
  const rest: number[] = []
  for (const p of ps) {
    const i = slots.indexOf(want(p.pos))
    if (i >= 0 && out[i] === undefined) out[i] = p.personId
    else rest.push(p.personId)
  }
  // Ledige plasser fylles bare når spilleren ikke har en egen plass å gå til (f.eks. «F» eller to LW).
  // C fylles sist, så en løper uten fast plass (F) heller havner på en ledig ving.
  const fillOrder = slots.map((_, i) => i).sort((a, b) => Number(slots[a] === 'C') - Number(slots[b] === 'C'))
  for (const i of fillOrder) if (out[i] === undefined && rest.length) out[i] = rest.shift()
  const placed = out.map((x) => x ?? 0)
  while (placed.length && placed[placed.length - 1] === 0) placed.pop()
  return [...placed, ...rest]
}

/** Rekkene slik de stod i en kamp: lineNumber og posisjon (LW/CE/RW, LD/RD) fra laguttaket i den kampen. */
export function linesFromGame(game: Game): Line[] {
  return [1, 2, 3, 4, 5].map((id) => {
    const ps = [...game.players.values()].filter((p) => p.line === id)
    return {
      id,
      forwards: placeBySlots(ps.filter((p) => !isD(p.pos)), FORWARD_SLOTS),
      defense: placeBySlots(ps.filter((p) => isD(p.pos)), DEFENSE_SLOTS),
    }
  })
}

const gameLabel = (g: Game) => `${g.date.slice(8, 10)}.${g.date.slice(5, 7)} ${g.home ? 'mot' : '@'} ${g.opponent} (${g.gf}–${g.ga})`

export function LineupEditor({ lines, people, games, onChange, onLoadGame, lastGame, onReset, source, edited, corrected, onResetCorrections, statsBeforeSource, onStatsBeforeSource, rosterGame, rosterOnly, onRosterOnly, pickable }: Props) {
  const isBase = source.type === 'game' && source.gameId === lastGame?.id
  const sorted = [...people.values()].sort((a, b) => a.lastName.localeCompare(b.lastName, 'nb'))

  /** Setter en spiller på en plass. Spilleren fjernes fra plassen han stod på fra før (flytting, ikke kopi). */
  const setSlot = (li: number, kind: 'forwards' | 'defense', slot: number, personId: number) => {
    const trimEnd = (arr: number[]) => {
      while (arr.length && arr[arr.length - 1] === 0) arr.pop()
      return arr
    }
    onChange(
      lines.map((l, i) => {
        const clear = (arr: number[]) => (personId ? arr.map((x) => (x === personId ? 0 : x)) : arr)
        const next = { ...l, forwards: clear(l.forwards), defense: clear(l.defense) }
        if (i === li) {
          const arr = [...next[kind]]
          while (arr.length < slot) arr.push(0)
          arr[slot] = personId
          next[kind] = arr
        }
        return { ...next, forwards: trimEnd([...next.forwards]), defense: trimEnd([...next.defense]) }
      }),
    )
  }

  const select = (li: number, kind: 'forwards' | 'defense', slot: number, value: number | undefined) => {
    const label = (kind === 'forwards' ? FORWARD_SLOTS : DEFENSE_SLOTS)[slot] ?? '+'
    const chosen = value ? people.get(value) : undefined
    // Varsle når en løper uten center-erfaring står på C.
    const warn = kind === 'forwards' && label === 'C' && chosen && !chosen.center
    return (
      <label key={`${kind}${slot}`} className="flex items-center gap-1.5">
        <span className={`w-6 shrink-0 text-center text-[10px] font-bold ${label === 'C' ? 'text-ink' : 'text-ink-3'}`}>{label}</span>
        <select
          aria-label={`${li + 1}. rekke, ${label}`}
          value={value ?? 0}
          onChange={(e) => setSlot(li, kind, slot, Number(e.target.value))}
          title={warn ? `${chosen.short} har lite erfaring som center` : undefined}
          className={`w-full min-w-0 rounded-md border bg-surface px-2 py-1 text-sm text-ink ${warn ? 'border-amber-400 bg-amber-400/10' : 'border-line-strong'}`}
        >
          <option value={0}>– ingen –</option>
          {sorted
            .filter((p) => (!pickable || pickable.has(p.personId)) && !SUGGEST_EXCLUDE.has(p.personId) || p.personId === value)
            .map((p) => (
            <option key={p.personId} value={p.personId}>
              {p.lastName}, {p.firstName.split(' ')[0]} ({p.posLabel}){p.center && p.mainPos !== 'C' ? ' · kan C' : ''}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Rekker fra</span>
        <select
          value={source.type === 'game' ? source.gameId : ''}
          onChange={(e) => {
            const g = games.find((x) => x.id === Number(e.target.value))
            if (g) onLoadGame(g)
          }}
          className="w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-medium text-ink sm:w-auto"
        >
          {source.type === 'suggest' && <option value="">Laget fra stats: {source.label}</option>}
          {[...games].reverse().map((g) => (
            <option key={g.id} value={g.id}>
              {gameLabel(g)}
              {g.id === lastGame?.id ? ' – siste kamp' : ''}
            </option>
          ))}
        </select>
        {source.type === 'game' && games.findIndex((g) => g.id === source.gameId) > 0 && (
          <button
            onClick={onStatsBeforeSource}
            aria-pressed={statsBeforeSource}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${statsBeforeSource ? 'border-ink bg-ink text-canvas' : 'border-line-strong text-ink-2 hover:text-ink'}`}
          >
            {statsBeforeSource ? '✓ Tall før denne kampen' : 'Bruk tall før denne kampen'}
          </button>
        )}
        {rosterGame && (
          <label className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${rosterOnly ? 'border-ink text-ink' : 'border-line-strong text-ink-2'}`}>
            <input type="checkbox" checked={rosterOnly} onChange={(e) => onRosterOnly(e.target.checked)} className="size-3.5 accent-ink" />
            Bare spillere som spilte {gameLabel(rosterGame)}
          </label>
        )}
        {edited && (
          <span className="rounded-md bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-500/30 ring-inset">
            {corrected ? 'Rettet for hånd · lagret for denne kampen' : 'Endret for hånd'}
          </span>
        )}
        {corrected && (
          <button onClick={onResetCorrections} className="rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink-2 hover:text-ink">
            Fjern rettelser
          </button>
        )}
        {!isBase && (
          <button onClick={onReset} className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-medium text-ink hover:bg-canvas">
            Tilbake til siste kamp
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {lines.map((line, li) => (
          <div key={line.id} className="rounded-xl border border-line bg-canvas/50 p-3">
            <div className="mb-2 flex items-center gap-2 font-semibold tracking-tight text-ink">
              <LineDot id={line.id} /> {line.id}. rekke
            </div>
            <p className="mb-1 text-[11px] font-medium tracking-wide text-ink-2 uppercase">Løpere</p>
            <div className="space-y-1">{slots(line.forwards.length, 3).map((s) => select(li, 'forwards', s, line.forwards[s]))}</div>
            <p className="mt-2 mb-1 text-[11px] font-medium tracking-wide text-ink-2 uppercase">Backer</p>
            <div className="space-y-1">{slots(line.defense.length, 2).map((s) => select(li, 'defense', s, line.defense[s]))}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
