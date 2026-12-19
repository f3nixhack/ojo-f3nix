// Centroides de países y regiones en castellano para geolocalizar alertas IODA BGP y noticias reales en español
export const COUNTRY_CENTROIDS: Record<string, [number, number]> = {
  AR: [-34.6, -58.38],
  BR: [-14.23, -51.92],
  CL: [-33.45, -70.66],
  UY: [-34.9, -56.16],
  PY: [-25.26, -57.57],
  BO: [-16.5, -68.15],
  PE: [-12.04, -77.04],
  EC: [-0.18, -78.46],
  CO: [4.71, -74.07],
  VE: [10.48, -66.9],
  MX: [19.43, -99.13],
  US: [38.9, -77.03],
  CA: [45.42, -75.69],
  CU: [23.11, -82.36],
  SV: [13.69, -89.22],
  DO: [18.48, -69.93],
  PA: [8.98, -79.52],
  CR: [9.93, -84.09],
  GT: [14.63, -90.5],
  HN: [14.07, -87.19],
  NI: [12.11, -86.24],
  GB: [51.5, -0.12],
  UK: [51.5, -0.12],
  IE: [53.35, -6.26],
  FR: [48.85, 2.35],
  ES: [40.41, -3.7],
  PT: [38.72, -9.14],
  DE: [52.52, 13.4],
  IT: [41.9, 12.49],
  NL: [52.37, 4.89],
  BE: [50.85, 4.35],
  CH: [46.94, 7.44],
  AT: [48.2, 16.37],
  PL: [52.23, 21.01],
  CZ: [50.08, 14.43],
  SE: [59.33, 18.06],
  NO: [59.91, 10.75],
  FI: [60.17, 24.94],
  DK: [55.67, 12.56],
  UA: [50.45, 30.52],
  RU: [55.75, 37.61],
  TR: [39.93, 32.85],
  GR: [37.98, 23.72],
  RO: [44.42, 26.1],
  HU: [47.49, 19.04],
  BG: [42.69, 23.32],
  RS: [44.78, 20.44],
  EG: [30.04, 31.23],
  ZA: [-25.74, 28.22],
  NG: [9.07, 7.39],
  KE: [-1.29, 36.82],
  MA: [34.02, -6.84],
  DZ: [36.75, 3.05],
  ET: [9.03, 38.74],
  SD: [15.5, 32.56],
  LY: [32.88, 13.19],
  IL: [31.76, 35.21],
  PS: [31.5, 34.46],
  LB: [33.89, 35.5],
  SY: [33.51, 36.27],
  IQ: [33.31, 44.36],
  IR: [35.68, 51.38],
  SA: [24.71, 46.67],
  AE: [24.45, 54.37],
  YE: [15.36, 44.19],
  PK: [33.68, 73.04],
  IN: [28.61, 77.2],
  BD: [23.81, 90.41],
  CN: [39.9, 116.4],
  HK: [22.31, 114.17],
  TW: [25.03, 121.56],
  JP: [35.67, 139.65],
  KR: [37.56, 126.97],
  KP: [39.03, 125.76],
  VN: [21.02, 105.83],
  TH: [13.75, 100.5],
  MY: [3.14, 101.68],
  SG: [1.35, 103.82],
  ID: [-6.2, 106.84],
  PH: [14.59, 120.98],
  MM: [19.76, 96.07],
  AU: [-33.86, 151.2],
  NZ: [-41.28, 174.77],
  AF: [34.55, 69.2],
  KZ: [51.16, 71.47],
};

