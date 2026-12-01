export interface GuideDateMetadata {
  year: string;
  monthNumber2: string;
  monthAbbr3: string;
  startDay2: string;
  endDay2: string;
  filename: string;
  weekLabel: string;
}

const MONTH_MAP: Array<{ keys: string[]; num: string; abbr: string }> = [
  { keys: ['ENERO', 'ENE', 'JANUARY', 'JAN'], num: '01', abbr: 'ENE' },
  { keys: ['FEBRERO', 'FEB', 'FEBRUARY'], num: '02', abbr: 'FEB' },
  { keys: ['MARZO', 'MAR', 'MARCH'], num: '03', abbr: 'MAR' },
  { keys: ['ABRIL', 'ABR', 'APRIL', 'APR'], num: '04', abbr: 'ABR' },
  { keys: ['MAYO', 'MAY'], num: '05', abbr: 'MAY' },
  { keys: ['JUNIO', 'JUN', 'JUNE'], num: '06', abbr: 'JUN' },
  { keys: ['JULIO', 'JUL', 'JULY'], num: '07', abbr: 'JUL' },
  { keys: ['AGOSTO', 'AGO', 'AUGUST', 'AUG'], num: '08', abbr: 'AGO' },
  { keys: ['SEPTIEMBRE', 'SETIEMBRE', 'SEP', 'SET', 'SEPT', 'SEPTEMBER'], num: '09', abbr: 'SEP' },
  { keys: ['OCTUBRE', 'OCT', 'OCTOBER'], num: '10', abbr: 'OCT' },
  { keys: ['NOVIEMBRE', 'NOV', 'NOVEMBER'], num: '11', abbr: 'NOV' },
  { keys: ['DICIEMBRE', 'DIC', 'DECEMBER', 'DEC'], num: '12', abbr: 'DIC' },
];

const MONTH_BY_INDEX = [
  { num: '01', abbr: 'ENE' },
  { num: '02', abbr: 'FEB' },
  { num: '03', abbr: 'MAR' },
  { num: '04', abbr: 'ABR' },
  { num: '05', abbr: 'MAY' },
  { num: '06', abbr: 'JUN' },
  { num: '07', abbr: 'JUL' },
  { num: '08', abbr: 'AGO' },
  { num: '09', abbr: 'SEP' },
  { num: '10', abbr: 'OCT' },
  { num: '11', abbr: 'NOV' },
  { num: '12', abbr: 'DIC' },
];

function pad2(val: string | number): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val).padStart(2, '0');
  return String(Math.max(1, Math.min(31, Math.trunc(num)))).padStart(2, '0');
}

/**
 * Parses validity strings such as:
 * - "09 - 15 NOV 2026" -> GOC_GUÍA DE CONSUMO_2026_11_09-15_NOV.pdf
 * - "30 NOV - 06 DIC 2026" -> GOC_GUÍA DE CONSUMO_2026_11_30-06_NOV.pdf (start month rule)
 * - "28 DIC 2026 - 03 ENE 2027" -> GOC_GUÍA DE CONSUMO_2026_12_28-03_DIC.pdf (start month & year)
 */
export function parseGuideDateInfo(validityText: string): GuideDateMetadata {
  const clean = (validityText || '').trim();
  const upper = clean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  const yearMatches = Array.from(upper.matchAll(/\b(20\d{2})\b/g));
  const year = yearMatches[0]?.[1] || String(new Date().getFullYear());

  const wordMatches = Array.from(upper.matchAll(/[A-Z]+/g)).map((m) => ({
    word: m[0],
    index: m.index ?? 0,
  }));

  let startMonth: { num: string; abbr: string } | null = null;
  for (const token of wordMatches) {
    const found = MONTH_MAP.find((entry) => entry.keys.includes(token.word));
    if (found) {
      startMonth = { num: found.num, abbr: found.abbr };
      break;
    }
  }

  if (!startMonth) {
    startMonth = MONTH_BY_INDEX[new Date().getMonth()];
  }

  const dayMatches = Array.from(upper.matchAll(/\b(\d{1,2})\b/g)).map((m) => m[1]);
  const startDay2 = dayMatches[0] ? pad2(dayMatches[0]) : '01';
  const endDay2 = dayMatches[1] ? pad2(dayMatches[1]) : startDay2;

  const filename = `GOC_GUÍA DE CONSUMO_${year}_${startMonth.num}_${startDay2}-${endDay2}_${startMonth.abbr}.pdf`;

  return {
    year,
    monthNumber2: startMonth.num,
    monthAbbr3: startMonth.abbr,
    startDay2,
    endDay2,
    filename,
    weekLabel: clean || `${startDay2} - ${endDay2} ${startMonth.abbr} ${year}`,
  };
}
