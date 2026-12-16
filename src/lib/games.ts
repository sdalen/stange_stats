import type { Game, Line, Person, PlayerGame, RawMatch } from '../types'
import { FORCE_FORWARD, ICE_TIME_BY_LINE, ICE_TIME_OVERRIDES, LINEUP_FIXES, STANGE_ORG_ID } from '../config'

const isSkater = (m: RawMatch['members'][number]) =>
  m.teamOrgId === STANGE_ORG_ID && m.memberType === 'Player' && !m.position.startsWith('GK') && m.lineNumber != null

const empty = (personId: number, line: number | null, pos = ''): PlayerGame => ({ personId, line, pos, apiLine: line, apiPos: pos, g: 0, a: 0, shots: 0, pim: 0, ppg: 0, ppa: 0, shg: 0, gwg: 0, onIce: 0, toi: 0 })

export function toGame(raw: RawMatch): Game {
  const m = raw.match
  const home = m.hometeamId === STANGE_ORG_ID
  const players = new Map<number, PlayerGame>()
  const get = (id: number) => {
    let p = players.get(id)
    if (!p) players.set(id, (p = empty(id, null)))
    return p
  }

  for (const mem of raw.members.filter(isSkater)) {
    players.set(mem.personId, empty(mem.personId, mem.lineNumber, mem.position))
  }
  for (const fix of LINEUP_FIXES.filter((f) => f.matchId === m.matchId)) {
    const p = players.get(fix.personId)
    if (p) players.set(fix.personId, { ...p, line: fix.line, pos: fix.pos })
  }
  for (const s of raw.players.filter((p) => p.orgId === STANGE_ORG_ID)) {
    const p = get(s.personId)
    p.g = s.goalsScored
    p.a = s.assists
    p.shots = s.shots
    p.pim = s.pim
  }
  for (const goal of raw.goals.filter((x) => x.orgId === STANGE_ORG_ID)) {
    const pp = goal.goalType.startsWith('PP')
    const sh = goal.goalType.startsWith('SH')
    const scorer = get(goal.personId)
    if (pp) scorer.ppg++
    if (sh) scorer.shg++
    if (goal.gameWinningGoal) scorer.gwg++
    for (const id of [goal.firstAssistPersonId, goal.secondAssistPersonId]) if (id && pp) get(id).ppa++
    const onIce = (home ? goal.onIceHomeTeamPersonIDs : goal.onIceAwayTeamPersonIDs) || ''
    for (const id of onIce.split(',').map(Number).filter(Boolean)) if (players.has(id)) players.get(id)!.onIce++
  }

  const r = m.matchResult!
  const oppName = home ? (m.awayteamOverriddenName ?? m.awayteamOrgName) : (m.hometeamOverriddenName ?? m.hometeamOrgName)
  return {
    id: m.matchId,
    date: m.matchDate.slice(0, 10),
    opponent: oppName.replace(/,? ?(Ishockeyklubb(en)?|Ishockey IF|Turn og Idrettsforening|IL|Hockey|Junior Elite)\b/g, '').trim(),
    home,
    gf: home ? r.homeGoals : r.awayGoals,
    ga: home ? r.awayGoals : r.homeGoals,
    players,
  }
}

export const isD = (pos: string) => pos === 'LD' || pos === 'RD'

/** Rettelser av laguttaket per kamp, gjort for hånd og lagret i nettleseren: matchId → rekkene. */
export type GameCorrections = Record<string, Line[]>

const FORWARD_POS = ['LW', 'CE', 'RW']
const DEFENSE_POS = ['LD', 'RD']

/**
 * Legger rettelsene oppå kampdataene: hver spiller i en rettet kamp får rekka og posisjonen fra rettelsen
 * (løperplass 1–3 = LW/CE/RW, flere = F; backplass = LD/RD). Spillere som ikke står i rettelsen, beholdes som i API-et.
 */
export function applyCorrections(games: Game[], corrections: GameCorrections): Game[] {
  return games.map((g) => {
    const lines = corrections[String(g.id)]
    if (!lines) return g
    const players = new Map(g.players)
    for (const line of lines) {
      line.forwards.forEach((id, i) => {
        const p = players.get(id)
        if (id && p) players.set(id, { ...p, line: line.id, pos: FORWARD_POS[i] ?? 'F' })
      })
      line.defense.forEach((id, i) => {
        const p = players.get(id)
        if (id && p) players.set(id, { ...p, line: line.id, pos: DEFENSE_POS[i] ?? 'LD' })
      })
    }
    return { ...g, players }
  })
}

