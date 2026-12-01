export type MainSection = 'RESTAURANTES' | 'BEACH_CLUBS' | 'BARES';

export type SubSection =
  | 'DESAYUNOS'
  | 'ALMUERZO'
  | 'CENAS'
  | 'ALL_DAY'
  | 'TERRAZA_POOL'
  | 'PALMAR_1'
  | 'PALMAR_2'
  | 'THE_PYRAMID';

export type IconCategory =
  | 'restaurant' // Círculo rojo
  | 'snack' // Triángulo morado
  | 'bar' // Cubo negro
  | 'beach_club' // Cubo naranja-amarillo
  | 'cafe'; // Dodecaedro azul-turquesa

export type AccessLevel =
  | '✓' // Incluido
  | '$' // Con costo adicional
  | '$✓' // Incluido + opción con costo (Beach Clubs)
  | '✓*' // Incluido con beneficio socio Pirámide
  | '-'; // No disponible / vacío

export interface ConsumptionRow {
  id: string;
  order: number;
  section: MainSection;
  subsection: SubSection;
  mapNumber: string; // Col C
  name: string; // Col D
  nameTag?: string; // Ej. "FAST FOOD" junto a HIPPIE CHIC / LA PLACITA
  subtitle: string; // Col E
  subtitleLine2?: string; // Segunda línea opcional o modalidad adicional
  middleNoteLine1?: string; // Texto central en Beach Clubs (ej. Parcelas y camas en la Playa)
  middleNoteLine2?: string; // Ej. Beach Bed & Lot
  isSplitTier?: boolean; // Ej. Sian Ka'an Beach Club con 2 renglones de acceso
  tier2Label?: string; // Ej. Palapas de playa · Beach Palapa
  tier2AccessGOC?: AccessLevel;
  tier2AccessPyramid?: AccessLevel;
  tier2AccessSianKaan?: AccessLevel;
  schedule: string; // Col F
  closedDays: string; // Col G (ej. LUN-MON -> CIERRA | CLOSED LUN-MON)
  reservationRequired: boolean; // Col H (ícono reloj)
  adultsOnly: boolean; // Col I (ícono 18+)
  hasAsterisk: boolean; // Col J (* naranja junto al nombre)
  hasInlineExtraCostBadge?: boolean; // ($) junto al subtítulo (ej. Oasis Beach Club)
  accessGOC: AccessLevel; // Col K (Grand Oasis Cancún)
  accessPyramid: AccessLevel; // Col L (The Pyramid Cancún)
  accessSianKaan: AccessLevel; // Col M (Sian Ka'an)
  iconType: IconCategory; // Col N (Tipo de ícono del mapa)
  activeThisWeek: boolean; // Col O (Activo esta semana: NO oculta sin borrar)
  tempNote: string; // Col P (Nota temporal de la semana)
}

export interface FixedTexts {
  validityText: string; // Celda B2 en "Textos fijos": "09 - 15 NOV 2026"
  validityPrefix: string; // "Guía válida / Guide Valid:"
  restaurantsHeaderHours: string; // "12:30 - 16:00 H"
  beachClubsHeaderHours: string; // "10:00-18:00 H"
  gazeboTitleLine1: string; // "EL MIRADOR"
  gazeboTitleLine2: string; // "TERRAZA GAZEBO"
  yogaLabel: string; // "YOGA | 8:00 h"
  yogaDaysEs: string; // "Lunes a Sábado"
  yogaDaysEn: string; // "Monday to Saturday"
  pilatesLabel: string; // "PILATES | 9:00 h"
  pilatesDaysEs: string; // "Lunes a Sábado"
  pilatesDaysEn: string; // "Monday to Saturday"
  appDownloadCta: string; // "¡Descárgala ya! Download now!"
  appQrUrl: string; // URL codificada en el QR
  reservationFootnoteEs: string;
  reservationFootnoteEn: string;
  asteriskFootnoteEs: string;
  asteriskFootnoteEn: string;
  scheduleDisclaimerEs: string;
  scheduleDisclaimerEn: string;
  screensDisclaimerEs: string;
  screensDisclaimerEn: string;
  rainNoticeText: string;
}