function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export const PLACE_KEYWORDS: Array<{ match: RegExp; name: string; lat: number; lon: number }> = [
  { match: /\b(argentina|argentin[oa]s?|buenos aires|cordoba|rosario|patagonia|mendoza|milei)\b/, name: 'Argentina', lat: -34.6, lon: -58.38 },
  { match: /\b(brasil|brasilen[oa]s?|brazil|rio de janeiro|sao paulo|brasilia|lula)\b/, name: 'Brasil', lat: -15.79, lon: -47.88 },
  { match: /\b(venezuela|venezolan[oa]s?|caracas|maduro)\b/, name: 'Venezuela', lat: 10.48, lon: -66.9 },
  { match: /\b(mexico|mexican[oa]s?|ciudad de mexico|guadalajara|monterrey|sheinbaum)\b/, name: 'México', lat: 19.43, lon: -99.13 },
  { match: /\b(colombia|colombian[oa]s?|bogota|medellin|petro)\b/, name: 'Colombia', lat: 4.71, lon: -74.07 },
  { match: /\b(chile|chilen[oa]s?|santiago de chile)\b/, name: 'Chile', lat: -33.45, lon: -70.66 },
  { match: /\b(peru|peruan[oa]s?|lima)\b/, name: 'Perú', lat: -12.04, lon: -77.04 },
  { match: /\b(ecuador|ecuatorian[oa]s?|quito|guayaquil)\b/, name: 'Ecuador', lat: -0.18, lon: -78.46 },
  { match: /\b(bolivia|bolivian[oa]s?|la paz)\b/, name: 'Bolivia', lat: -16.5, lon: -68.15 },
  { match: /\b(uruguay|montevideo)\b/, name: 'Uruguay', lat: -34.9, lon: -56.16 },
  { match: /\b(paraguay|asuncion)\b/, name: 'Paraguay', lat: -25.26, lon: -57.57 },
  { match: /\b(el salvador|salvadoren[oa]s?|bukele)\b/, name: 'El Salvador', lat: 13.69, lon: -89.22 },
  { match: /\b(cuba|cuban[oa]s?|la habana|habana)\b/, name: 'Cuba', lat: 23.11, lon: -82.36 },
  { match: /\b(panama|costa rica|guatemala|honduras|nicaragua|haiti|republica dominicana)\b/, name: 'Centroamérica / Caribe', lat: 14.0, lon: -84.0 },
  { match: /\b(ucrania|ucranian[oa]s?|ukraine|kiev|kyiv|donetsk|jarkov|odesa|zelenski|zelensky)\b/, name: 'Ucrania', lat: 50.45, lon: 30.52 },
  { match: /\b(rusia|rus[oa]s?|russia|moscu|moscow|kremlin|putin|crimea)\b/, name: 'Rusia', lat: 55.75, lon: 37.61 },
  { match: /\b(gaza|israel|israeli|tel aviv|jerusalen|cisjordania|palestin[oa]|netanyahu|hamas)\b/, name: 'Israel / Gaza', lat: 31.76, lon: 35.21 },
  { match: /\b(iran|irani|teheran|tehran)\b/, name: 'Irán', lat: 35.68, lon: 51.38 },
  { match: /\b(libano|beirut|hezbola|hezbollah)\b/, name: 'Líbano', lat: 33.89, lon: 35.5 },
  { match: /\b(siria|damasco|alepo)\b/, name: 'Siria', lat: 33.51, lon: 36.27 },
  { match: /\b(yemen|sanaa|mar rojo|huties)\b/, name: 'Yemen / Mar Rojo', lat: 15.36, lon: 44.19 },
  { match: /\b(arabia saud|riad|emiratos|dubai|qatar|catar|irak|bagdad)\b/, name: 'Medio Oriente', lat: 24.71, lon: 46.67 },
  { match: /\b(china|chin[oa]s?|pekin|beijing|shanghai|hong kong|xi jinping)\b/, name: 'China', lat: 39.9, lon: 116.4 },
  { match: /\b(taiwan|taipei)\b/, name: 'Taiwán', lat: 25.03, lon: 121.56 },
  { match: /\b(corea del norte|pyongyang|corea del sur|seul|south korea|north korea)\b/, name: 'Península de Corea', lat: 37.56, lon: 126.97 },
  { match: /\b(japon|japones|japan|tokio|tokyo)\b/, name: 'Japón', lat: 35.67, lon: 139.65 },
  { match: /\b(india|nueva delhi|delhi|bombay|mumbai)\b/, name: 'India', lat: 28.61, lon: 77.2 },
  { match: /\b(pakistan|islamabad|karachi|afganistan|kabul)\b/, name: 'Pakistán / Afganistán', lat: 33.68, lon: 73.04 },
  { match: /\b(sudan|jartum|darfur|etiopia|somalia|kenia|congo)\b/, name: 'África Oriental', lat: 12.0, lon: 34.0 },
  { match: /\b(nigeria|lagos|marruecos|argelia|egipto|el cairo|libia|sudafrica)\b/, name: 'África', lat: 20.0, lon: 12.0 },
  { match: /\b(estados unidos|ee\.?\s*uu\.?|estadounidense|washington|pentagono|casa blanca|nueva york|california|texas|florida|trump|biden|united states)\b/, name: 'Estados Unidos', lat: 38.9, lon: -77.03 },
  { match: /\b(canada|ottawa|toronto|quebec)\b/, name: 'Canadá', lat: 45.42, lon: -75.69 },
  { match: /\b(reino unido|britanic[oa]|londres|inglaterra|escocia|united kingdom|london)\b/, name: 'Reino Unido', lat: 51.5, lon: -0.12 },
  { match: /\b(francia|frances|paris|macron)\b/, name: 'Francia', lat: 48.85, lon: 2.35 },
  { match: /\b(alemania|aleman|berlin|munich|sajonia|bundestag|afd)\b/, name: 'Alemania', lat: 52.52, lon: 13.4 },
  { match: /\b(espana|espanol|madrid|barcelona|valencia|sevilla|sanchez)\b/, name: 'España', lat: 40.41, lon: -3.7 },
  { match: /\b(italia|italian[oa]|roma|milan|vaticano|meloni)\b/, name: 'Italia', lat: 41.9, lon: 12.49 },
  { match: /\b(turquia|ankara|estambul|erdogan)\b/, name: 'Turquía', lat: 39.93, lon: 32.85 },
  { match: /\b(polonia|varsovia|hungria|rumania|grecia|paises bajos|holanda|belgica|suiza|suecia|finlandia|noruega|portugal)\b/, name: 'Europa', lat: 50.85, lon: 10.5 },
  { match: /\b(australia|sidney|camberra|melbourne|nueva zelanda)\b/, name: 'Oceanía', lat: -33.86, lon: 151.2 },
  { match: /\b(indonesia|yakarta|filipinas|manila|birmania|myanmar|tailandia|vietnam|singapur|malasia)\b/, name: 'Sudeste Asiático', lat: 13.75, lon: 100.5 },
  { match: /\b(union europea|bruselas|otan|nato|europa)\b/, name: 'Unión Europea / OTAN', lat: 50.85, lon: 4.35 },
];