/** «RW/D» for spillere som har stått både som løper og back på 1.–3. rekke (minst én kamp hver). */
function posLabel(main: Person['mainPos'], s: { pos: Record<string, number>; d13: number; f13: number }): string {
  if (main === 'D') {
    if (s.f13 === 0) return 'D'
    const lw = s.pos.LW ?? 0, ce = s.pos.CE ?? 0, rw = s.pos.RW ?? 0
    const fwd = ce >= lw && ce >= rw ? 'C' : lw >= rw ? 'LW' : 'RW'
    return `D/${fwd}`
  }
  return s.d13 > 0 ? `${main}/D` : main
}

/** Navn, posisjoner og om spilleren oftest står som back (LD/RD) i laguttakene. */
export function toPeople(raws: RawMatch[]): Map<number, Person> {
  const seen = new Map<number, { firstName: string; lastName: string; d: number; n: number; pos: Record<string, number>; d13: number; f13: number; number: string; numberDate: string }>()
  for (const raw of raws)
    for (const m of raw.members.filter(isSkater)) {
      const s = seen.get(m.personId) ?? { firstName: m.firstName.trim(), lastName: m.lastName.trim(), d: 0, n: 0, pos: {}, d13: 0, f13: 0, number: '', numberDate: '' }
      s.n++
      if (m.number && raw.match.matchDate >= s.numberDate) {
        s.number = String(m.number).trim()
        s.numberDate = raw.match.matchDate
      }
      if (m.position === 'LD' || m.position === 'RD') s.d++
      s.pos[m.position] = (s.pos[m.position] ?? 0) + 1
      // 1.–3. rekke er pålitelig; på 4. rekke står løpere av og til som «back» (5.-løper).
      if ((m.lineNumber ?? 0) <= 3) {
        if (m.position === 'LD' || m.position === 'RD') s.d13++
        else s.f13++
      }
      seen.set(m.personId, s)
    }
  const mainPos = (s: { d: number; n: number; pos: Record<string, number> }): Person['mainPos'] => {
    if (s.d / s.n > 0.5) return 'D'
    const lw = s.pos.LW ?? 0, ce = s.pos.CE ?? 0, rw = s.pos.RW ?? 0
    if (ce >= lw && ce >= rw) return 'C'
    return lw >= rw ? 'LW' : 'RW'
  }
  const lastCount = new Map<string, number>()
  for (const s of seen.values()) lastCount.set(s.lastName, (lastCount.get(s.lastName) ?? 0) + 1)
  return new Map(
    [...seen].map(([personId, s]) => [
      personId,
      {
        personId,
        firstName: s.firstName,
        lastName: s.lastName,
        short: lastCount.get(s.lastName)! > 1 ? `${s.firstName[0]}. ${s.lastName}` : s.lastName,
        number: s.number,
        defense: !FORCE_FORWARD.has(personId) && s.d / s.n > 0.5,
        posCount: s.pos,
        mainPos: mainPos(FORCE_FORWARD.has(personId) ? { ...s, d: 0 } : s),
        posLabel: posLabel(mainPos(FORCE_FORWARD.has(personId) ? { ...s, d: 0 } : s), s),
        center: (s.pos.CE ?? 0) >= 3 || (s.pos.CE ?? 0) / s.n >= 0.5,
      },
    ]),
  )
}

/** Setter anslått istid på hver kamprad ut fra rekka spilleren gikk i, med kjente unntak. */
export function estimateIceTime(games: Game[], byLine: Record<number, number> = ICE_TIME_BY_LINE): Game[] {
  return games.map((g) => {
    const over = ICE_TIME_OVERRIDES[g.id] ?? {}
    const players = new Map(g.players)
    for (const [id, p] of players) players.set(id, { ...p, toi: over[id] ?? (p.line ? (byLine[p.line] ?? 0) : 0) })
    return { ...g, players }
  })
}

export type MetricKey = 'pts' | 'g' | 'a' | 'shots' | 'shotPct' | 'onIce' | 'pm' | 'ppk' | 'gpk' | 'p10' | 'g10' | 'apk' | 'a10'

