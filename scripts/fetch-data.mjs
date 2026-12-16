// Henter alle spilte Stange-kamper og sesong-+/- fra API-et bak live.hockey.no og skriver
//   src/data/data.json   – bygges inn i appen
//   public/data.json     – serveres ved siden av appen, hentes av «Oppdater»
// Kjøres av GitHub Actions hver natt (se .github/workflows/pages.yml) og lokalt med `npm run fetch-data`.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const API = 'https://sf34-terminlister-prod-app.azurewebsites.net/'
const TOURNAMENT_ID = 449633
const STANGE_ORG_ID = 1011062 // filtrer på orgId: «STA» deles med Stavanger IHK 2
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

async function getJson(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(API + path, { headers: { Accept: 'application/json' } })
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      const text = await res.text()
      return text ? JSON.parse(text) : null
    } catch (e) {
      if (attempt >= 3) throw new Error(`${path}: ${e.message}`)
      await new Promise((r) => setTimeout(r, 1000 * attempt))
    }
  }
}

const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const MATCH_KEYS = ['matchId', 'matchDate', 'hometeamId', 'awayteamId', 'hometeamOrgName', 'awayteamOrgName', 'hometeamOverriddenName', 'awayteamOverriddenName', 'matchResult']
const MEMBER_KEYS = ['personId', 'firstName', 'lastName', 'teamOrgId', 'position', 'memberType', 'lineNumber', 'number']
const PLAYER_KEYS = ['personId', 'orgId', 'goalsScored', 'assists', 'shots', 'pim']
const GOAL_KEYS = ['personId', 'orgId', 'goalType', 'firstAssistPersonId', 'secondAssistPersonId', 'gameWinningGoal', 'onIceHomeTeamPersonIDs', 'onIceAwayTeamPersonIDs']

const { matches } = await getJson(`ta/TournamentMatches/?tournamentId=${TOURNAMENT_ID}`)
const played = matches
  .filter((m) => (m.hometeamId === STANGE_ORG_ID || m.awayteamId === STANGE_ORG_ID) && m.matchResult)
  .sort((a, b) => a.matchDate.localeCompare(b.matchDate))

const out = []
for (const m of played) {
  const [members, players, goals] = await Promise.all([
    getJson(`ta/MatchTeamMembers/${m.matchId}?images=false`),
    getJson(`icehockey/Match/Players/${m.matchId}`),
    getJson(`icehockey/Match/Goals/${m.matchId}`),
  ])
  out.push({
    match: pick(m, MATCH_KEYS),
    members: (members ?? []).filter((x) => x.teamOrgId === STANGE_ORG_ID && x.memberType === 'Player').map((x) => pick(x, MEMBER_KEYS)),
    players: (players ?? []).filter((x) => x.orgId === STANGE_ORG_ID).map((x) => pick(x, PLAYER_KEYS)),
    goals: (goals ?? []).map((x) => pick(x, GOAL_KEYS)),
  })
}

// Sesongens +/- per spiller. API-feltet `points` er +/- (hockey.no viser det som «+/-»).
const tournamentPlayers = await getJson(`icehockey/TournamentPlayers/${TOURNAMENT_ID}?`)
const plusMinus = Object.fromEntries(tournamentPlayers.filter((p) => p.orgId === STANGE_ORG_ID).map((p) => [String(p.personId), p.points]))

if (out.length === 0) throw new Error('Fant ingen spilte kamper – skriver ikke over dataene')

const data = JSON.stringify({ fetchedAt: new Date().toISOString(), matches: out, plusMinus })
for (const file of ['src/data/data.json', 'public/data.json']) {
  mkdirSync(dirname(join(root, file)), { recursive: true })
  writeFileSync(join(root, file), data)
}
console.log(`Hentet ${out.length} kamper og +/- for ${Object.keys(plusMinus).length} spillere (${Math.round(data.length / 1024)} kB)`)