export function resolvePlaceFromText(text: string): { name: string; lat: number; lon: number } | null {
  const norm = normalizeText(text);
  for (const kw of PLACE_KEYWORDS) {
    if (kw.match.test(norm)) {
      return { name: kw.name, lat: kw.lat, lon: kw.lon };
    }
  }
  return null;
}

export function resolveCountryCoords(codeOrName: string): [number, number] | null {
  const upper = codeOrName.trim().toUpperCase();
  if (COUNTRY_CENTROIDS[upper]) return COUNTRY_CENTROIDS[upper];
  const kw = resolvePlaceFromText(codeOrName);
  if (kw) return [kw.lat, kw.lon];
  return null;
}

export function translateCountryFragment(text: string): string {
  return text
    .replace(/Unknown Region in /gi, 'Región en ')
    .replace(/\bUnited States\b/gi, 'Estados Unidos')
    .replace(/\bUnited Kingdom\b/gi, 'Reino Unido')
    .replace(/\bSouth Korea\b/gi, 'Corea del Sur')
    .replace(/\bNorth Korea\b/gi, 'Corea del Norte')
    .replace(/\bBrazil\b/gi, 'Brasil')
    .replace(/\bGermany\b/gi, 'Alemania')
    .replace(/\bFrance\b/gi, 'Francia')
    .replace(/\bSpain\b/gi, 'España')
    .replace(/\bItaly\b/gi, 'Italia')
    .replace(/\bRussia\b/gi, 'Rusia')
    .replace(/\bUkraine\b/gi, 'Ucrania')
    .replace(/\bJapan\b/gi, 'Japón')
    .replace(/\bTurkey\b/gi, 'Turquía')
    .replace(/\bNetherlands\b/gi, 'Países Bajos')
    .replace(/\bSweden\b/gi, 'Suecia')
    .replace(/\bNorway\b/gi, 'Noruega')
    .replace(/\bFinland\b/gi, 'Finlandia')
    .replace(/\bSouth Africa\b/gi, 'Sudáfrica')
    .replace(/\bEgypt\b/gi, 'Egipto')
    .replace(/\bMorocco\b/gi, 'Marruecos');
}
