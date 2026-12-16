export const SEASON_ID = 201071
export const TOURNAMENT_ID = 449633
/** Stange Sportsklubb. Filtrer på orgId – lagforkortelsen «STA» deles med Stavanger IHK 2. */
export const STANGE_ORG_ID = 1011062
export const SOURCE_URL = `https://live.hockey.no/statistics/players?seasonId=${SEASON_ID}&tournamentId=${TOURNAMENT_ID}`

/** Kategorisk palett (dataviz-referansen, slot 1–5), dypere lys-modus-steg (validert mot hvit flate). */
export const LINE_COLORS: Record<number, string> = {
  1: '#2370cd',
  2: '#e2611c',
  3: '#00a080',
  4: '#c48a00',
  5: '#d9457f',
}

/**
 * Innlånte/enkeltkamper: holdes utenfor forslag, spillerlister, velgerne og tabellene.
 * De vises bare der de faktisk står i et laguttak fra hockey live (rekkene fra en kamp, «Slik har det gått»).
 */
export const SUGGEST_EXCLUDE = new Set([
  10575793, // Castberg
  9049508, // Røhne
  9423769, // Storsveen
])

/** Tas alltid med når rekker lages fra stats, uansett antall kamper (f.eks. flyttet ned fra U18 Elite). */
export const SUGGEST_ALWAYS = new Set([
  7191818, // Huseby
])

/**
 * Løpere som hockey live ofte fører som back (LD/RD) på 4. rekke. Der regnes de som løpere, og i forslagene
 * regnes de alltid som løpere. Står de som back på 1.–3. rekke, spilte de back i den kampen.
 */
export const FORCE_FORWARD = new Set([
  8526146, // Zidek
])

/**
 * Faste rettelser av laguttak der hockey live har ført spillere feil (gjelder for alle, også på GitHub Pages).
 * Legges på før rettelsene som gjøres for hånd i nettleseren.
 */
export const LINEUP_FIXES: { matchId: number; personId: number; line: number; pos: string; note: string }[] = [
  // 11.10 mot Furuset/Lørenskog 2: ført som LD på 4. rekke, men var 5. løper alene.
  { matchId: 8453767, personId: 10076143, line: 5, pos: 'LW', note: 'Dalen-Smedås' },
  // 13.12 mot Comet Halden: ført som LD på 4. rekke, men var 5. løper.
  { matchId: 8453831, personId: 9040431, line: 5, pos: 'LW', note: 'Brevik' },
]

/**
 * Anslått istid (minutter per kamp) etter rekka spilleren gikk i. Ikke målt – hockey live har ikke istid.
 * 1. og 2. rekke inkluderer PP og boxplay. 5. løper er et grovt anslag.
 */
export const ICE_TIME_BY_LINE: Record<number, number> = { 1: 22.5, 2: 22.5, 3: 10, 4: 5, 5: 3 }

/** Kjente unntak fra anslaget over (kampid → personid → minutter). Bevisst uten navn. */
export const ICE_TIME_OVERRIDES: Record<number, Record<number, number>> = {
  8453806: { 9053462: 1.5, 8526146: 1.5, 10076143: 1.5 },
  8453811: { 9053462: 1.5, 8526146: 1.5, 10076143: 1.5 },
  8453762: { 10076143: 4.5 },
  8453767: { 10076143: 4.5 },
  8453850: { 10076143: 4.5 },
  8453773: { 10076143: 4.5 },
  8453788: { 10076143: 4.5 },
}
