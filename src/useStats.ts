import { useCallback, useEffect, useMemo, useState } from 'react'
import type { RawMatch } from './types'
import { STANGE_ORG_ID, TOURNAMENT_ID } from './config'
import { toGame, toPeople } from './lib/games'
import bundled from './data/data.json'

const STORAGE_KEY = 'stange-stats:matches'

interface Stored {
  fetchedAt: string
  matches: RawMatch[]
  /** Sesongens +/- per spiller (personId → +/-). Feltet heter `points` i API-et. */
  plusMinus: Record<string, number>
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`/api/${path}`)
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  if (!(res.headers.get('content-type') ?? '').includes('json')) throw new Error('svaret var ikke JSON – mangler proxyen?')
  return res.json() as Promise<T>
}

/** Beholder bare Stange-radene og feltene appen bruker, så det får plass i localStorage. */
function trim(match: RawMatch['match'], members: RawMatch['members'], players: RawMatch['players'], goals: RawMatch['goals']): RawMatch {
  return {
    match: {
      matchId: match.matchId,
      matchDate: match.matchDate,
      hometeamId: match.hometeamId,
      awayteamId: match.awayteamId,
      hometeamOrgName: match.hometeamOrgName,
      awayteamOrgName: match.awayteamOrgName,
      hometeamOverriddenName: match.hometeamOverriddenName,
      awayteamOverriddenName: match.awayteamOverriddenName,
      matchResult: match.matchResult,
    },
    members: members
      .filter((m) => m.teamOrgId === STANGE_ORG_ID && m.memberType === 'Player')
      .map(({ personId, firstName, lastName, teamOrgId, position, memberType, lineNumber, number }) => ({ personId, firstName, lastName, teamOrgId, position, memberType, lineNumber, number })),
    players: players
      .filter((p) => p.orgId === STANGE_ORG_ID)
      .map(({ personId, orgId, goalsScored, assists, shots, pim }) => ({ personId, orgId, goalsScored, assists, shots, pim })),
    goals: goals.map(({ personId, orgId, goalType, firstAssistPersonId, secondAssistPersonId, gameWinningGoal, onIceHomeTeamPersonIDs, onIceAwayTeamPersonIDs }) => ({
      personId,
      orgId,
      goalType,
      firstAssistPersonId,
      secondAssistPersonId,
      gameWinningGoal,
      onIceHomeTeamPersonIDs,
      onIceAwayTeamPersonIDs,
    })),
  }
}

/** Sesongens +/- for Stange-spillerne. API-feltet `points` er +/- (hockey.no viser det som «+/-»). */
async function fetchPlusMinus(): Promise<Record<string, number>> {
  const rows = await getJson<{ personId: number; orgId: number; points: number }[]>(`icehockey/TournamentPlayers/${TOURNAMENT_ID}?`)
  return Object.fromEntries(rows.filter((r) => r.orgId === STANGE_ORG_ID).map((r) => [String(r.personId), r.points]))
}

/** Henter alle spilte Stange-kamper: laguttak, spillerstatistikk og mål. */
async function fetchMatches(): Promise<RawMatch[]> {
  const { matches } = await getJson<{ matches: RawMatch['match'][] }>(`ta/TournamentMatches/?tournamentId=${TOURNAMENT_ID}`)
  const played = matches
    .filter((m) => (m.hometeamId === STANGE_ORG_ID || m.awayteamId === STANGE_ORG_ID) && m.matchResult)
    .sort((a, b) => a.matchDate.localeCompare(b.matchDate))
  return Promise.all(
    played.map(async (match) => {
      const [members, players, goals] = await Promise.all([
        getJson<RawMatch['members']>(`ta/MatchTeamMembers/${match.matchId}?images=false`),
        getJson<RawMatch['players']>(`icehockey/Match/Players/${match.matchId}`),
        getJson<RawMatch['goals']>(`icehockey/Match/Goals/${match.matchId}`),
      ])
      return trim(match, members ?? [], players ?? [], goals ?? [])
    }),
  )
}

/** Dataene som ble bygget inn i appen (src/data/data.json, skrevet av scripts/fetch-data.mjs). */
const BUNDLED = bundled as unknown as Stored

const isNewer = (a: Stored, b: Stored) => new Date(a.fetchedAt).getTime() > new Date(b.fetchedAt).getTime()

/** Bruker det nyeste av det som er lagret i nettleseren og det som ble bygget inn i appen. */
function loadStored(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Stored
      // Eldre lagring uten +/- regnes som utdatert.
      const valid = parsed.fetchedAt && Array.isArray(parsed.matches) && parsed.matches.length && parsed.plusMinus
      if (valid && isNewer(parsed, BUNDLED)) return parsed
    }
  } catch {
    // ødelagt lagring – bruk de innebygde dataene
  }
  return BUNDLED
}

/**
 * Lokalt (npm run dev): henter live fra hockey.no via Vite-proxyen /api.
 * Publisert (GitHub Pages): henter data.json, som GitHub Actions lager hver natt.
 */
async function fetchLatest(): Promise<Stored> {
  if (import.meta.env.DEV) {
    const [matches, plusMinus] = await Promise.all([fetchMatches(), fetchPlusMinus()])
    return { fetchedAt: new Date().toISOString(), matches, plusMinus }
  }
  const res = await fetch(`${import.meta.env.BASE_URL}data.json`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return (await res.json()) as Stored
}

/** «for 3 timer siden» */
export function timeAgo(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'akkurat nå'
  const m = Math.round(s / 60)
  if (m < 60) return `for ${m} ${m === 1 ? 'minutt' : 'minutter'} siden`
  const h = Math.round(m / 60)
  if (h < 24) return `for ${h} ${h === 1 ? 'time' : 'timer'} siden`
  const d = Math.round(h / 24)
  return `for ${d} ${d === 1 ? 'dag' : 'dager'} siden`
}

/**
 * Data lagres i nettleseren og hentes bare på nytt når brukeren trykker «Oppdater» (se fetchLatest).
 * Ved oppstart brukes det nyeste av lagret og innebygd.
 */
export function useStats() {
  const [stored, setStored] = useState<Stored>(loadStored)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // Hold «for X siden» oppdatert.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const latest = await fetchLatest()
      // Publisert kan data.json være eldre enn det som allerede er lagret – behold det nyeste.
      const next = isNewer(stored, latest) ? stored : latest
      setStored(next)
      setNow(Date.now())
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        setError('kunne ikke lagre i nettleseren')
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [stored])

  const games = useMemo(() => stored.matches.map(toGame), [stored])
  const people = useMemo(() => toPeople(stored.matches), [stored])
  const plusMinus = useMemo(() => new Map(Object.entries(stored.plusMinus).map(([k, v]) => [Number(k), v])), [stored])
  return { games, people, plusMinus, fetchedAt: stored.fetchedAt, age: timeAgo(stored.fetchedAt, now), loading, error, refresh }
}