export interface SyncLogEntry {
  id: string;
  timestamp: string;
  direction: 'pull' | 'push' | 'import' | 'export';
  status: 'success' | 'warning' | 'error';
  message: string;
  rowCount: number;
}

export interface SyncConfig {
  spreadsheetUrl: string;
  appsScriptWebhookUrl: string;
  sheetNameMaster: string;
  sheetNameFixed: string;
  autoSyncOnSave: boolean;
  lastSyncedAt: string | null;
  driveSpreadsheetId?: string;
  driveSpreadsheetName?: string;
  pendingRemoteSync?: boolean;
}

export interface GuideDatabaseState {
  items: ConsumptionRow[];
  fixedTexts: FixedTexts;
  syncConfig: SyncConfig;
  syncHistory: SyncLogEntry[];
  entertainmentProgramUrl?: string;
  entertainmentProgramName?: string;
  resortMapUrl?: string;
  resortMapName?: string;
  updatedAt: string;
}

export const SECTION_LABELS: Record<MainSection, string> = {
  RESTAURANTES: 'Restaurantes & Snacks',
  BEACH_CLUBS: 'Beach Clubs',
  BARES: 'Bares, Cafeterías & Gelatería',
};

export const SUBSECTION_META: Record<
  SubSection,
  { section: MainSection; label: string; printLabel: string; color: string }
> = {
  DESAYUNOS: {
    section: 'RESTAURANTES',
    label: 'Desayunos · Breakfast',
    printLabel: 'DESAYUNOS | BREAKFAST',
    color: '#E6552B',
  },
  ALMUERZO: {
    section: 'RESTAURANTES',
    label: 'Almuerzo · Lunch',
    printLabel: 'ALMUERZO · LUNCH',
    color: '#00A887',
  },
  CENAS: {
    section: 'RESTAURANTES',
    label: 'Cenas · Dinner',
    printLabel: 'CENAS · DINNER',
    color: '#4C286E',
  },
  ALL_DAY: {
    section: 'BEACH_CLUBS',
    label: 'All Day (Beach Clubs)',
    printLabel: 'ALL DAY',
    color: '#47B649',
  },
  TERRAZA_POOL: {
    section: 'BEACH_CLUBS',
    label: 'Terraza Pool',
    printLabel: 'TERRAZA POOL',
    color: '#116835',
  },
  PALMAR_1: {
    section: 'BARES',
    label: 'Palmar 1 - Playa 1',
    printLabel: 'PALMAR 1 - PLAYA 1',
    color: '#F39A27',
  },
  PALMAR_2: {
    section: 'BARES',
    label: 'Palmar 2 - Playa 2',
    printLabel: 'PALMAR 2 - PLAYA 2',
    color: '#0097A7',
  },
  THE_PYRAMID: {
    section: 'BARES',
    label: 'The Pyramid',
    printLabel: 'THE PYRAMID',
    color: '#1A1A1A',
  },
};

export const ICON_CATEGORY_META: Record<
  IconCategory,
  { label: string; shapeLabel: string; color: string }
> = {
  restaurant: {
    label: 'Restaurante',
    shapeLabel: 'Círculo Rojo',
    color: '#AD2328',
  },
  snack: {
    label: 'Snacks / Fast Food',
    shapeLabel: 'Triángulo Morado',
    color: '#51336B',
  },
  bar: {
    label: 'Bar',
    shapeLabel: 'Cubo Negro',
    color: '#231F20',
  },
  beach_club: {
    label: 'Beach Club',
    shapeLabel: 'Cubo Naranja-Amarillo',
    color: '#DFA026',
  },
  cafe: {
    label: 'Cafetería / Gelatería',
    shapeLabel: 'Dodecaedro Azul',
    color: '#2B7D8C',
  },
};
