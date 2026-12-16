/** Rådata per kamp, samme form som API-svarene (se useStats.ts for endepunktene). */
export interface RawMatch {
  match: {
    matchId: number
    matchDate: string
    hometeamId: number
    awayteamId: number
    hometeamOrgName: string
    awayteamOrgName: string
    hometeamOverriddenName: string | null
    awayteamOverriddenName: string | null
    matchResult: { homeGoals: number; awayGoals: number } | null
  }
  /** ta/MatchTeamMembers/{matchId} – laguttak med rekkenummer */
  members: { personId: number; firstName: string; lastName: string; teamOrgId: number; position: string; memberType: string; lineNumber: number | null; number?: string | null }[]
  /** icehockey/Match/Players/{matchId} – spillerstatistikk i kampen */
  players: { personId: number; orgId: number; goalsScored: number; assists: number; shots: number; pim: number }[]
  /** icehockey/Match/Goals/{matchId} – målhendelser med type og hvem som var på isen */
  goals: {
    personId: number
    orgId: number
    goalType: string
    firstAssistPersonId: number | null
    secondAssistPersonId: number | null
    gameWinningGoal: boolean
    onIceHomeTeamPersonIDs: string
    onIceAwayTeamPersonIDs: string
  }[]
}

export interface PlayerGame {
  personId: number
  line: number | null
  /** Posisjon i denne kampen (LW, CE, RW, LD, RD, eller F for 5. løper) */
  pos: string
  /** Rekke og posisjon slik de står i laguttaket fra API-et */
  apiLine: number | null
  apiPos: string
  g: number
  a: number
  shots: number
  pim: number
  ppg: number
  ppa: number
  shg: number
  gwg: number
  /** Stange-mål med spilleren på isen */
  onIce: number
  /** Anslått istid i minutter (fra rekka, se ICE_TIME_BY_LINE) */
  toi: number
}

export interface Game {
  id: number
  date: string
  opponent: string
  home: boolean
  gf: number
  ga: number
  players: Map<number, PlayerGame>
}

export interface Person {
  personId: number
  firstName: string
  lastName: string
  short: string
  /** Draktnummer fra siste kamp spilleren var med i (tomt hvis ukjent) */
  number: string
  defense: boolean
  /** Antall kamper per posisjon i laguttakene (LW, CE, RW, LD, RD) */
  posCount: Record<string, number>
  /** Vanligste posisjon: LW, C, RW eller D */
  mainPos: 'LW' | 'C' | 'RW' | 'D'
  /** Til visning: vanligste posisjon, og begge for spillere som spiller både løper og back, f.eks. «RW/D» */
  posLabel: string
  /** Spiller center: minst 3 kamper som CE, eller CE i minst halvparten av kampene */
  center: boolean
}

/** Hvor rekkene i rekkesammensetningen kommer fra. */
export type LineSource = { type: 'game'; gameId: number } | { type: 'suggest'; label: string }

/** Plassene er faste: forwards = [LW, C, RW, ekstra …], defense = [LD, RD, …]. 0 = tom plass. */
export interface Line {
  id: number
  forwards: number[]
  defense: number[]
}
