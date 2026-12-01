import type {
  AccessLevel,
  ConsumptionRow,
  FixedTexts,
  IconCategory,
  MainSection,
  SubSection,
} from '../types/guide.ts';
import { INITIAL_FIXED_TEXTS } from '../data/masterSeed.ts';

/**
 * Extracts Google Spreadsheet ID and optional gid from any Google Sheets URL.
 */
export function extractGoogleSheetInfo(rawUrl: string): {
  spreadsheetId: string | null;
  gid: string | null;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { spreadsheetId: null, gid: null };

  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const gidMatch = trimmed.match(/[?&#]gid=([0-9]+)/);

  if (idMatch?.[1]) {
    return {
      spreadsheetId: idMatch[1],
      gid: gidMatch?.[1] ?? null,
    };
  }

  // Allow passing raw spreadsheet ID directly if >= 20 chars without slashes
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return { spreadsheetId: trimmed, gid: null };
  }

  return { spreadsheetId: null, gid: null };
}

/**
 * Formats closedDays per BASE_MAESTRA rule:
 * "Días de cierre: se escribe tal como sale en la guía (ej. LUN-MON);
 *  la guía añade 'CIERRA | CLOSED' automáticamente. Dejar vacío si no cierra."
 */
export function formatClosedDays(closedDays: string): string {
  const clean = closedDays.trim();
  if (!clean) return '';
  if (/^cierra\s*\|\s*closed/i.test(clean)) {
    return clean.toUpperCase();
  }
  return `CIERRA | CLOSED ${clean.toUpperCase()}`;
}

export function normalizeAccessLevel(raw: unknown): AccessLevel {
  const val = String(raw ?? '').trim().toUpperCase();
  if (!val || val === '-' || val === 'NO' || val === 'N/A') return '-';
  if (val === '$✓' || val === '$/✓' || val === '✓/$' || val === '($)✓') return '$✓';
  if (val === '✓*' || val === 'SI*' || val === 'INCLUIDO*') return '✓*';
  if (val === '$' || val === 'COSTO' || val === 'EXTRA' || val === '($)') return '$';
  if (
    val === '✓' ||
    val === '✔' ||
    val === 'SI' ||
    val === 'SÍ' ||
    val === 'TRUE' ||
    val === '1' ||
    val === 'V' ||
    val === 'X' ||
    val === 'INCLUIDO'
  ) {
    return '✓';
  }
  return '✓';
}

export function normalizeBooleanFlag(raw: unknown, defaultVal = false): boolean {
  if (typeof raw === 'boolean') return raw;
  const val = String(raw ?? '').trim().toUpperCase();
  if (!val) return defaultVal;
  if (['SI', 'SÍ', 'YES', 'TRUE', '1', '✓', '✔', 'X', '*'].includes(val)) return true;
  if (['NO', 'FALSE', '0', '-'].includes(val)) return false;
  return defaultVal;
}

export function normalizeSectionAndSubsection(
  rawSection: string,
  rawSubsection: string
): { section: MainSection; subsection: SubSection } {
  const sec = rawSection.trim().toUpperCase();
  const sub = rawSubsection.trim().toUpperCase();

  if (sub.includes('DESAYUNO') || sub.includes('BREAKFAST')) {
    return { section: 'RESTAURANTES', subsection: 'DESAYUNOS' };
  }
  if (sub.includes('ALMUERZO') || sub.includes('COMIDA') || sub.includes('LUNCH')) {
    return { section: 'RESTAURANTES', subsection: 'ALMUERZO' };
  }
  if (sub.includes('CENA') || sub.includes('DINNER')) {
    return { section: 'RESTAURANTES', subsection: 'CENAS' };
  }
  if (sub.includes('TERRAZA')) {
    return { section: 'BEACH_CLUBS', subsection: 'TERRAZA_POOL' };
  }
  if (sub.includes('ALL DAY') || sub.includes('ALL_DAY') || sec.includes('BEACH')) {
    return { section: 'BEACH_CLUBS', subsection: 'ALL_DAY' };
  }
  if (sub.includes('PALMAR 1') || sub.includes('PLAMAR') || sub.includes('PLAYA 1') || sub.includes('PLAYA1')) {
    return { section: 'BARES', subsection: 'PALMAR_1' };
  }
  if (sub.includes('PALMAR 2') || sub.includes('PLAYA 2') || sub.includes('PLAYA2')) {
    return { section: 'BARES', subsection: 'PALMAR_2' };
  }
  if (sub.includes('PYRAMID') || sub.includes('PIRAMIDE') || sub.includes('PIRÁMIDE')) {
    return { section: 'BARES', subsection: 'THE_PYRAMID' };
  }

  if (sec.includes('BAR')) {
    return { section: 'BARES', subsection: 'PALMAR_1' };
  }
  if (sec.includes('BEACH')) {
    return { section: 'BEACH_CLUBS', subsection: 'ALL_DAY' };
  }
  return { section: 'RESTAURANTES', subsection: 'ALMUERZO' };
}

export function normalizeIconType(rawIcon: string, fallbackSection: MainSection, name = ''): IconCategory {
  const v = rawIcon.trim().toLowerCase();
  const upperName = name.toUpperCase();
  if (v.includes('snack') || v.includes('triang') || v.includes('morad') || v.includes('fast')) {
    return 'snack';
  }
  if (
    v.includes('cafe') ||
    v.includes('café') ||
    v.includes('gelat') ||
    v.includes('dodec') ||
    v.includes('azul')
  ) {
    return 'cafe';
  }
  if (v.includes('beach') || v.includes('naranja') || v.includes('amarill')) {
    return 'beach_club';
  }
  if (v.includes('bar') || v.includes('negro') || v.includes('cubo negro')) {
    return 'bar';
  }
  if (v.includes('rest') || v.includes('circulo') || v.includes('círculo') || v.includes('rojo')) {
    return 'restaurant';
  }

  // Smart inference from name/section when icon cell is blank
  if (upperName.includes('COFFEE') || upperName.includes('GELATO')) return 'cafe';
  if (upperName.includes('FAST FOOD') || upperName.includes('BITES')) return 'snack';
  if (fallbackSection === 'BEACH_CLUBS') return 'beach_club';
  if (fallbackSection === 'BARES') return 'bar';
  return 'restaurant';
}

/**
 * Parses a 2D array of spreadsheet cells (Cols A..P from sheet "Maestra")
 * into validated ConsumptionRow records.
 * Column Mapping per BASE_MAESTRA:
 * A (0): Sección (RESTAURANTES / BEACH CLUBS / BARES)
 * B (1): Subsección / Servicio / Ubicación
 * C (2): Número de mapa
 * D (3): Nombre del centro de consumo
 * E (4): Especialidad / Subtítulo
 * F (5): Horario
 * G (6): Días de cierre
 * H (7): Reservación (SI/NO)
 * I (8): Solo adultos 18+ (SI/NO)
 * J (9): Asterisco * (SI/NO)
 * K (10): Grand Oasis Cancún (✓ / $)
 * L (11): The Pyramid Cancún (✓ / $)
 * M (12): Sian Ka'an (✓ / $)
 * N (13): Tipo de ícono del mapa
 * O (14): Activo esta semana (SI/NO)
 * P (15): Nota temporal de la semana
 */
export function parseMasterMatrix(rows: unknown[][]): ConsumptionRow[] {
  if (!rows || rows.length === 0) return [];

  // Detect header row (skip rows until we find data or skip row 0 if it contains headers)
  let startIndex = 0;
  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    const joined = (rows[i] || []).map((c) => String(c ?? '').toLowerCase()).join(' | ');
    if (
      joined.includes('nombre') ||
      joined.includes('horario') ||
      joined.includes('sección') ||
      joined.includes('seccion') ||
      joined.includes('grand oasis')
    ) {
      startIndex = i + 1;
      break;
    }
  }

  const parsed: ConsumptionRow[] = [];

  for (let i = startIndex; i < rows.length; i++) {
    const r = rows[i] || [];
    const rawName = String(r[3] ?? '').trim();
    const rawSection = String(r[0] ?? '').trim();
    const rawSubsection = String(r[1] ?? '').trim();

    if (!rawName && !rawSection) continue;
    // Guard against accidentally importing the "Instrucciones" sheet
    if (
      rawSection.startsWith('TABLA MAESTRA') ||
      rawSection.startsWith('QUÉ SE EDITA') ||
      rawSection.startsWith('•')
    ) {
      continue;
    }
    if (!rawName) continue;

    const { section, subsection } = normalizeSectionAndSubsection(rawSection, rawSubsection);
    const mapNumber = String(r[2] ?? '').trim() || '1';

    // Handle inline "*" in name if present
    const nameHasStar = rawName.endsWith('*');
    const cleanMainName = nameHasStar ? rawName.replace(/\*+$/, '').trim() : rawName;

    // Preserve FAST FOOD tag if present
    let finalName = cleanMainName;
    let nameTag: string | undefined;
    if (/\s+FAST FOOD$/i.test(cleanMainName)) {
      finalName = cleanMainName.replace(/\s+FAST FOOD$/i, '').trim();
      nameTag = 'FAST FOOD';
    }

    const subtitleRaw = String(r[4] ?? '').trim();
    const schedule = String(r[5] ?? '').trim();
    const closedDays = String(r[6] ?? '')
      .trim()
      .replace(/^CIERRA\s*\|\s*CLOSED\s*/i, '');

    const reservationRequired = normalizeBooleanFlag(r[7], false);
    const adultsOnly = normalizeBooleanFlag(r[8], false);
    const hasAsterisk = nameHasStar || normalizeBooleanFlag(r[9], false);

    const accessGOC = normalizeAccessLevel(r[10] ?? '✓');
    const accessPyramid = normalizeAccessLevel(r[11] ?? '✓');
    const accessSianKaan = normalizeAccessLevel(r[12] ?? '✓');
    const iconType = normalizeIconType(String(r[13] ?? ''), section, finalName);
    const activeThisWeek = r[14] === undefined || String(r[14]).trim() === ''
      ? true
      : normalizeBooleanFlag(r[14], true);
    const tempNote = String(r[15] ?? '').trim();

    // Check optional extended columns Q..U if exported from our Studio (for Beach Club split tiers / notes)
    const middleNoteLine1 = String(r[16] ?? '').trim() || undefined;
    const middleNoteLine2 = String(r[17] ?? '').trim() || undefined;
    const isSplitTier = normalizeBooleanFlag(r[18], false);
    const tier2Label = String(r[19] ?? '').trim() || undefined;
    const tier2AccessGOC = r[20] ? normalizeAccessLevel(r[20]) : undefined;
    const tier2AccessPyramid = r[21] ? normalizeAccessLevel(r[21]) : undefined;
    const tier2AccessSianKaan = r[22] ? normalizeAccessLevel(r[22]) : undefined;
    const hasInlineExtraCostBadge = normalizeBooleanFlag(r[23], false);

    parsed.push({
      id: `row-${i + 1}-${finalName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      order: parsed.length + 1,
      section,
      subsection,
      mapNumber,
      name: finalName,
      nameTag,
      subtitle: subtitleRaw,
      middleNoteLine1,
      middleNoteLine2,
      isSplitTier,
      tier2Label,
      tier2AccessGOC,
      tier2AccessPyramid,
      tier2AccessSianKaan,
      hasInlineExtraCostBadge,
      schedule,
      closedDays,
      reservationRequired,
      adultsOnly,
      hasAsterisk,
      accessGOC,
      accessPyramid,
      accessSianKaan,
      iconType,
      activeThisWeek,
      tempNote,
    });
  }

  return parsed;
}

/**
 * Converts ConsumptionRow[] back to exact Google Sheets "Maestra" 2D matrix (Cols A..X).
 * Preserves exact A..P column contract from BASE_MAESTRA!
 */
export function toMasterSheetMatrix(items: ConsumptionRow[]): string[][] {
  const header = [
    'Sección', // A
    'Subsección / Ubicación', // B
    'No. Mapa', // C
    'Centro de Consumo', // D
    'Especialidad / Subtítulo', // E
    'Horario', // F
    'Días de cierre', // G
    'Reservación', // H
    'Solo adultos', // I
    'Asterisco', // J
    'Grand Oasis Cancún', // K
    'The Pyramid Cancún', // L
    "Sian Ka'an", // M
    'Tipo de ícono', // N
    'Activo esta semana', // O
    'Nota temporal de la semana', // P
    'Nota central línea 1', // Q
    'Nota central línea 2', // R
    'Doble tarifa Beach Club', // S
    'Etiqueta 2da tarifa', // T
    '2da Tarifa GOC', // U
    '2da Tarifa Pyramid', // V
    "2da Tarifa Sian Ka'an", // W
    'Badge ($) en subtítulo', // X
  ];

  const sorted = [...items].sort((a, b) => a.order - b.order);

  const dataRows = sorted.map((item) => [
    item.section,
    item.subsection,
    item.mapNumber,
    item.nameTag ? `${item.name} ${item.nameTag}` : item.name,
    item.subtitle,
    item.schedule,
    item.closedDays,
    item.reservationRequired ? 'SI' : 'NO',
    item.adultsOnly ? 'SI' : 'NO',
    item.hasAsterisk ? 'SI' : 'NO',
    item.accessGOC,
    item.accessPyramid,
    item.accessSianKaan,
    item.iconType,
    item.activeThisWeek ? 'SI' : 'NO',
    item.tempNote,
    item.middleNoteLine1 ?? '',
    item.middleNoteLine2 ?? '',
    item.isSplitTier ? 'SI' : 'NO',
    item.tier2Label ?? '',
    item.tier2AccessGOC ?? '',
    item.tier2AccessPyramid ?? '',
    item.tier2AccessSianKaan ?? '',
    item.hasInlineExtraCostBadge ? 'SI' : 'NO',
  ]);

  return [header, ...dataRows];
}

/**
 * Converts FixedTexts to Google Sheets "Textos fijos" 2D matrix, keeping cell B2 = validityText!
 */
export function toFixedTextsMatrix(fixed: FixedTexts): string[][] {
  return [
    ['Campo', 'Valor'], // Row 1
    ['Vigencia de la guía', fixed.validityText], // Row 2 -> Cell B2!
    ['Prefijo de vigencia', fixed.validityPrefix],
    ['Horario encabezado Restaurantes', fixed.restaurantsHeaderHours],
    ['Horario encabezado Beach Clubs', fixed.beachClubsHeaderHours],
    ['Gazebo Título Línea 1', fixed.gazeboTitleLine1],
    ['Gazebo Título Línea 2', fixed.gazeboTitleLine2],
    ['Horario Yoga', fixed.yogaLabel],
    ['Días Yoga (ES)', fixed.yogaDaysEs],
    ['Días Yoga (EN)', fixed.yogaDaysEn],
    ['Horario Pilates', fixed.pilatesLabel],
    ['Días Pilates (ES)', fixed.pilatesDaysEs],
    ['Días Pilates (EN)', fixed.pilatesDaysEn],
    ['Llamado App Oasis', fixed.appDownloadCta],
    ['URL Código QR App', fixed.appQrUrl],
    ['Nota Reservación (ES)', fixed.reservationFootnoteEs],
    ['Nota Reservación (EN)', fixed.reservationFootnoteEn],
    ['Nota Asterisco Pirámide (ES)', fixed.asteriskFootnoteEs],
    ['Nota Asterisco Pirámide (EN)', fixed.asteriskFootnoteEn],
    ['Aviso cambios horario (ES)', fixed.scheduleDisclaimerEs],
    ['Aviso cambios horario (EN)', fixed.scheduleDisclaimerEn],
    ['Aviso pantallas (ES)', fixed.screensDisclaimerEs],
    ['Aviso pantallas (EN)', fixed.screensDisclaimerEn],
    ['Aviso lluvia O-Fitness', fixed.rainNoticeText],
  ];
}

export function parseFixedTextsMatrix(rows: unknown[][], fallback: FixedTexts = INITIAL_FIXED_TEXTS): FixedTexts {
  const next = { ...fallback };
  if (!rows || rows.length < 2) return next;

  // Cell B2 (row index 1, col index 1) is always Vigencia per BASE_MAESTRA
  const b2 = String(rows[1]?.[1] ?? '').trim();
  if (b2) next.validityText = b2;

  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i]?.[0] ?? '').trim().toLowerCase();
    const val = String(rows[i]?.[1] ?? '').trim();
    if (!val) continue;

    if (key.includes('vigencia de la guía') || key === 'vigencia') next.validityText = val;
    else if (key.includes('prefijo')) next.validityPrefix = val;
    else if (key.includes('encabezado restaurantes')) next.restaurantsHeaderHours = val;
    else if (key.includes('encabezado beach')) next.beachClubsHeaderHours = val;
    else if (key.includes('horario yoga')) next.yogaLabel = val;
    else if (key.includes('horario pilates')) next.pilatesLabel = val;
    else if (key.includes('url código qr') || key.includes('qr')) next.appQrUrl = val;
    else if (key.includes('lluvia')) next.rainNoticeText = val;
  }

  return next;
}

export function toInstructionsMatrix(): string[][] {
  return [
    ['TABLA MAESTRA · GUÍA DE CONSUMO'],
    ['Esta tabla es la fuente de datos de la guía. Un renglón por cada línea que aparece en la guía (un mismo lugar puede salir en varios servicios).'],
    [''],
    ['QUÉ SE EDITA CADA SEMANA'],
    ['• Hoja "Maestra": columnas F (Horario), G (Días de cierre), O (Activo esta semana) y P (Nota temporal de la semana).'],
    ['• Hoja "Textos fijos": la celda B2 (vigencia de la guía).'],
    ['• Los números de mapa (col. C), los accesos ✓ / $ (K-M) y los iconos NO se tocan, salvo que el hotel los modifique.'],
    [''],
    ['CÓMO SE LEEN LAS COLUMNAS'],
    ["• Grand Oasis Cancún / The Pyramid Cancún / Sian Ka'an: ✓ = incluido, $ = con costo adicional (mismo orden que las 3 columnas de la guía)."],
    ['• Reservación = muestra el ícono del reloj. Solo adultos = muestra el ícono 18+. Asterisco = muestra el * junto al nombre.'],
    ['• Días de cierre: se escribe tal como sale en la guía (ej. LUN-MON); la guía añade "CIERRA | CLOSED" automáticamente. Dejar vacío si no cierra.'],
    ['• Horario: dejar vacío en los Beach Clubs que usan el horario del encabezado (10:00-18:00 H).'],
    ['• Activo esta semana = NO oculta ese renglón de la guía sin borrarlo (útil si un lugar cierra temporalmente).'],
    ['• Nota temporal: para avisos de una sola semana (ej. "Abre el viernes 06"); no cambia la información permanente.'],
  ];
}

export interface GroupedGuideData {
  desayunos: ConsumptionRow[];
  almuerzo: ConsumptionRow[];
  cenas: ConsumptionRow[];
  beachClubsAllDay: ConsumptionRow[];
  beachClubsTerraza: ConsumptionRow[];
  baresPalmar1: ConsumptionRow[];
  baresPalmar2: ConsumptionRow[];
  baresPyramid: ConsumptionRow[];
}

/**
 * Filters active rows (`activeThisWeek === true`) and groups them into exact print guide sections.
 */
export function groupActiveGuideRows(items: ConsumptionRow[]): GroupedGuideData {
  const active = items
    .filter((item) => item.activeThisWeek)
    .sort((a, b) => a.order - b.order);

  return {
    desayunos: active.filter((r) => r.subsection === 'DESAYUNOS'),
    almuerzo: active.filter((r) => r.subsection === 'ALMUERZO'),
    cenas: active.filter((r) => r.subsection === 'CENAS'),
    beachClubsAllDay: active.filter((r) => r.subsection === 'ALL_DAY'),
    beachClubsTerraza: active.filter((r) => r.subsection === 'TERRAZA_POOL'),
    baresPalmar1: active.filter((r) => r.subsection === 'PALMAR_1'),
    baresPalmar2: active.filter((r) => r.subsection === 'PALMAR_2'),
    baresPyramid: active.filter((r) => r.subsection === 'THE_PYRAMID'),
  };
}

export function validateVenueInput(input: {
  name?: string;
  mapNumber?: string;
}): { valid: boolean; error?: string } {
  if (!input.name || !input.name.trim()) {
    return { valid: false, error: 'El nombre del centro de consumo es obligatorio.' };
  }
  if (!input.mapNumber || !input.mapNumber.trim()) {
    return { valid: false, error: 'El número de ubicación en el mapa (Col. C) es obligatorio.' };
  }
  return { valid: true };
}

export type RestaurantServiceKey = 'DESAYUNOS' | 'ALMUERZO' | 'CENAS';

export const RESTAURANT_SERVICE_KEYS: RestaurantServiceKey[] = [
  'DESAYUNOS',
  'ALMUERZO',
  'CENAS',
];

export const DEFAULT_SERVICE_SCHEDULES: Record<RestaurantServiceKey, string> = {
  DESAYUNOS: '07:00 - 11:00 h',
  ALMUERZO: '12:00 - 17:00 h',
  CENAS: '18:00 - 22:30 h',
};

export interface ConsolidatedVenueGroup {
  key: string;
  isMultiService: boolean;
  baseRow: ConsumptionRow;
  allRows: ConsumptionRow[];
  slots: Partial<Record<RestaurantServiceKey, ConsumptionRow>>;
}

export function getConsolidatedVenueKey(row: ConsumptionRow): string {
  if (row.section === 'RESTAURANTES') {
    const num = row.mapNumber.trim();
    const name = row.name.trim().toUpperCase();
    const tag = (row.nameTag || '').trim().toUpperCase();
    return `RESTAURANTES::${num}::${name}::${tag}`;
  }
  return `SINGLE::${row.id}`;
}

export function groupConsolidatedVenues(items: ConsumptionRow[]): ConsolidatedVenueGroup[] {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const map = new Map<string, ConsumptionRow[]>();

  for (const row of sorted) {
    const key = getConsolidatedVenueKey(row);
    const list = map.get(key);
    if (list) {
      list.push(row);
    } else {
      map.set(key, [row]);
    }
  }

  const groups: ConsolidatedVenueGroup[] = [];
  for (const [key, groupRows] of map.entries()) {
    const isMultiService = groupRows[0].section === 'RESTAURANTES';
    const baseRow = groupRows.find((r) => r.activeThisWeek) || groupRows[0];
    const slots: Partial<Record<RestaurantServiceKey, ConsumptionRow>> = {};
    if (isMultiService) {
      for (const r of groupRows) {
        if (
          r.subsection === 'DESAYUNOS' ||
          r.subsection === 'ALMUERZO' ||
          r.subsection === 'CENAS'
        ) {
          if (!slots[r.subsection]) {
            slots[r.subsection] = r;
          }
        }
      }
    }
    groups.push({
      key,
      isMultiService,
      baseRow,
      allRows: groupRows,
      slots,
    });
  }

  return groups;
}

/**
 * Generates a consolidated 2D matrix listing each venue once with separate
 * Desayuno | Comida | Cenas checkboxes and independent schedules.
 */
export function buildConsolidatedMasterMatrix(items: ConsumptionRow[]): string[][] {
  const header = [
    'Sección',
    'No. Mapa',
    'Centro de Consumo',
    'Especialidad / Subtítulo',
    'Desayuno',
    'Horario Desayuno',
    'Comida',
    'Horario Comida',
    'Cenas',
    'Horario Cenas',
    'Ubicación (Beach/Bar)',
    'Horario Único',
    'Días de cierre',
    'Reservación',
    'Solo adultos',
    'Asterisco',
    'Grand Oasis Cancún',
    'The Pyramid Cancún',
    "Sian Ka'an",
    'Tipo de ícono',
    'Activo esta semana',
    'Nota temporal',
  ];

  const groups = groupConsolidatedVenues(items);
  const rows = groups.map((g) => {
    const b = g.baseRow;
    const displayName = b.nameTag ? `${b.name} ${b.nameTag}` : b.name;
    const des = g.slots.DESAYUNOS;
    const alm = g.slots.ALMUERZO;
    const cen = g.slots.CENAS;
    const anyActive = g.allRows.some((r) => r.activeThisWeek);

    return [
      b.section,
      b.mapNumber,
      displayName,
      b.subtitle,
      g.isMultiService ? (des ? 'SI' : 'NO') : '-',
      g.isMultiService ? des?.schedule ?? '' : '',
      g.isMultiService ? (alm ? 'SI' : 'NO') : '-',
      g.isMultiService ? alm?.schedule ?? '' : '',
      g.isMultiService ? (cen ? 'SI' : 'NO') : '-',
      g.isMultiService ? cen?.schedule ?? '' : '',
      g.isMultiService ? '' : b.subsection,
      g.isMultiService ? '' : b.schedule,
      b.closedDays,
      b.reservationRequired ? 'SI' : 'NO',
      b.adultsOnly ? 'SI' : 'NO',
      b.hasAsterisk ? 'SI' : 'NO',
      b.accessGOC,
      b.accessPyramid,
      b.accessSianKaan,
      b.iconType,
      anyActive ? 'SI' : 'NO',
      b.tempNote,
    ];
  });

  return [header, ...rows];
}

export function parseConsolidatedMasterMatrix(rows: unknown[][]): ConsumptionRow[] {
  if (!rows || rows.length < 2) return [];

  let startIndex = 0;
  for (let i = 0; i < Math.min(rows.length, 5); i++) {
    const joined = (rows[i] || []).map((c) => String(c ?? '').toLowerCase()).join(' | ');
    if (joined.includes('desayuno') && joined.includes('comida') && joined.includes('cenas')) {
      startIndex = i + 1;
      break;
    }
  }
  if (startIndex === 0) return [];

  const expanded: ConsumptionRow[] = [];

  for (let i = startIndex; i < rows.length; i++) {
    const r = rows[i] || [];
    const rawSection = String(r[0] ?? '').trim();
    const mapNumber = String(r[1] ?? '').trim() || '1';
    const rawName = String(r[2] ?? '').trim();
    if (!rawName) continue;

    let finalName = rawName.replace(/\*+$/, '').trim();
    let nameTag: string | undefined;
    if (/\s+FAST FOOD$/i.test(finalName)) {
      finalName = finalName.replace(/\s+FAST FOOD$/i, '').trim();
      nameTag = 'FAST FOOD';
    }

    const subtitle = String(r[3] ?? '').trim();
    const closedDays = String(r[12] ?? '')
      .trim()
      .replace(/^CIERRA\s*\|\s*CLOSED\s*/i, '')
      .toUpperCase();
    const reservationRequired = normalizeBooleanFlag(r[13], false);
    const adultsOnly = normalizeBooleanFlag(r[14], false);
    const hasAsterisk = rawName.endsWith('*') || normalizeBooleanFlag(r[15], false);
    const accessGOC = normalizeAccessLevel(r[16] ?? '✓');
    const accessPyramid = normalizeAccessLevel(r[17] ?? '✓');
    const accessSianKaan = normalizeAccessLevel(r[18] ?? '✓');
    const activeThisWeek =
      r[20] === undefined || String(r[20]).trim() === ''
        ? true
        : normalizeBooleanFlag(r[20], true);
    const tempNote = String(r[21] ?? '').trim();

    if (rawSection.toUpperCase().includes('REST')) {
      const iconType = normalizeIconType(String(r[19] ?? ''), 'RESTAURANTES', finalName);
      const serviceChecks: Array<{
        flag: unknown;
        sched: unknown;
        sub: RestaurantServiceKey;
      }> = [
        { flag: r[4], sched: r[5], sub: 'DESAYUNOS' },
        { flag: r[6], sched: r[7], sub: 'ALMUERZO' },
        { flag: r[8], sched: r[9], sub: 'CENAS' },
      ];

      for (const svc of serviceChecks) {
        if (normalizeBooleanFlag(svc.flag, false)) {
          const schedText = String(svc.sched ?? '').trim() || DEFAULT_SERVICE_SCHEDULES[svc.sub];
          expanded.push({
            id: `cons-${i + 1}-${svc.sub.toLowerCase()}-${finalName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            order: expanded.length + 1,
            section: 'RESTAURANTES',
            subsection: svc.sub,
            mapNumber,
            name: finalName.toUpperCase(),
            nameTag,
            subtitle,
            schedule: schedText,
            closedDays,
            reservationRequired,
            adultsOnly,
            hasAsterisk,
            accessGOC,
            accessPyramid,
            accessSianKaan,
            iconType,
            activeThisWeek,
            tempNote,
          });
        }
      }
    } else {
      const { section, subsection } = normalizeSectionAndSubsection(
        rawSection,
        String(r[10] ?? '')
      );
      const iconType = normalizeIconType(String(r[19] ?? ''), section, finalName);
      expanded.push({
        id: `cons-${i + 1}-${finalName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        order: expanded.length + 1,
        section,
        subsection,
        mapNumber,
        name: finalName.toUpperCase(),
        nameTag,
        subtitle,
        schedule: String(r[11] ?? '').trim(),
        closedDays,
        reservationRequired,
        adultsOnly,
        hasAsterisk,
        accessGOC,
        accessPyramid,
        accessSianKaan,
        iconType,
        activeThisWeek,
        tempNote,
      });
    }
  }

  return expanded;
}