export const METRICS: { key: MetricKey; label: string; short: string; help: string }[] = [
  { key: 'pts', label: 'Poeng', short: 'P', help: 'Mål + assist' },
  { key: 'g', label: 'Mål', short: 'M', help: 'Mål' },
  { key: 'a', label: 'Assist', short: 'A', help: 'Assist' },
  { key: 'shots', label: 'Skudd', short: 'S', help: 'Skudd på mål' },
  { key: 'shotPct', label: 'Skudd %', short: 'S%', help: 'Mål / skudd. Skudd føres ikke alltid i hockey live. Mål telles alltid, så skuddprosenten er heller for høy enn for lav.' },
  { key: 'pm', label: '+/-', short: '+/-', help: 'Mål for minus mål mot mens spilleren er på isen – sesongtotal fra hockey.no' },
  { key: 'onIce', label: 'På isen ved mål', short: 'På is', help: 'Antall Stange-mål spilleren var på isen ved' },
  { key: 'ppk', label: 'Poeng / kamp', short: 'P/K', help: 'Poeng per spillerkamp' },
  { key: 'gpk', label: 'Mål / kamp', short: 'M/K', help: 'Mål per spillerkamp' },
  { key: 'apk', label: 'Assist / kamp', short: 'A/K', help: 'Assist per spillerkamp' },
  { key: 'p10', label: 'Poeng / 10 min', short: 'P/10', help: 'Poeng per 10 minutter på isen – ANSLAG ut fra rekka (minutter per rekke kan endres i istidskortet), ikke målt istid' },
  { key: 'g10', label: 'Mål / 10 min', short: 'M/10', help: 'Mål per 10 minutter på isen – ANSLAG ut fra rekka, ikke målt istid' },
  { key: 'a10', label: 'Assist / 10 min', short: 'A/10', help: 'Assist per 10 minutter på isen – ANSLAG ut fra rekka, ikke målt istid' },
]

export interface Totals {
  gp: number
  g: number
  a: number
  shots: number
  pim: number
  ppg: number
  ppa: number
  shg: number
  gwg: number
  onIce: number
  /** Anslått istid i minutter */
  toi: number
  /** Sesongens +/- summert over de ulike spillerne i utvalget */
  pm: number
}

/** Summerer kamprader. `plusMinus` (sesong-+/- per spiller) legges til én gang per spiller. */
export function total(rows: PlayerGame[], plusMinus?: Map<number, number>): Totals {
  const t: Totals = { gp: 0, g: 0, a: 0, shots: 0, pim: 0, ppg: 0, ppa: 0, shg: 0, gwg: 0, onIce: 0, toi: 0, pm: 0 }
  for (const r of rows) {
    if (r.line != null) t.gp++
    t.g += r.g
    t.a += r.a
    t.shots += r.shots
    t.pim += r.pim
    t.ppg += r.ppg
    t.ppa += r.ppa
    t.shg += r.shg
    t.gwg += r.gwg
    t.onIce += r.onIce
    t.toi += r.toi
  }
  if (plusMinus) for (const id of new Set(rows.map((r) => r.personId))) t.pm += plusMinus.get(id) ?? 0
  return t
}

export function metricValue(t: Totals, key: MetricKey): number {
  switch (key) {
    case 'pts': return t.g + t.a
    case 'shotPct': return t.shots ? t.g / t.shots : 0
    case 'ppk': return t.gp ? (t.g + t.a) / t.gp : 0
    case 'gpk': return t.gp ? t.g / t.gp : 0
    case 'p10': return t.toi ? ((t.g + t.a) / t.toi) * 10 : 0
    case 'g10': return t.toi ? (t.g / t.toi) * 10 : 0
    case 'apk': return t.gp ? t.a / t.gp : 0
    case 'a10': return t.toi ? (t.a / t.toi) * 10 : 0
    default: return t[key]
  }
}

export function formatMetric(v: number, key: MetricKey): string {
  if (key === 'shotPct') return `${(v * 100).toFixed(1).replace('.', ',')} %`
  if (key === 'ppk' || key === 'gpk' || key === 'p10' || key === 'g10' || key === 'apk' || key === 'a10') return v.toFixed(2).replace('.', ',')
  if (key === 'pm') return v > 0 ? `+${v}` : String(v)
  return String(v)
}
