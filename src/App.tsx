import { useMemo } from 'react'
import type { Game, Line, LineSource } from './types'
import { ICE_TIME_BY_LINE, SOURCE_URL } from './config'
import { applyCorrections, estimateIceTime, METRICS, type GameCorrections, type MetricKey } from './lib/games'
import { useStats } from './useStats'
import { usePersistentState } from './usePersistentState'
import { Card, Segmented } from './components/ui'
import { LineupEditor, linesFromGame } from './components/LineupEditor'
import { SuggestPanel } from './components/SuggestPanel'
import { LineBreakdown } from './components/LineBreakdown'
import { Findings } from './components/Findings'
import { PlayerGrid } from './components/PlayerGrid'
import { IceTimeTable } from './components/IceTimeTable'
import { PrevSeasonTable } from './components/PrevSeasonTable'
import { OutsideList } from './components/OutsideList'
import { SUGGESTIONS, SUGGEST_MIN_GAMES } from './lib/suggest'
import { GameHistory } from './components/GameHistory'
import { LineupHistory } from './components/LineupHistory'

export default function App() {
  const { games: apiGames, people, plusMinus, fetchedAt, age, loading, error, refresh } = useStats()

  // Rettelser av laguttaket per kamp (f.eks. back på 4. rekke flyttet til løper på 5. rekke).
  // Lagres i nettleseren og legges oppå kampdataene, så nye data fra hockey.no ikke overstyrer dem.
  const [corrections, setCorrections] = usePersistentState<GameCorrections>('stange-stats:gameLineups', {}, (v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as GameCorrections) : undefined,
  )
  // Anslått istid per rekke (minutter per kamp) – kan endres i istidskortet og lagres i nettleseren.
  const [iceTime, setIceTime] = usePersistentState<Record<number, number>>('stange-stats:iceTime', ICE_TIME_BY_LINE, (v) =>
    v && typeof v === 'object' && [1, 2, 3, 4, 5].every((l) => typeof (v as Record<number, unknown>)[l] === 'number') ? (v as Record<number, number>) : undefined,
  )
  const games = useMemo(() => estimateIceTime(applyCorrections(apiGames, corrections), iceTime), [apiGames, corrections, iceTime])

  // Hvor rekkene kommer fra. null = siste kamp (følger med når en ny kamp kommer inn).
  // Rekker fra en kamp leses alltid fra kampdataene + rettelser; bare forslag lagrer egne rekker.
  type Choice =
    | { source: { type: 'game'; gameId: number } }
    | {
        source: { type: 'suggest'; label: string }
        lines: Line[]
        edited: boolean
      }
  const [choice, setChoice] = usePersistentState<Choice | null>('stange-stats:lineupChoice', null, (v) => {
    const c = v as { source?: { type?: string }; lines?: unknown } | null
    if (c === null) return null
    if (c?.source?.type === 'game') return v as Choice
    if (c?.source?.type === 'suggest' && Array.isArray(c.lines)) return v as Choice
    return undefined
  })
  const lastGame = games[games.length - 1]
  const source: LineSource = choice?.source ?? {
    type: 'game',
    gameId: lastGame?.id ?? 0,
  }
  const sourceGameData = source.type === 'game' ? (games.find((g) => g.id === source.gameId) ?? lastGame) : undefined
  const lines = useMemo(() => (choice && 'lines' in choice ? choice.lines : sourceGameData ? linesFromGame(sourceGameData) : []), [choice, sourceGameData])
  const corrected = source.type === 'game' && String(source.gameId) in corrections
  const edited = choice && 'lines' in choice ? choice.edited : corrected

  const onEditLines = (l: Line[]) => {
    if (source.type === 'game') setCorrections((c) => ({ ...c, [String(source.gameId)]: l }))
    else setChoice({ source, lines: l, edited: true })
  }
  const onLoadGame = (g: Game) => setChoice(g.id === lastGame?.id ? null : { source: { type: 'game', gameId: g.id } })
  const onResetCorrections = () =>
    setCorrections((c) => {
      const next = { ...c }
      if (source.type === 'game') delete next[String(source.gameId)]
      return next
    })

  // Periode for statistikken: null = hele sesongen, ellers bare kampene før den valgte kampen.
  const [statsBefore, setStatsBefore] = usePersistentState<number | null>('stange-stats:statsBefore', null, (v) => (v === null || typeof v === 'number' ? (v as number | null) : undefined))
  const cutoffIdx = statsBefore === null ? -1 : games.findIndex((g) => g.id === statsBefore)
  const cutoffGame = cutoffIdx >= 0 ? games[cutoffIdx] : undefined
  const statsGames = useMemo(() => (cutoffGame ? games.slice(0, cutoffIdx) : games), [games, cutoffGame, cutoffIdx])
  const fmtGame = (g: Game) => `${g.date.slice(8, 10)}.${g.date.slice(5, 7)} ${g.home ? 'mot' : '@'} ${g.opponent}`
  const periodLabel = cutoffGame ? `før ${fmtGame(cutoffGame)} (${statsGames.length} ${statsGames.length === 1 ? 'kamp' : 'kamper'})` : `hele sesongen (${games.length} kamper)`

  // «Bare spillere som spilte kampen»: troppen i kampen etter statistikkperioden (inkl. rettelser).
  const [rosterOnly, setRosterOnly] = usePersistentState('stange-stats:rosterOnly', false, (v) => (typeof v === 'boolean' ? v : undefined))
  const roster = useMemo(() => (cutoffGame && rosterOnly ? new Set([...cutoffGame.players.values()].filter((p) => p.line != null).map((p) => p.personId)) : undefined), [cutoffGame, rosterOnly])
  const suggestPeople = useMemo(() => (roster ? new Map([...people].filter(([id]) => roster.has(id))) : people), [people, roster])

  const validMetrics = (v: unknown) => {
    const keys = new Set(METRICS.map((m) => m.key))
    const ms = Array.isArray(v) ? (v as MetricKey[]).filter((k) => keys.has(k)) : []
    return ms.length ? ms : undefined
  }
  const [metrics, setMetrics] = usePersistentState<MetricKey[]>('stange-stats:metrics', ['pts', 'g', 'ppk', 'gpk', 'shotPct', 'pm'], validMetrics)
  const [primary, setPrimary] = usePersistentState<MetricKey>('stange-stats:primary', 'pts', (v) => (METRICS.some((m) => m.key === v) ? (v as MetricKey) : undefined))
  const [withDefense, setWithDefense] = usePersistentState('stange-stats:withDefense', false, (v) => (typeof v === 'boolean' ? v : undefined))
  const [historyBasis, setHistoryBasis] = usePersistentState<'pts' | 'g'>('stange-stats:historyBasis', 'pts', (v) => (v === 'pts' || v === 'g' ? v : undefined))
  const [minGames, setMinGames] = usePersistentState('stange-stats:minGames', SUGGEST_MIN_GAMES, (v) => (typeof v === 'number' && v >= 1 ? v : undefined))
  const [showPlayers, setShowPlayers] = usePersistentState('stange-stats:showPlayers', false, (v) => (typeof v === 'boolean' ? v : undefined))
  const [withoutTop, setWithoutTop] = usePersistentState('stange-stats:withoutTop', false, (v) => (typeof v === 'boolean' ? v : undefined))
  const [showIceTime, setShowIceTime] = usePersistentState('stange-stats:showIceTime', false, (v) => (typeof v === 'boolean' ? v : undefined))
  const [showPlaces, setShowPlaces] = usePersistentState('stange-stats:showPlaces', false, (v) => (typeof v === 'boolean' ? v : undefined))
  const [showHistory, setShowHistory] = usePersistentState('stange-stats:showHistory', false, (v) => (typeof v === 'boolean' ? v : undefined))

  // +/- finnes bare som sesongtotal fra hockey.no, så det skjules når statistikken gjelder en tidligere periode.
  const shownMetrics = cutoffGame ? metrics.filter((k) => k !== 'pm') : metrics
  const shownPrimary = shownMetrics.includes(primary) ? primary : (shownMetrics[0] ?? 'pts')

  const toggleMetric = (k: MetricKey) => {
    setMetrics((ms) => {
      const next = ms.includes(k) ? ms.filter((x) => x !== k) : METRICS.map((m) => m.key).filter((x) => x === k || ms.includes(x))
      if (next.length === 0) return ms
      if (!next.includes(primary)) setPrimary(next[0])
      return next
    })
  }

  // Hvilke rekker tallene i Hovedfunn og «spiller for spiller» gjelder.
  const sourceGame = sourceGameData
  const sourceLabel =
    source.type === 'suggest'
      ? `Laget fra stats: ${source.label}`
      : sourceGame
        ? `Rekker fra ${sourceGame.date.slice(8, 10)}.${sourceGame.date.slice(5, 7)} ${sourceGame.home ? 'mot' : '@'} ${sourceGame.opponent} (${sourceGame.gf}–${sourceGame.ga})${sourceGame.id === lastGame?.id ? ' – siste kamp' : ''}`
        : 'Egne rekker'
  const appliesTo = (
    <span className="inline-flex flex-wrap items-center gap-1.5 sm:justify-end">
      <span>Gjelder:</span>
      <span className="rounded-md border border-line-strong px-2 py-0.5 font-medium text-ink">{sourceLabel}</span>
      {edited && <span className="rounded-md bg-amber-500/10 px-2 py-0.5 font-medium text-amber-700 ring-1 ring-amber-500/30 ring-inset">{corrected ? 'rettet for hånd' : 'endret for hånd'}</span>}
      <span>
        · {periodLabel} · {withDefense ? 'løpere og backer' : 'løpere'}
      </span>
    </span>
  )

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-xl bg-ink text-sm font-bold text-canvas" aria-hidden>
              SS
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Stange/Storhamar YA · U18 1. div · 2026/27</p>
              <h1 className="text-xl font-semibold tracking-tight text-ink">Rekkeanalyse</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-2 text-ink-2" title={new Date(fetchedAt).toLocaleString('nb-NO')}>
              <span className={`size-2 rounded-full ${loading ? 'animate-pulse bg-amber-400' : 'bg-emerald-500'}`} aria-hidden />
              {loading ? (
                'Henter data fra hockey.no …'
              ) : (
                <span>
                  Data fra{' '}
                  <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink">
                    hockey.no
                  </a>{' '}
                  · hentet {age}
                </span>
              )}
            </span>
            <button
              onClick={() => void refresh()}
              disabled={loading}
              className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-50"
            >
              {loading ? 'Oppdaterer …' : 'Oppdater'}
            </button>
            {error && !loading && <span className="w-full text-right text-xs text-amber-400">Oppdatering feilet ({error}) – viser forrige data</span>}
          </div>
        </div>
      </header>

      <div className="z-20 border-b border-line bg-canvas/85 backdrop-blur-md sm:sticky sm:top-0">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Måletall</span>
            {METRICS.map((m) => {
              const on = metrics.includes(m.key)
              return (
                <button
                  key={m.key}
                  title={m.help}
                  aria-pressed={on}
                  onClick={() => toggleMetric(m.key)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${on ? 'border-ink bg-ink text-canvas' : 'border-line-strong bg-surface text-ink-2 hover:border-ink-3 hover:text-ink'}`}
                >
                  {m.label}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">Statistikk</span>
            <select
              value={cutoffGame ? cutoffGame.id : ''}
              onChange={(e) => setStatsBefore(e.target.value ? Number(e.target.value) : null)}
              className={`rounded-lg border bg-surface px-2.5 py-1 text-xs font-medium ${cutoffGame ? 'border-ink text-ink' : 'border-line-strong'}`}
            >
              <option value="">Hele sesongen ({games.length} kamper)</option>
              {[...games]
                .map((g, i) => ({ g, i }))
                .slice(1)
                .reverse()
                .map(({ g, i }) => (
                  <option key={g.id} value={g.id}>
                    Før {fmtGame(g)} ({i} {i === 1 ? 'kamp' : 'kamper'})
                  </option>
                ))}
            </select>
            {cutoffGame && metrics.includes('pm') && <span className="text-[11px] text-ink-3">+/- skjult (finnes bare for hele sesongen)</span>}
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <input type="checkbox" checked={withDefense} onChange={(e) => setWithDefense(e.target.checked)} className="size-3.5 accent-ink" />
            Ta med backer i rekkesummene
          </label>
        </div>
      </div>

      <main className="mx-auto flex max-w-[1500px] flex-col gap-4 px-3 py-4 sm:gap-5 sm:px-6 sm:py-6">
        {/* Forslag til rekker vises bare lokalt (npm run dev), ikke på den publiserte siden. */}
        {import.meta.env.DEV && (
          <Card eyebrow="Forslag" title="Sett sammen rekker basert på …" toggleKey="suggest">
            <SuggestPanel
              games={statsGames}
              people={suggestPeople}
              plusMinus={plusMinus}
              pmAvailable={!cutoffGame}
            minGames={minGames}
            onMinGames={setMinGames}
              onMake={(label, l) =>
                setChoice({
                  source: { type: 'suggest', label },
                  lines: l,
                  edited: false,
                })
              }
            />
          </Card>
        )}

        <Card eyebrow="Oppsett" title="Rekkesammensetning" toggleKey="lineup" right="Velg spillere, eller hent rekkene fra en kamp">
          <LineupEditor
            lines={lines}
            people={people}
            games={games}
            source={source}
            edited={edited}
            corrected={corrected}
            onResetCorrections={onResetCorrections}
            onChange={onEditLines}
            onLoadGame={onLoadGame}
            lastGame={lastGame}
            onReset={() => setChoice(null)}
            rosterGame={cutoffGame}
            rosterOnly={!!roster}
            onRosterOnly={setRosterOnly}
            pickable={roster}
            statsBeforeSource={source.type === 'game' && cutoffGame?.id === source.gameId}
            onStatsBeforeSource={() => source.type === 'game' && setStatsBefore(cutoffGame?.id === source.gameId ? null : source.gameId)}
          />
          <OutsideList
            games={statsGames}
            people={roster ? suggestPeople : people}
            lines={lines}
            plusMinus={plusMinus}
            metric={source.type === 'suggest' ? (SUGGESTIONS.find((x) => x.label === source.label)?.key ?? 'pts') : 'pts'}
            minGames={source.type === 'suggest' ? minGames : undefined}
          />
        </Card>

        <Card eyebrow="Analyse" title="Hovedfunn" toggleKey="findings" right={appliesTo}>
          <Findings games={statsGames} lines={lines} people={people} metrics={shownMetrics} withDefense={withDefense} plusMinus={plusMinus} />
        </Card>

        <Card eyebrow="Analyse" title="Rekkene spiller for spiller" toggleKey="breakdown" right={appliesTo}>
          <LineBreakdown games={statsGames} lines={lines} people={people} metrics={shownMetrics} withDefense={withDefense} plusMinus={plusMinus} />
        </Card>

        <Card
          eyebrow="Analyse"
          title="Produksjon per istid (anslag)"
          right={
            <div className="flex flex-wrap items-center gap-3">
              {showIceTime && <span>{periodLabel}</span>}
              <button
                onClick={() => setShowIceTime(!showIceTime)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${showIceTime ? 'border border-line-strong bg-surface text-ink hover:bg-canvas' : 'bg-ink text-canvas hover:bg-ink/85'}`}
              >
                {showIceTime ? 'Skjul' : 'Vis istidstabell'}
              </button>
            </div>
          }
        >
          {showIceTime ? (
            <IceTimeTable games={statsGames} people={people} iceTime={iceTime} onIceTime={setIceTime} />
          ) : (
            <p className="text-xs text-ink-2">Poeng og mål per 10 minutter anslått istid – hvem som produserer mest på tiden de får.</p>
          )}
        </Card>

        <Card
          eyebrow="Kamper"
          title="Rekkene i oppsettet, kamp for kamp"
          right={
            <div className="flex flex-wrap items-center gap-2">
              {showPlaces && (
                <label className="flex items-center gap-1.5 text-xs text-ink-2">
                  <input type="checkbox" checked={withoutTop} onChange={(e) => setWithoutTop(e.target.checked)} className="size-3.5 accent-ink" />
                  Uten toppscorer i hver rekke
                </label>
              )}
              {showPlaces && (
                <Segmented
                  value={historyBasis}
                  onChange={setHistoryBasis}
                  options={[
                    { value: 'pts', label: 'Poeng' },
                    { value: 'g', label: 'Mål' },
                  ]}
                />
              )}
              <button
                onClick={() => setShowPlaces(!showPlaces)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${showPlaces ? 'border border-line-strong bg-surface text-ink hover:bg-canvas' : 'bg-ink text-canvas hover:bg-ink/85'}`}
              >
                {showPlaces ? 'Skjul' : 'Vis plasseringer'}
              </button>
            </div>
          }
        >
          {showPlaces ? (
            <div className="space-y-3">
              <p className="text-xs text-ink-2">
                Rekkene fra oppsettet over ({sourceLabel}). For hver kamp legges spillernes {historyBasis === 'g' ? 'mål' : 'poeng'} sammen til en sum for rekka – uansett hvilken rekke de faktisk gikk i – og rekkene rangeres mot hverandre i kampen (grønn = best, rød = dårligst, likt gir delt plass). Samlet plass er etter summen for hele perioden; tellingen 1.–5. viser hvor ofte rekka ble nr. 1, 2 osv. «Uten toppscorer» tar ut spilleren med flest {historyBasis === 'g' ? 'mål' : 'poeng'} i perioden fra hver rekke (vises overstreket); totalen viser da x / alle. {periodLabel}.
              </p>
              {withDefense && (
                <p className="text-xs font-medium text-ink">
                  NB: Backer er tatt med. Backene blir aldri riktig fordelt på rekkene, siden det er flere løperrekker enn backpar – de spiller med flere løperrekker. Skal tallene speile rekkene, bør det kun velges løpere.
                </p>
              )}
              <p className="text-xs font-medium text-ink">
                NB: Istid er ikke med (finnes ikke i dataene). 3. og 4. rekke har i snitt vesentlig mindre istid enn 1. og 2. rekke, så like tall betyr at de har produsert mer per minutt på isen.
              </p>
              <LineupHistory games={statsGames} lines={lines} people={people} withDefense={withDefense} basis={historyBasis} withoutTop={withoutTop} />
            </div>
          ) : (
            <p className="text-xs text-ink-2">Rangerer rekkene i oppsettet mot hverandre i hver kamp, ut fra spillernes poeng, og summerer plasseringene.</p>
          )}
        </Card>

        <Card
          eyebrow="Kamper"
          title="Slik har det gått"
          right={
            <div className="flex flex-wrap items-center gap-2">
              {showHistory && (
                <Segmented
                  value={historyBasis}
                  onChange={setHistoryBasis}
                  options={[
                    { value: 'pts', label: 'Poeng' },
                    { value: 'g', label: 'Mål' },
                  ]}
                />
              )}
              <button
                onClick={() => setShowHistory(!showHistory)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${showHistory ? 'border border-line-strong bg-surface text-ink hover:bg-canvas' : 'bg-ink text-canvas hover:bg-ink/85'}`}
              >
                {showHistory ? 'Skjul' : 'Vis rekkene i hver kamp'}
              </button>
            </div>
          }
        >
          {showHistory ? (
            <div className="space-y-3">
              <p className="text-xs text-ink-2">
                Rekkene slik de sto i hver kamp · {periodLabel} · med poeng og mål for rekka i den kampen. Rangert på {historyBasis === 'g' ? 'mål' : 'poeng'}: grønn = beste rekke i kampen, rød =
                dårligste. Likt antall gir delt plass og lik farge.
              </p>
              {withDefense && (
                <p className="text-xs font-medium text-ink">
                  NB: Backer er tatt med. Backene blir aldri riktig fordelt på rekkene, siden det er flere løperrekker enn backpar – de spiller med flere løperrekker. Skal tallene speile rekkene, bør
                  det kun velges løpere.
                </p>
              )}
              <GameHistory games={statsGames} people={people} withDefense={withDefense} basis={historyBasis} />
            </div>
          ) : (
            <p className="text-xs text-ink-2">Se hvordan hver rekke gjorde det kamp for kamp.</p>
          )}
        </Card>

        <Card
          eyebrow="Tropp"
          title="Spillere"
          right={
            <div className="flex flex-wrap items-center gap-3">
              {showPlayers && <span>Klikk en kolonne for å sortere</span>}
              <button
                onClick={() => setShowPlayers(!showPlayers)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${showPlayers ? 'border border-line-strong bg-surface text-ink hover:bg-canvas' : 'bg-ink text-canvas hover:bg-ink/85'}`}
              >
                {showPlayers ? 'Skjul' : 'Vis spillerne'}
              </button>
            </div>
          }
        >
          {showPlayers ? (
            <>
              <PlayerGrid games={statsGames} people={people} metric={shownPrimary} metrics={shownMetrics} plusMinus={plusMinus} onMetric={setPrimary} />
            </>
          ) : (
            <p className="text-xs text-ink-2">Mål/assist og rekke for hver spiller i hver kamp.</p>
          )}
        </Card>
        <Card eyebrow="Forrige sesong" title="Poeng 2025/26 (U18 2.div)" toggleKey="prevSeason">
          <PrevSeasonTable games={games} />
        </Card>
      </main>
    </div>
  )
}
