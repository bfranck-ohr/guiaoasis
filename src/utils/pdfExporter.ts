import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import QRCode from 'qrcode';
import {
  AccessLevel,
  ConsumptionRow,
  FixedTexts,
  IconCategory,
} from '../types/guide';
import {
  DEFAULT_ENTERTAINMENT_PROGRAM_URL,
  DEFAULT_RESORT_MAP_URL,
} from '../data/masterSeed';
import { parseGuideDateInfo } from './guideMetadata';
import { formatClosedDays, groupActiveGuideRows } from './sheetNormalizer';

export interface GeneratedGuidePdf {
  blob: Blob;
  filename: string;
  yearFolder: string;
}

export interface ExportGuidePdfParams {
  items: ConsumptionRow[];
  fixedTexts: FixedTexts;
  entertainmentProgramUrl?: string;
  resortMapUrl?: string;
}

// US Letter Landscape exact dimensions (mm)
const PAGE_W = 279.4;
const PAGE_H = 215.9;
const PX_TO_MM = 25.4 / 96; // 0.2645833333mm per CSS px

// Page 1 GuideCanvas inner 1067x822 grid @ 0.92 centered inside 1056x816 sheet
const GRID_SCALE = 0.92 * PX_TO_MM; // 0.2434166667 mm per grid-px
const OX = ((1056 - 1067 * 0.92) / 2) * PX_TO_MM;
const OY = ((816 - 822 * 0.92) / 2) * PX_TO_MM;
const FONT_SCALE = 0.92 * 0.75; // grid-px to PDF pt (0.69)

const gx = (x: number) => OX + x * GRID_SCALE;
const gy = (y: number) => OY + y * GRID_SCALE;
const gw = (w: number) => w * GRID_SCALE;
const pt = (px: number) => px * FONT_SCALE;

// Font aliases registered from /public/fonts/*.ttf
type FontAlias =
  | 'Montserrat400'
  | 'Montserrat500'
  | 'Montserrat600'
  | 'Montserrat700'
  | 'Montserrat800'
  | 'Montserrat400I'
  | 'Montserrat700I'
  | 'Jakarta600'
  | 'Jakarta700'
  | 'Jakarta800'
  | 'Jakarta400I';

const FONT_DEFS: { alias: FontAlias; file: string }[] = [
  { alias: 'Montserrat400', file: 'Montserrat-Regular.ttf' },
  { alias: 'Montserrat500', file: 'Montserrat-Medium.ttf' },
  { alias: 'Montserrat600', file: 'Montserrat-SemiBold.ttf' },
  { alias: 'Montserrat700', file: 'Montserrat-Bold.ttf' },
  { alias: 'Montserrat800', file: 'Montserrat-ExtraBold.ttf' },
  { alias: 'Montserrat400I', file: 'Montserrat-Italic.ttf' },
  { alias: 'Montserrat700I', file: 'Montserrat-BoldItalic.ttf' },
  { alias: 'Jakarta600', file: 'PlusJakartaSans-SemiBold.ttf' },
  { alias: 'Jakarta700', file: 'PlusJakartaSans-Bold.ttf' },
  { alias: 'Jakarta800', file: 'PlusJakartaSans-ExtraBold.ttf' },
  { alias: 'Jakarta400I', file: 'PlusJakartaSans-Italic.ttf' },
];

let cachedFontDataPromise: Promise<Record<FontAlias, string>> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadAllFontsBase64(): Promise<Record<FontAlias, string>> {
  if (!cachedFontDataPromise) {
    cachedFontDataPromise = (async () => {
      const entries = await Promise.all(
        FONT_DEFS.map(async ({ alias, file }) => {
          const resp = await fetch(`/fonts/${file}`);
          if (!resp.ok) {
            throw new Error(`No se pudo cargar la tipografía /fonts/${file}`);
          }
          const buf = await resp.arrayBuffer();
          return [alias, arrayBufferToBase64(buf)] as const;
        })
      );
      return Object.fromEntries(entries) as Record<FontAlias, string>;
    })();
  }
  return cachedFontDataPromise;
}

function registerFontsOnDoc(doc: jsPDF, fontData: Record<FontAlias, string>): void {
  for (const { alias, file } of FONT_DEFS) {
    doc.addFileToVFS(file, fontData[alias]);
    doc.addFont(file, alias, 'normal');
  }
}

function parseSvgElement(svgMarkup: string): SVGSVGElement {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(svgMarkup.trim(), 'image/svg+xml');
  const root = parsed.documentElement as unknown as SVGSVGElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') {
    throw new Error('SVG inválido al exportar PDF.');
  }
  return root;
}

async function drawSvg(
  doc: jsPDF,
  svgMarkup: string,
  x: number,
  y: number,
  width: number,
  height: number
): Promise<void> {
  const el = parseSvgElement(svgMarkup);
  await doc.svg(el, { x, y, width, height });
}

function fitTextFontSize(
  doc: jsPDF,
  text: string,
  maxWidthMm: number,
  basePt: number,
  minPt: number
): number {
  let size = basePt;
  doc.setFontSize(size);
  while (size > minPt && doc.getTextWidth(text) > maxWidthMm) {
    size = Number((size - 0.25).toFixed(2));
    doc.setFontSize(size);
  }
  return size;
}

/**
 * Draws bottom-to-top rotated text (angle: 90) centered around (xCenterMm, yCenterMm).
 * With angle: 90 and baseline: 'alphabetic', ascenders extend leftward (-X) by capHeightMm,
 * so anchoring the baseline at xCenterMm + capHeightMm / 2 centers the glyphs visually on xCenterMm.
 */
function drawVerticalSidebarText(
  doc: jsPDF,
  text: string,
  xCenterMm: number,
  yCenterMm: number,
  maxHeightMm: number,
  basePt: number,
  minPt: number
): void {
  const usedPt = fitTextFontSize(doc, text, maxHeightMm, basePt, minPt);
  const wMm = doc.getTextWidth(text);
  const capHeightMm = usedPt * 0.352778 * 0.72;
  doc.text(text, xCenterMm + capHeightMm / 2, yCenterMm + wMm / 2, {
    angle: 90,
    baseline: 'alphabetic',
  });
}

// ============================================================================
// Pure Vector SVG Builders (Zero CSS classes / Zero <text> tags)
// ============================================================================

let svgUid = 0;

function buildCategoryShapeSvg(category: IconCategory | 'entertainment'): string {
  svgUid += 1;
  if (category === 'restaurant') {
    const gradId = `pdf-rest-g-${svgUid}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88.38 88.38">
      <defs>
        <linearGradient id="${gradId}" x1="75.66" y1="61.65" x2="11.83" y2="26.24" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#801a13"/>
          <stop offset="0.51" stop-color="#a32425"/>
          <stop offset="1" stop-color="#e24556"/>
        </linearGradient>
      </defs>
      <path fill="#ffffff" d="M44.19,0C19.82,0,0,19.82,0,44.19s19.82,44.19,44.19,44.19,44.19-19.82,44.19-44.19S68.56,0,44.19,0h0Z"/>
      <circle fill="url(#${gradId})" cx="44.19" cy="44.19" r="39.19"/>
    </svg>`;
  }
  if (category === 'snack') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 99.67 93.83">
      <polygon fill="#6d4796" points="49.84 88.52 49.84 5.32 5.32 64.49 49.84 88.52"/>
      <polygon fill="#56225f" points="49.84 88.52 49.84 5.32 94.35 64.49 49.84 88.52"/>
      <path fill="#ffffff" d="M49.84,5.32l44.52,59.18-44.52,24.02L5.32,64.49,49.84,5.32M49.84,0c-1.67,0-3.24.79-4.25,2.12L1.07,61.3c-.93,1.24-1.28,2.82-.94,4.33.33,1.51,1.31,2.81,2.67,3.54l44.52,24.02c.79.43,1.66.64,2.52.64s1.74-.21,2.52-.64l44.52-24.02c1.36-.74,2.34-2.03,2.67-3.54.33-1.51-.01-3.09-.94-4.33L54.08,2.12c-1-1.33-2.58-2.12-4.25-2.12h0Z"/>
    </svg>`;
  }
  if (category === 'bar') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 83.53 86.85">
      <polygon fill="#5a4c41" points="41.77 34.87 41.77 81.85 6.79 62.32 5 18.53 41.77 34.87"/>
      <polygon fill="#271d14" points="41.77 34.87 41.77 81.85 76.74 62.32 78.53 18.53 41.77 34.87"/>
      <polygon fill="#515f79" points="41.77 5 5 18.53 41.77 34.87 78.53 18.53 41.77 5"/>
      <path fill="#ffffff" d="M41.77,5l36.77,13.53-1.79,43.79-34.98,19.53L6.79,62.32l-1.79-43.79L41.77,5M41.77,0c-.58,0-1.17.1-1.73.31L3.27,13.84C1.24,14.59-.08,16.57,0,18.74l1.79,43.79c.07,1.74,1.04,3.31,2.56,4.16l34.98,19.53c.76.42,1.6.63,2.44.63s1.68-.21,2.44-.63l34.98-19.53c1.52-.85,2.49-2.42,2.56-4.16l1.79-43.79c.09-2.17-1.23-4.15-3.27-4.9L43.49.31c-.56-.21-1.14-.31-1.73-.31h0Z"/>
    </svg>`;
  }
  if (category === 'beach_club') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 83.02 86.34">
      <polygon fill="#f59a39" points="41.51 34.36 41.51 81.34 6.53 62.45 5 18.15 41.51 34.36"/>
      <polygon fill="#bc5b17" points="41.51 34.36 41.51 81.34 76.49 62.45 78.02 18.15 41.51 34.36"/>
      <polygon fill="#de8c40" points="41.51 5 5 18.15 41.51 34.36 78.02 18.15 41.51 5"/>
      <path fill="#ffffff" d="M41.51,5l36.51,13.15-1.53,44.3-34.98,18.89L6.53,62.45l-1.53-44.3L41.51,5h0M41.51,0c-.57,0-1.15.1-1.69.3L3.31,13.44C1.26,14.18-.07,16.15,0,18.32l1.53,44.3c.06,1.77,1.06,3.38,2.62,4.23l34.98,18.89c.74.4,1.56.6,2.38.6s1.63-.2,2.38-.6l34.98-18.89c1.56-.84,2.56-2.45,2.62-4.23l1.53-44.3c.08-2.17-1.26-4.14-3.3-4.88L43.2.3c-.55-.2-1.12-.3-1.69-.3h0Z"/>
    </svg>`;
  }
  if (category === 'entertainment') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80.47 85.66">
      <polygon fill="#e83b86" points="40.23 5 16.34 39.43 64.13 39.43 40.23 5"/>
      <polygon fill="#bd206e" points="40.23 80.66 16.34 39.43 64.13 39.43 40.23 80.66"/>
      <polygon fill="#bd206e" points="64.13 39.43 75.47 22.21 40.23 5 64.13 39.43"/>
      <polygon fill="#e774ab" points="16.34 39.43 5 22.21 40.23 5 16.34 39.43"/>
      <polygon fill="#dd2e81" points="16.34 39.43 5 65.43 40.23 80.66 16.34 39.43"/>
      <polygon fill="#9c1451" points="64.13 39.43 75.47 65.43 40.23 80.66 64.13 39.43"/>
      <polygon fill="#891249" points="75.47 65.43 75.47 22.21 64.13 39.43 75.47 65.43"/>
      <polygon fill="#e5579a" points="5 65.43 5 22.21 16.34 39.43 5 65.43"/>
      <path fill="#ffffff" d="M40.23,5l35.23,17.21v43.21l-35.23,15.23-35.23-15.23V22.21L40.23,5M40.23,0c-.75,0-1.5.17-2.19.51L2.81,17.72c-1.72.84-2.81,2.58-2.81,4.49v43.21c0,1.99,1.19,3.8,3.02,4.59l35.23,15.23c.63.27,1.31.41,1.98.41s1.35-.14,1.98-.41l35.23-15.23c1.83-.79,3.02-2.6,3.02-4.59V22.21c0-1.91-1.09-3.65-2.81-4.49L42.43.51c-.69-.34-1.44-.51-2.19-.51h0Z"/>
    </svg>`;
  }
  // cafe
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80.47 85.66">
    <polygon fill="#43a8c7" points="40.23 5 16.34 39.43 64.13 39.43 40.23 5"/>
    <polygon fill="#2687a1" points="40.23 80.66 16.34 39.43 64.13 39.43 40.23 80.66"/>
    <polygon fill="#2687a1" points="64.13 39.43 75.47 22.21 40.23 5 64.13 39.43"/>
    <polygon fill="#6dc7de" points="16.34 39.43 5 22.21 40.23 5 16.34 39.43"/>
    <polygon fill="#43a8c7" points="16.34 39.43 5 65.43 40.23 80.66 16.34 39.43"/>
    <polygon fill="#206278" points="64.13 39.43 75.47 65.43 40.23 80.66 64.13 39.43"/>
    <polygon fill="#2e798d" points="75.47 65.43 75.47 22.21 64.13 39.43 75.47 65.43"/>
    <polygon fill="#3eb9d4" points="5 65.43 5 22.21 16.34 39.43 5 65.43"/>
    <path fill="#ffffff" d="M40.23,5l35.23,17.21v43.21l-35.23,15.23-35.23-15.23V22.21L40.23,5M40.23,0c-.75,0-1.5.17-2.19.51L2.81,17.72c-1.72.84-2.81,2.58-2.81,4.49v43.21c0,1.99,1.19,3.8,3.02,4.59l35.23,15.23c.63.27,1.31.41,1.98.41s1.35-.14,1.98-.41l35.23-15.23c1.83-.79,3.02-2.6,3.02-4.59V22.21c0-1.91-1.09-3.65-2.81-4.49L42.43.51c-.69-.34-1.44-.51-2.19-.51h0Z"/>
  </svg>`;
}

const SVG_GOC_BADGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16.74 16.74">
  <rect fill="#342e6e" width="16.74" height="16.74"/>
  <g fill="#ffffff" fill-rule="evenodd">
    <path d="M9.99,8.37c.1-.05.18-.11.25-.18.69-.75-.49-1.41-.11-2.14.33-.58.89-.42,1-.37-.19.1-.41.26-.46.59-.09.58.61,1.1.32,1.71-.09.21-.4.58-.99.4"/>
    <path d="M12,8.37c.1-.05.18-.11.25-.18.69-.75-.49-1.41-.11-2.14.33-.58.89-.42,1-.37-.19.1-.41.26-.46.59-.08.58.61,1.1.32,1.71-.09.21-.4.58-.99.4"/>
    <path d="M10.99,8.37c.1-.05.18-.11.25-.18.69-.75-.49-1.41-.11-2.14.33-.58.89-.42,1-.37-.19.1-.41.26-.46.59-.08.58.61,1.1.32,1.71-.09.21-.4.58-.99.4"/>
    <path d="M9.18,9.77c.09.07.18.11.28.13.99.22.97-1.13,1.8-1.17.67,0,.8.56.82.68-.18-.11-.43-.22-.74-.1-.55.22-.65,1.08-1.32,1.13-.22.03-.71-.06-.84-.66"/>
    <path d="M10.18,11.51c.09.06.18.1.28.13.99.23.97-1.13,1.8-1.17.67,0,.81.56.82.68-.18-.11-.43-.22-.74-.1-.55.22-.65,1.08-1.32,1.13-.22.03-.71-.06-.84-.66"/>
    <path d="M9.68,10.64c.09.07.18.1.28.13.99.23.97-1.13,1.8-1.17.67,0,.81.56.82.68-.18-.11-.43-.22-.74-.1-.55.22-.65,1.08-1.32,1.13-.22.03-.71-.06-.84-.66"/>
    <path d="M7.57,9.77c-.01.11,0,.21.03.31.3.97,1.46.28,1.91.97.34.58-.09.98-.18,1.05,0-.21-.02-.48-.28-.69-.46-.37-1.26-.02-1.64-.58-.14-.18-.3-.64.15-1.06"/>
    <path d="M6.56,11.51c0,.11,0,.21.03.31.3.97,1.46.28,1.91.97.34.58-.08.98-.17,1.05,0-.21-.02-.48-.28-.69-.46-.36-1.26-.02-1.64-.58-.14-.18-.31-.64.15-1.05"/>
    <path d="M7.06,10.64c-.01.11,0,.21.03.3.3.97,1.46.28,1.91.97.34.58-.09.98-.18,1.05,0-.21-.02-.48-.28-.69-.46-.37-1.26-.02-1.64-.58-.14-.18-.31-.64.15-1.05"/>
    <path d="M6.76,8.37c-.1.05-.18.11-.25.18-.69.75.49,1.41.11,2.14-.33.58-.89.42-1,.37.19-.1.41-.26.46-.59.08-.59-.61-1.1-.32-1.71.09-.21.4-.58.99-.4"/>
    <path d="M4.75,8.37c-.1.05-.18.11-.25.18-.69.75.49,1.41.12,2.14-.33.58-.89.42-1,.37.19-.1.41-.26.46-.59.09-.59-.61-1.1-.32-1.71.09-.21.4-.58.99-.4"/>
    <path d="M5.75,8.37c-.1.05-.18.11-.25.18-.69.75.49,1.41.11,2.14-.33.58-.89.42-1,.37.19-.1.41-.26.46-.59.09-.59-.61-1.1-.32-1.71.09-.21.4-.58.99-.4"/>
    <path d="M7.57,6.97c-.09-.06-.18-.1-.28-.13-.99-.23-.97,1.13-1.8,1.17-.67,0-.8-.56-.82-.68.18.11.43.22.74.1.55-.22.65-1.08,1.32-1.13.22-.03.71.06.84.66"/>
    <path d="M6.56,5.23c-.09-.06-.19-.1-.28-.13-.99-.23-.97,1.13-1.8,1.17-.67,0-.8-.56-.82-.68.18.11.43.22.74.1.55-.22.65-1.08,1.32-1.13.22-.03.71.06.84.66"/>
    <path d="M7.06,6.1c-.09-.07-.18-.1-.28-.13-.99-.23-.97,1.13-1.8,1.17-.67,0-.8-.56-.82-.68.18.11.43.22.74.1.55-.22.65-1.08,1.32-1.13.22-.03.71.06.84.66"/>
    <path d="M9.18,6.97c.01-.11,0-.21-.03-.3-.3-.97-1.46-.28-1.91-.97-.34-.58.08-.98.18-1.05,0,.22.02.48.28.69.46.36,1.26.02,1.64.58.14.18.31.64-.15,1.06"/>
    <path d="M10.18,5.23c.01-.11,0-.21-.03-.3-.3-.97-1.46-.28-1.91-.97-.34-.58.08-.98.17-1.05,0,.21.03.48.28.69.46.36,1.26.02,1.64.58.14.18.31.64-.15,1.06"/>
    <path d="M9.68,6.1c0-.11,0-.21-.03-.3-.3-.97-1.46-.28-1.91-.97-.34-.58.09-.98.17-1.05,0,.21.02.48.28.69.46.37,1.26.02,1.64.58.14.18.31.64-.15,1.06"/>
  </g>
</svg>`;

const SVG_PYRAMID_BADGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16.74 16.74">
  <rect fill="#1b1514" width="16.74" height="16.74"/>
  <path fill="#aab7b3" d="M6.86,4.01h3.1c1.42,0,2.58,1.16,2.58,2.58s-1.05,2.52-2.58,2.58c0,0-2.91-.06-3.1,5.05v-3.08c0-1.71,1.39-3.1,3.1-3.1.8,0,1.45-.65,1.45-1.45s-.65-1.45-1.45-1.45h-1.96s-1.13-.03-1.13-1.13"/>
</svg>`;

const SVG_SK_BADGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16.74 16.74">
  <rect fill="#98772d" width="16.74" height="16.74"/>
  <g fill="#ffffff">
    <path d="M5.27,11.25c1.07,0,1.63-.49,1.64-1.25,0-1.98-4.18-.46-4.17-3,0-1.45,1.13-1.89,2.52-1.88,1.12,0,2.28.2,2.28,1.09,0,.21-.07.46-.22.76,0-.99-.99-1.15-2.06-1.16s-1.68.27-1.68,1.1c0,1.78,4.18.21,4.17,3.03,0,1.33-1.08,1.99-2.47,1.99-1.12,0-2.41-.2-2.41-1.1,0-.21.07-.46.22-.75,0,.99,1.13,1.16,2.19,1.16"/>
    <path d="M9.07,12.02s-.79,0-.79-.47l.03-6.31s.79,0,.79.47v2.37c1.29-.1,1.91-.89,2.7-2.32.25-.45.61-.53.88-.53.16,0,.27.03.27.03-.55.83-1.24,2.76-2.66,3.09,1.51.22,2.37,2.81,2.92,3.64,0,0-.11.03-.27.03-.26,0-.72-.09-.96-.54-.76-1.44-1.28-2.76-2.89-2.87v3.41Z"/>
  </g>
</svg>`;

const SVG_CHECKMARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.8 -0.8 10.9 10.37">
  <path fill="#1b1514" d="M.38,6.94s1.97.43,2.65,1.3c.63.79,1.48.57,1.74.2.26-.36.67-5.96,4.52-8.1,0,0,.08-.44-.78-.31-.76.11-4.12,2.41-4.89,6.98,0,0-1.54-1.16-3.25-.66,0,0-.85.31,0,.6Z"/>
</svg>`;

const SVG_DOLLAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.8 -0.8 12.71 12.33">
  <g fill="#219339">
    <path d="M.65,5.36c0,2.62,2.19,4.74,4.9,4.74,2.71,0,4.9-2.12,4.91-4.73,0-2.62-2.19-4.74-4.9-4.74-2.71,0-4.9,2.12-4.91,4.73M0,5.36C0,2.4,2.49,0,5.56,0c3.07,0,5.55,2.41,5.55,5.37,0,2.97-2.49,5.36-5.56,5.36C2.48,10.73,0,8.33,0,5.36"/>
    <path d="M5.23,8.03c-.65-.09-1.29-.36-1.79-.75l.61-.86c.41.32.79.54,1.24.63l.02-1.21c-1.1-.31-1.63-.73-1.62-1.64v-.02c.01-.84.66-1.39,1.62-1.48v-.44s.8,0,.8,0v.47c.54.07.99.28,1.41.57l-.52.89c-.3-.21-.63-.37-.94-.46v1.16c1.14.33,1.63.8,1.62,1.65v.02c-.01.85-.67,1.39-1.63,1.48v.76s-.81,0-.81,0v-.77ZM5.31,4.71v-1.04c-.36.04-.52.22-.52.47h0c0,.26.1.41.52.57ZM6.01,6.04v1.07c.35-.05.53-.21.53-.48h0c0-.27-.12-.43-.53-.59Z"/>
  </g>
</svg>`;

const SVG_DOLLAR_CHECK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.8 -0.8 23.6 21.6">
  <g transform="translate(0.5, 0.5) scale(0.84)" fill="#219339">
    <path d="M.65,5.36c0,2.62,2.19,4.74,4.9,4.74,2.71,0,4.9-2.12,4.91-4.73,0-2.62-2.19-4.74-4.9-4.74-2.71,0-4.9,2.12-4.91,4.73M0,5.36C0,2.4,2.49,0,5.56,0c3.07,0,5.55,2.41,5.55,5.37,0,2.97-2.49,5.36-5.56,5.36C2.48,10.73,0,8.33,0,5.36"/>
    <path d="M5.23,8.03c-.65-.09-1.29-.36-1.79-.75l.61-.86c.41.32.79.54,1.24.63l.02-1.21c-1.1-.31-1.63-.73-1.62-1.64v-.02c.01-.84.66-1.39,1.62-1.48v-.44s.8,0,.8,0v.47c.54.07.99.28,1.41.57l-.52.89c-.3-.21-.63-.37-.94-.46v1.16c1.14.33,1.63.8,1.62,1.65v.02c-.01.85-.67,1.39-1.63,1.48v.76s-.81,0-.81,0v-.77ZM5.31,4.71v-1.04c-.36.04-.52.22-.52.47h0c0,.26.1.41.52.57ZM6.01,6.04v1.07c.35-.05.53-.21.53-.48h0c0-.27-.12-.43-.53-.59Z"/>
  </g>
  <g transform="translate(8.4, 6.8) scale(1.22)">
    <path fill="#1b1514" d="M.38,6.94s1.97.43,2.65,1.3c.63.79,1.48.57,1.74.2.26-.36.67-5.96,4.52-8.1,0,0,.08-.44-.78-.31-.76.11-4.12,2.41-4.89,6.98,0,0-1.54-1.16-3.25-.66,0,0-.85.31,0,.6Z"/>
  </g>
</svg>`;

const SVG_ADULTS_ONLY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10.47 10.12">
  <g fill="#1b1514">
    <path d="M9.86,5.06c0,2.47-2.07,4.46-4.63,4.46-2.55,0-4.62-2.01-4.62-4.47,0-2.47,2.07-4.46,4.63-4.46.73,0,1.41.18,2.02.47.11-.18.26-.34.42-.48C6.95.21,6.12,0,5.24,0,2.35,0,0,2.26,0,5.05c0,2.79,2.34,5.06,5.23,5.06,2.89,0,5.23-2.26,5.24-5.05,0-.4-.05-.78-.14-1.15-.17.13-.36.23-.56.3.06.28.09.56.09.85Z"/>
    <polygon points="3.09 7.33 3.09 4.06 2.33 4.06 2.33 3.22 4.13 3.22 4.13 7.33 3.09 7.33 3.09 7.33"/>
    <path d="M5.99,4.34c0,.29.21.46.59.46s.59-.16.59-.46-.21-.47-.59-.47-.59.17-.59.47h0ZM5.89,6.08c0,.35.25.54.7.54s.7-.19.7-.54-.25-.53-.7-.53-.7.19-.7.53h0ZM8.05,4.28c0,.36-.19.67-.52.85.45.19.73.58.73,1.04,0,.74-.66,1.21-1.68,1.21s-1.68-.46-1.68-1.19c0-.47.3-.87.78-1.06-.35-.19-.57-.52-.57-.88,0-.66.57-1.07,1.47-1.07s1.47.43,1.47,1.1h0Z"/>
    <polygon points="9.35 1.82 9.35 .76 8.58 .76 8.58 1.82 7.53 1.82 7.53 2.59 8.58 2.59 8.58 3.66 9.35 3.66 9.35 2.59 10.42 2.59 10.42 1.82 9.35 1.82 9.35 1.82"/>
  </g>
</svg>`;

const SVG_CLOCK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10.97 10.61">
  <g fill="#d21a24">
    <path d="M.68,5.94c.34,2.56,2.77,4.35,5.42,4,2.65-.36,4.52-2.72,4.18-5.28C9.94,2.1,7.52.32,4.87.66,2.21,1.02.35,3.38.68,5.94M.05,6.03C-.34,3.13,1.78.45,4.78.05c3-.4,5.75,1.63,6.14,4.53.38,2.9-1.74,5.58-4.74,5.98C3.18,10.96.43,8.93.05,6.03"/>
    <path d="M5.93,6.01c-.21,0-.38-.17-.38-.38v-3.15c0-.21.17-.38.38-.38s.38.17.38.38v3.15c0,.21-.17.38-.38.38Z"/>
    <path d="M5.93,6.01h-2.32c-.21,0-.38-.17-.38-.38s.17-.38.38-.38h2.32c.21,0,.38.17.38.38s-.17.38-.38.38Z"/>
  </g>
</svg>`;

const SVG_MAP_PIN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8.12 10.42">
  <path fill="#ffffff" d="M8.12,4.12c0,1.29-.48,2.42-1.19,3.47-.7,1.04-1.57,1.92-2.56,2.69-.18.14-.34.21-.55.05-1.46-1.14-2.71-2.47-3.4-4.21C-.18,4.58-.2,3.08.79,1.68,1.81.25,3.64-.34,5.3.19c1.7.55,2.81,2.1,2.82,3.92ZM4.07,5.49c.79,0,1.44-.64,1.44-1.42,0-.8-.64-1.44-1.45-1.44-.8,0-1.43.64-1.43,1.43,0,.78.65,1.43,1.44,1.43Z"/>
</svg>`;

const SVG_PLATE_HEADER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 11.42 9.51">
  <g fill="#ffffff">
    <path d="M11.42.16v8.99c0,.2-.15.36-.34.36s-.34-.16-.34-.36v-3.15c0-.09-.07-.16-.15-.16-.16,0-.3-.08-.4-.19-.08-.1-.13-.22-.13-.36v-1.37c0-.13,0-.25,0-.38.06-2.09.57-3.54,1.2-3.54.08,0,.15.07.15.16Z"/>
    <path d="M2.11.21v3.33c0,.1-.04.19-.1.26-.01.01-.02.02-.04.03-.02.01-.04.03-.05.04-.27.24-.55.66-.55,1.01v4.27c0,.2-.14.36-.3.36,0,0-.01,0-.02,0,0,0-.01,0-.02,0-.17,0-.3-.16-.3-.36v-4.27c0-.38-.31-.83-.6-1.05-.01-.01-.02-.02-.04-.03-.06-.06-.1-.15-.1-.26V.21c0-.12.09-.21.21-.21s.21.1.21.21v1.87c0,.12.09.21.21.21h0c.11,0,.21-.1.21-.21V.21c0-.12.09-.21.21-.21h.04c.12,0,.21.1.21.21v1.87c0,.12.09.21.21.21h0c.11,0,.21-.1.21-.21V.21c0-.12.09-.21.21-.21s.21.1.21.21Z"/>
    <path d="M9.63,5.29v-1.37c0-.13,0-.26,0-.39,0-.09,0-.18.01-.26-.6-1.6-2.15-2.74-3.96-2.74-1.27,0-2.41.56-3.19,1.45v1.56c0,.23-.09.45-.25.61l-.02.02s-.05.04-.07.06h-.01s0,.02-.01.02c-.23.2-.38.49-.38.63v1.45c.63,1.55,2.15,2.65,3.92,2.65,1.96,0,3.61-1.34,4.09-3.15-.1-.16-.15-.35-.15-.55ZM5.69,7.93c-1.75,0-3.17-1.42-3.17-3.17s1.42-3.17,3.17-3.17,3.17,1.42,3.17,3.17-1.42,3.17-3.17,3.17Z"/>
    <path d="M5.69,2.11c1.46,0,2.64,1.18,2.64,2.64s-1.18,2.64-2.64,2.64-2.64-1.18-2.64-2.64,1.18-2.64,2.64-2.64h0Z"/>
  </g>
</svg>`;

const SVG_UMBRELLA_HEADER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 11.75 9.79">
  <g fill="#ffffff">
    <path d="M10.96,7.61h-5.22c-.15,0-.3-.05-.42-.14l-1.54-1.22c-.36-.29-.9-.16-1.16.24-.22.35-.12.81.2,1.07l1.67,1.31c.3.24.67.37,1.06.37h.17l-.53.54h.59l.53-.54h3.91l.46.54h.59l-.46-.54h.12c.41,0,.82-.24.82-.77,0-.59-.4-.86-.79-.86Z"/>
    <path d="M6.26,7.07h-.53c-.75-1.51-1.53-3.07-1.6-3.2-.07-.1-.04-.24.06-.32.1-.08.25-.06.33.05.02.02.06.08,1.74,3.47Z"/>
    <path d="M2.87,4.5c.1.04.2,0,.23-.11.14-.5.49-.94,1-1.19.51-.24,1.07-.23,1.55-.03.1.04.2,0,.23-.11.14-.5.49-.94,1-1.19.54-.26,1.14-.23,1.64.02.1.05.2-.08.12-.17C7.25.08,4.85-.5,2.8.48.75,1.45-.32,3.67.08,5.8c.02.11.18.12.21,0,.12-.54.49-1.02,1.03-1.28.51-.24,1.07-.23,1.55-.03Z"/>
  </g>
</svg>`;

const SVG_COCKTAIL_HEADER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 11.71 9.76">
  <g fill="#ffffff">
    <path d="M4.84,3.8H.49C.2,3.8-.02,4.04,0,4.33l.45,4.9c.03.3.28.53.58.53h3.26c.3,0,.56-.23.58-.53l.45-4.9c.03-.28-.2-.53-.48-.53ZM4.79,4.33l-.1,1.1H.64l-.1-1.1h4.25Z"/>
    <path d="M9.21,3.69l2.37-2.82c.29-.34.04-.87-.41-.87h-6c-.45,0-.69.53-.41.87l2.37,2.82c.49.59.77,1.33.77,2.1v2.61c0,.44-.36.8-.8.8h0c-.13,0-.26.09-.28.22-.03.17.1.32.26.32h2.16c.14,0,.27-.11.28-.25,0-.15-.11-.28-.27-.28h-.03c-.44,0-.8-.36-.8-.8v-2.61c0-.77.27-1.51.77-2.1ZM6.11,1.63l-.92-1.09h5.98l-.92,1.09h-4.14Z"/>
  </g>
</svg>`;

const SVG_WELLNESS_CRYSTAL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80.47 85.66">
  <polygon fill="#e83b86" points="40.23 5 16.34 39.43 64.13 39.43 40.23 5"/>
  <polygon fill="#bd206e" points="40.23 80.66 16.34 39.43 64.13 39.43 40.23 80.66"/>
  <polygon fill="#bd206e" points="64.13 39.43 75.47 22.21 40.23 5 64.13 39.43"/>
  <polygon fill="#e774ab" points="16.34 39.43 5 22.21 40.23 5 16.34 39.43"/>
  <polygon fill="#dd2e81" points="16.34 39.43 5 65.43 40.23 80.66 16.34 39.43"/>
  <polygon fill="#9c1451" points="64.13 39.43 75.47 65.43 40.23 80.66 64.13 39.43"/>
  <polygon fill="#891249" points="75.47 65.43 75.47 22.21 64.13 39.43 75.47 65.43"/>
  <polygon fill="#e5579a" points="5 65.43 5 22.21 16.34 39.43 5 65.43"/>
  <path fill="#ffffff" d="M40.23,5l35.23,17.21v43.21l-35.23,15.23-35.23-15.23V22.21L40.23,5M40.23,0c-.75,0-1.5.17-2.19.51L2.81,17.72c-1.72.84-2.81,2.58-2.81,4.49v43.21c0,1.99,1.19,3.8,3.02,4.59l35.23,15.23c.63.27,1.31.41,1.98.41s1.35-.14,1.98-.41l35.23-15.23c1.83-.79,3.02-2.6,3.02-4.59V22.21c0-1.91-1.09-3.65-2.81-4.49L42.43.51c-.69-.34-1.44-.51-2.19-.51h0Z"/>
  <g transform="scale(7.92)">
    <circle fill="#ffffff" cx="5.02" cy="2.76" r=".85"/>
    <path fill="#ffffff" d="M8.07,6.32c0,.19-.15.34-.34.34-.08,0-.15-.03-.21-.08-.02,0-.95-.63-.97-.65-.07-.04-.12-.1-.15-.18,0-.01-.19-.38-.36-.72v1.63l.92.34h0c.25.04.44.25.44.5,0,.22-.14.4-.32.47h0s-1.05.38-1.05.38c.01-.06.02-.11.02-.17,0-.37-.2-.7-.5-.88h0s-.07-.04-.11-.06l-.55-.27-.83.31,1.18.43c.18.08.31.26.31.47,0,.28-.23.51-.51.51-.05,0-.09,0-.14-.02h0s-1.97-.72-1.97-.72h0c-.16-.09-.27-.25-.27-.45,0-.24.17-.44.39-.49h0s.97-.36.97-.36v-1.62c-.17.34-.36.71-.36.72-.03.08-.08.14-.15.18-.02.01-.95.64-.97.65-.06.05-.13.08-.21.08-.19,0-.34-.15-.34-.34,0-.13.08-.23.18-.3.02-.01.92-.61.92-.61,0,0,.61-1.23.62-1.25.05-.13.17-.22.32-.22h.19c.21.21.51.34.83.34s.62-.13.83-.34h.19c.14,0,.27.09.32.22.01.02.62,1.25.62,1.25,0,0,.9.6.92.61.1.07.18.17.18.3Z"/>
  </g>
</svg>`;

const SVG_YOGA = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <circle cx="12" cy="12" r="10.2" fill="none" stroke="#FFFFFF" stroke-width="1"/>
  <g transform="translate(6.2, 5.4) scale(1.26)" fill="#FFFFFF">
    <circle cx="4.59" cy="1.28" r="1.28"/>
    <path d="M9.19,6.64c0,.28-.23.51-.51.51-.12,0-.23-.04-.32-.11-.03-.01-1.44-.95-1.46-.97-.1-.06-.19-.15-.23-.26-.01-.02-.29-.57-.55-1.09v2.45l1.38.51h0c.37.05.66.37.66.76,0,.33-.2.6-.49.71h0s-1.58.57-1.58.57c.02-.08.02-.17.02-.26,0-.56-.3-1.06-.76-1.32h-.01c-.05-.04-.11-.06-.17-.09l-.83-.41-1.25.47,1.78.64c.28.12.47.39.47.71,0,.42-.34.77-.77.77-.07,0-.14-.01-.21-.03h0s-2.96-1.08-2.96-1.08h0c-.24-.13-.4-.38-.4-.67,0-.36.25-.66.59-.74h0s1.45-.54,1.45-.54v-2.43c-.26.51-.53,1.07-.55,1.09-.04.11-.13.21-.23.26-.02.02-1.43.96-1.46.97-.09.07-.2.11-.32.11-.28,0-.51-.23-.51-.51,0-.19.12-.35.27-.45.02-.02,1.38-.92,1.38-.92,0,0,.92-1.85.94-1.88.07-.19.26-.33.48-.33h.28c.32.32.76.52,1.25.52s.93-.2,1.25-.52h.28c.22,0,.4.14.48.33.02.03.94,1.88.94,1.88,0,0,1.36.91,1.38.92.15.1.27.25.27.45Z"/>
  </g>
</svg>`;

const SVG_PILATES = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <circle cx="12" cy="12" r="10.2" fill="none" stroke="#FFFFFF" stroke-width="1"/>
  <g transform="translate(4.8, 7.6) scale(1.1)" fill="#FFFFFF">
    <path d="M0,6.75v-.4c.17-.84,1.02-1.37,1.85-1.11.68.22,1.05.92.83,1.61s-.95,1.1-1.66.94c-.53-.12-.91-.52-1.02-1.03Z"/>
    <path d="M9.18,3.53c.17-.2.37-.3.62-.29.23,0,.43.12.58.32l2.62,3.54c.19.25.17.57-.06.78-.21.19-.57.21-.79-.03l-2.31-2.62-1.71,2.41c-.22.31-.61.44-.98.33-.88-.09-1.75-.13-2.63-.02-.34.04-.67.06-.99-.07-.37-.15-.6-.46-.62-.86-.01-.2,0-.37.1-.55l1.03-1.94.1-.79c-.89-.4-1.35-1.37-1.1-2.3S4.17-.09,5.13.01s1.68.86,1.74,1.82-.47,1.73-1.43,1.95c.02-.34.12-.67.03-.99-.06-.22-.16-.21-.26-.27.03.12.07.28.07.4l-.11,1.9-.51,1.41c.24-.13.26-.33.37-.54.56-.04,1.12-.06,1.69-.06.17,0,.27,0,.43.03-.07.17-.07.33-.11.52l.31-.44,1.81-2.21Z"/>
  </g>
</svg>`;

const SVG_OASIS_APP_ARTWORK_BASE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 156.38 63.24">
  <defs>
    <linearGradient id="pdf-oasis-cta-grad" x1="26.78" y1="9.16" x2="156.38" y2="9.16" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#d3255c"/>
      <stop offset="1" stop-color="#e06e29"/>
    </linearGradient>
  </defs>
  <rect fill="#ffffff" x="54.42" y="23.17" width="36.92" height="36.92"/>
  <rect fill="none" stroke="#354246" stroke-miterlimit="10" stroke-width="0.53" x="51.53" y="20.28" width="42.7" height="42.7" rx="2.55" ry="2.55"/>
  <rect fill="#354246" x="0" y="20.11" width="43.04" height="43.04" rx="8.44" ry="8.44"/>
  <g fill="#ffffff" fill-rule="evenodd">
    <path d="M26.74,41.63c.33-.15.59-.35.81-.57,2.23-2.41-1.58-4.55-.36-6.92,1.08-1.89,2.88-1.35,3.22-1.21-.61.33-1.31.85-1.48,1.91-.27,1.89,1.97,3.56,1.02,5.52-.27.67-1.3,1.89-3.2,1.28Z"/>
    <path d="M33.24,41.63c.33-.15.59-.35.8-.57,2.23-2.41-1.59-4.55-.36-6.92,1.07-1.89,2.87-1.35,3.22-1.21-.61.33-1.31.85-1.49,1.91-.27,1.89,1.97,3.56,1.03,5.52-.28.67-1.3,1.89-3.2,1.28Z"/>
    <path d="M29.99,41.63c.33-.15.6-.35.81-.57,2.23-2.41-1.59-4.55-.36-6.92,1.08-1.89,2.87-1.35,3.22-1.21-.61.33-1.31.85-1.49,1.91-.27,1.89,1.97,3.56,1.03,5.52-.28.67-1.3,1.89-3.21,1.28Z"/>
    <path d="M24.13,46.16c.3.21.6.34.91.41,3.2.73,3.14-3.64,5.81-3.78,2.17-.01,2.6,1.82,2.65,2.18-.59-.37-1.39-.71-2.39-.33-1.78.7-2.11,3.49-4.27,3.65-.72.1-2.29-.18-2.71-2.13Z"/>
    <path d="M27.38,51.78c.29.21.6.33.9.41,3.21.73,3.15-3.64,5.81-3.78,2.17,0,2.61,1.82,2.66,2.19-.59-.38-1.39-.72-2.39-.34-1.77.71-2.1,3.48-4.27,3.64-.72.1-2.29-.18-2.71-2.13Z"/>
    <path d="M25.76,48.97c.3.21.6.33.9.41,3.21.73,3.14-3.65,5.81-3.78,2.17-.01,2.61,1.82,2.65,2.19-.59-.37-1.39-.72-2.39-.34-1.77.71-2.1,3.49-4.26,3.65-.72.1-2.29-.18-2.71-2.13Z"/>
    <path d="M18.92,46.14c-.04.36,0,.69.09.99.97,3.13,4.72.9,6.18,3.14,1.1,1.88-.28,3.17-.57,3.4.03-.69-.08-1.56-.91-2.24-1.5-1.18-4.07-.08-5.3-1.87-.45-.58-.98-2.07.5-3.41Z"/>
    <path d="M15.66,51.77c-.03.36.01.68.1.99.97,3.14,4.73.89,6.18,3.14,1.1,1.88-.27,3.16-.56,3.39.02-.69-.08-1.55-.91-2.24-1.5-1.18-4.07-.08-5.29-1.87-.45-.58-.99-2.07.49-3.41Z"/>
    <path d="M17.29,48.96c-.04.36,0,.69.09.98.98,3.14,4.74.9,6.18,3.15,1.1,1.87-.27,3.16-.56,3.39.02-.69-.08-1.56-.91-2.24-1.5-1.18-4.07-.08-5.29-1.87-.45-.58-.99-2.08.49-3.41Z"/>
    <path d="M16.31,41.63c-.33.15-.6.35-.81.58-2.23,2.41,1.59,4.55.37,6.92-1.07,1.89-2.87,1.35-3.22,1.2.61-.32,1.31-.85,1.49-1.9.27-1.89-1.97-3.56-1.03-5.52.27-.67,1.3-1.89,3.2-1.29Z"/>
    <path d="M9.81,41.63c-.33.15-.6.35-.81.58-2.23,2.41,1.59,4.55.37,6.92-1.08,1.89-2.88,1.35-3.23,1.2.61-.32,1.31-.85,1.49-1.9.28-1.89-1.97-3.56-1.03-5.52.28-.67,1.31-1.89,3.2-1.29Z"/>
    <path d="M13.06,41.63c-.33.15-.59.35-.8.58-2.23,2.41,1.59,4.55.36,6.92-1.08,1.89-2.87,1.35-3.22,1.2.61-.32,1.31-.85,1.49-1.9.27-1.89-1.97-3.56-1.03-5.52.28-.67,1.3-1.89,3.2-1.29Z"/>
    <path d="M18.92,37.11c-.29-.21-.6-.34-.9-.41-3.2-.73-3.14,3.65-5.81,3.78-2.18.01-2.6-1.82-2.65-2.19.59.37,1.38.71,2.39.33,1.78-.71,2.11-3.49,4.27-3.65.72-.09,2.29.18,2.71,2.14Z"/>
    <path d="M15.68,31.48c-.3-.21-.6-.33-.9-.41-3.2-.73-3.14,3.65-5.82,3.78-2.17,0-2.6-1.82-2.65-2.19.59.37,1.39.71,2.4.34,1.77-.71,2.1-3.49,4.26-3.65.73-.1,2.29.18,2.72,2.13Z"/>
    <path d="M17.3,34.3c-.3-.21-.6-.34-.9-.41-3.21-.73-3.15,3.64-5.82,3.78-2.18.01-2.6-1.82-2.65-2.18.59.36,1.39.71,2.39.33,1.77-.71,2.1-3.49,4.27-3.65.72-.1,2.29.18,2.71,2.13Z"/>
    <path d="M24.13,37.11c.04-.36,0-.69-.09-.99-.97-3.14-4.73-.9-6.18-3.14-1.1-1.88.27-3.16.57-3.39-.03.7.07,1.56.9,2.24,1.5,1.18,4.07.08,5.29,1.87.45.58.99,2.07-.49,3.41Z"/>
    <path d="M27.38,31.48c.03-.36,0-.69-.1-.98-.97-3.14-4.73-.9-6.18-3.15-1.1-1.87.28-3.16.57-3.39-.02.69.08,1.56.91,2.24,1.5,1.18,4.07.08,5.29,1.87.44.58.98,2.08-.49,3.41Z"/>
    <path d="M25.76,34.3c.03-.36-.01-.69-.1-.98-.97-3.14-4.73-.9-6.18-3.15-1.1-1.88.28-3.16.56-3.39-.02.69.08,1.56.91,2.24,1.5,1.18,4.07.08,5.29,1.87.45.58.99,2.07-.49,3.42Z"/>
  </g>
  <g fill="#354246">
    <path d="M108.88,28.17c-1.15-1.11-2.57-1.67-4.21-1.67-1.64,0-3.05.56-4.19,1.67-1.14,1.11-1.72,2.48-1.72,4.08,0,1.59.58,2.96,1.72,4.07,1.14,1.11,2.55,1.67,4.19,1.67,1.65,0,3.06-.56,4.21-1.67,1.14-1.11,1.73-2.48,1.73-4.07,0-1.6-.58-2.98-1.73-4.09ZM104.7,36.83c-1.29,0-2.4-.45-3.3-1.33-.89-.88-1.35-1.97-1.35-3.25s.45-2.38,1.35-3.26c.9-.88,2-1.33,3.3-1.33,1.29,0,2.39.45,3.27,1.33.88.88,1.33,1.98,1.33,3.26s-.45,2.37-1.33,3.25c-.88.88-1.99,1.33-3.27,1.33Z"/>
    <path d="M126.83,32.23c-.39-.21-.98-.47-1.82-.79-.78-.29-1.3-.6-1.53-.9-.23-.3-.34-.64-.34-1.01,0-.52.2-.97.59-1.32.4-.36.9-.54,1.5-.54.63,0,1.41.27,2.32.8l.28.17h.02s0-1.37,0-1.37l-.1-.07c-.85-.47-1.73-.71-2.6-.71s-1.69.3-2.33.89c-.65.6-.98,1.33-.98,2.18,0,.61.14,1.12.41,1.52.26.39.59.69.98.9.37.2.98.47,1.82.79.8.31,1.33.63,1.58.97.25.33.37.71.37,1.13,0,.55-.2,1.02-.6,1.39-.4.38-.91.57-1.49.57-.73,0-1.6-.38-2.61-1.12l-.29-.22-.02-.02v1.4s.02.09.02.09h0s.07.05.07.05c.98.65,1.95.98,2.88.98.93,0,1.72-.31,2.37-.91.65-.61.98-1.37.98-2.25,0-.66-.14-1.21-.43-1.64-.28-.42-.63-.74-1.03-.96Z"/>
    <rect x="129.64" y="26.64" width="1.23" height="11.22"/>
    <path d="M138.07,33.2c-.28-.42-.62-.74-1.03-.96-.38-.21-.98-.47-1.83-.79-.78-.29-1.3-.6-1.53-.9-.23-.3-.35-.64-.35-1.01,0-.52.2-.97.59-1.32.4-.36.9-.54,1.5-.54.64,0,1.42.27,2.32.8l.3.18v-1.38s-.1-.07-.1-.07c-.85-.47-1.73-.71-2.6-.71-.91,0-1.69.3-2.34.89-.65.6-.97,1.33-.97,2.18,0,.61.14,1.12.41,1.52.26.39.59.69.98.9.37.2.98.47,1.82.79.8.31,1.33.64,1.58.97.25.33.37.71.37,1.13,0,.55-.2,1.01-.6,1.39-.4.38-.9.57-1.49.57-.72,0-1.6-.38-2.61-1.12l-.29-.22-.02-.02v1.4s.02.09.02.09h0s.07.05.07.05c.98.65,1.95.98,2.88.98.93,0,1.72-.31,2.37-.91.65-.61.98-1.37.98-2.25,0-.66-.14-1.21-.43-1.64Z"/>
    <polygon points="115.96 25.81 115.95 25.78 110.55 37.56 110.41 37.83 110.4 37.85 111.73 37.85 115.94 28.63 120.13 37.76 120.17 37.84 120.17 37.85 121.49 37.85 116.36 26.69 115.96 25.81"/>
    <path d="M141.93,27.06h.48l2.12,4.75h-.69l-.63-1.4h-2.02l-.59,1.4h-.69l2.03-4.75ZM142.92,29.81l-.76-1.71-.71,1.71h1.47Z"/>
    <path d="M145,31.82v-4.73h1.5c.45,0,.81.12,1.08.36.27.24.4.57.4.98,0,.27-.07.52-.21.73s-.33.37-.56.46c-.24.1-.58.14-1.03.14h-.5v2.05h-.68ZM146.38,27.69h-.7v1.48h.74c.28,0,.49-.06.64-.19s.22-.32.22-.56c0-.48-.3-.73-.9-.73Z"/>
    <path d="M148.53,31.82v-4.73h1.5c.45,0,.81.12,1.08.36.27.24.4.57.4.98,0,.27-.07.52-.21.73s-.33.37-.56.46c-.24.1-.58.14-1.03.14h-.5v2.05h-.68ZM149.91,27.69h-.7v1.48h.74c.28,0,.49-.06.64-.19s.22-.32.22-.56c0-.48-.3-.73-.9-.73Z"/>
  </g>
  <g>
    <path fill="#efbe17" d="M121.5,52.52l-2.46,1.42-2.09-2.06,2.06-2.07,2.49,1.44c.49.28.49.98,0,1.27Z"/>
    <path fill="#d53045" d="M119.04,53.94l-7.4,4.27c-.31.18-.67.1-.89-.12l6.2-6.21,2.09,2.06Z"/>
    <path fill="#0099bc" d="M116.95,51.88l-6.2,6.21c-.13-.13-.21-.31-.21-.51v-11.39c0-.19.07-.35.17-.47l6.24,6.16Z"/>
    <path fill="#00924e" d="M119.02,49.82l-2.06,2.07-6.24-6.16c.22-.25.6-.35.93-.16l7.37,4.26Z"/>
    <path fill="#3c3539" d="M138,51.72c-.02-1.62,1.32-2.4,1.39-2.44-.76-1.11-1.93-1.26-2.35-1.27-.99-.1-1.95.59-2.45.59s-1.29-.58-2.12-.56c-1.07.02-2.08.64-2.63,1.6-1.14,1.97-.29,4.86.8,6.45.54.78,1.18,1.65,2.02,1.62.82-.03,1.12-.52,2.11-.52s1.26.52,2.11.5c.88-.01,1.43-.78,1.95-1.57.63-.89.88-1.77.89-1.82-.02,0-1.7-.65-1.72-2.59"/>
    <path fill="#3c3539" d="M136.4,46.96c.44-.55.74-1.29.66-2.05-.63.03-1.43.44-1.89.98-.41.47-.77,1.25-.67,1.98.71.05,1.44-.36,1.9-.9"/>
  </g>
  <path fill="url(#pdf-oasis-cta-grad)" d="M149.32,0H34.1c-3.9,0-7.25,3.05-7.31,6.95-.06,3.95,3.12,7.17,7.06,7.17h103.82s.01,0,.01,0l-.41,4.21s5.59-4.21,5.59-4.21c0,0,0,0,.01,0h6.19c3.9,0,7.25-3.05,7.31-6.95C156.44,3.22,153.26,0,149.32,0Z"/>
</svg>`;

const INSTALACIONES_BADGE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHgAAAB1CAYAAACF+iUMAAAACXBIWXMAAA9gAAAPYAF6eEWNAAAJIklEQVR4nO2dv28cRRiG373bc2xDEgWQQJGCQigpEUiR6KgCBRUFiqBAQqSlRKJE4l+Ahg5F6UJBOkpAKShSgCIRkRhbgcSOYuyLc/bd+SiSOebmZnfnx/fNfHvJI1nY57vZQU/ed3fnds8FhDOZTCa552CjKIoi9xxcEDtJqWJNpIsWObm2yFVIlixuYm2TqyNRtJgJtVmsjjTJIiazKHJ1pIjOOokQsecuXJ57bLg/JJmPYm9vMPfYz5c+9B5HguRsE/CVaxPbxO7e/szPa1vbOHV01XscHV/RuSVn2biP3Pc/u4L+wwOv8U2xirWt7en3T4ropBv1Ta2P3CqpOrpgRYzoNkhOtkEuuS5iFTbBOqGyJYtm31CIWAC1cn2k6jQJVoSIliqZdSPUckPFKlwF6/jIliiZbQO+B1IKm9xYsYoQwQpX0eu7e1i/8qnX2JyiyQcOTS0wK5dKqk6MYJ0m2ZIkkw5KIZdDrIJKsKJO9Pru3qP/ZhZNMliMWAD4+94uxTQaoRasY5MtQXIndoC2yOVmfXdvKlShpJ965xuvsSjX5qP+pYQeSCmub2zi+MpyzBS84EywSW/zGl46cxb//PU7AGB44jSA9GkOenFsaq9vbFqfxy2bW3Bv89r8g+XxmR+HJ04nlez9whi5qo7/fTj/bo0NauEcgq1SNbqjBxgvn5x73Fd0qGSvF8Wc2+pHx66CdShkUwhuEmrSHT0AAKtkAPjzl6+cxwqRzCLYtiIVK1gnVHaoYF+pOkowkEey85N95JqrUea5baxgHR/ZPoJjpOrogoFqyYCbaBbBLnKr3v2xLVxQCjapE94kmEqqjo9ggF4yieCqqy2qVqU4BeuYsk3BHEJNTMFAvOSkgn3lAukE6xxfWcba1nYSqTo2wUA6yY0rWSGrKpzryaHcWLuBpTs/5Z7GlO7gdu3vz5z9nGQ7ZcyLQy6ES83m3Y2Zn4vDPgBg0nk2x3Rm6A5uNyY5lui1aBNJ6TXl6ijRuWlKciy1gn3ruS1yFcVhX4ToKsl1Ne3qJriizXqWItdFrElx2BdR2RyQVHSb5Spyp5mrqisFu1aABLmbdzei5OpIkxxb00EJVvUsRS410iTHQH4UnRIOuYqclU0p2SrYJfo500tZyU1IkBxT094JPnfhcna5qcmVZooke58m5ZKbQ6xJG0+nWrEPliBXkTrJKsWhNT2X4Lonv/XRJb/ZRSJJrE7q9eyYNWuvBB8MRzgYjoI25ItUuTqp0jzqdDE5uBP02qCKVqK5ZLdBroLrAGzU6U6/FK+8/nHl86uat3R5EgC8+cF31sd1yUu9qHcfWyXWhOIATJdJRZwRgxjZbZarCJXMIVbBdhTtWuMpFy1S4FrZtgp2wbemy7pfKmKPnpVkM9WLJNbElmbOpFbhnODY/Svwf6pXynKh5SqKw35wUqnIttAxXn0OvdF99Eb3c02BjclogMlogGI8Zhnfp6ZL24M6KRY3TMnD8gT7NqmZjNJfCuwC6VG0Kze3d2p/rwuXLNtFane8j3H3SILZ2Ele0brcwbFXG5+valxClavqVV91dIre9PvumP4NGteaLnPXsw85kk1VvbmSnLSim6rZB07ZUvenISSr6Cq5LjXdBEWNu1avC3o963BUdRWqmSsFU9YzZXKb8JFNKdUVSsl1+2FFlqPoVNhqXEL9ptwfs1e0S3oparqJZ/p/oCUXsJBS+X88JHivN2U117E02Jp+X5Rxn/TeRNX+1yTV/rhS8NWL55NMIAfckl1JIbm2s2JS7JterprW07to3Pz128rfqU8A8Nopub6jJLGaTThS7FrPOtwprhV89eJ57xS3Qa7iSajqTu6/66OT4mjapK2S6+pZx6miXVPcpvRSE1LPXOihJTsxbLPctqbYhQ5Q/5lL6nSJ4rzYhZiajklumyS71jNAlGAp6Y0lVLLUegY8BdtSLEXuIp3vUlb1VLBLTZtwyfWtaUq50qvap56BgIoWc071GI7k+kjmrGffJNtC6i341s6jj+WXUs1cSElyLDOCXWt6bYf/T+G41PQi7Xdd8K1nIOIoutMpUIzyfdxQCrlNKZZ89KzwFnz62NHZgUf96VcqUiY3Z1VTXPUxJ9jnaLpYssumIsfatI0ckqku6Yle6DAlA7yplrLfTV3PLu/92mC/6E6XPCnj7oDPKbcoVzEZ7TU/kQDKC/KsCfZd9LCl2DpuQLJVTUtIboqqpr7aMttls5TJTklRrqIYD5NuM7SegcB9sHkkDbin2EZTsiWkNwUc10pXCg5Zm46RPB0jw2mXD+PBfYyGMudmQ/SV4JJFU0uuSm9MPQMMgilSrLPUX8f+0jHSMUMZD2bvd6KSzHkbS63gun8hd364UP06YskSMOW2BdEVvdRfn36fM8V1cmNTXJfe2HoGGAXHpliXq8gh2SW5oZJT3GHYKDi0pmOwyVVI2R+bUB90hbw1aIO1orn2xakkc+53Y9Lrc7NCtOCmFPtKrktvSkLkUqWYKr0A8Z94f/Hdr+2vPXC7AsRX7pEDnsuGYpNb9uqXXqvSOxncw63fvm8cn/wPRAPufwnt5NtfYrz8wvzrHSSHpJdDMqfgkAUNHd97ybyezCk5ppopJVPtd6skm4JdU6tgFQz4/clZU3SV4Nj9LpVg6oMqU3JquQCzYKBZMtVBVaxkriNmJVmX6ysWCJMLhFz4/hjX59/+8Qt0B1voPn7Lr+2nTjFMBveSygUib1QITbNKMccpUUiSudeZi+Xnk4udjhE7QIhkACh31nBYrsRufg5fwaneRMghFyC81ShEdLmzNvMYlXBXyYsuFyC+l4xCsk6McBfJ3IJzip2OST0g4H8qBaBWtMJXeJ3kJ0EuwHg3KHWabTQJrxIsSS73pxyxDp5Cso5NuCmZU66U1M5sg3sDgH9lx0jWUcJ1yVyCJcoFEt6w75vml9/4hHT7vcMhi1ypYqfbS7mx1JXd2bsb/FoXpMsFMn3kBleauYXqSDqQqt12rg1TSE4pVNGG1M5sP+fGAX/RAHD6tfc4plKJr1RFbrmAAMFAmGTJSBCrEDORRZEsSS4gSLCizaKlyQUECgbaJ1miWIXYiQHtEC1ZLiBcsEKaaOlSn/KUpywK/wH8TrgYRlBGPQAAAABJRU5ErkJggg==';

// Draw crisp category icon + number inside Page 1 grid coordinates
async function drawMapCategoryIconMm(
  doc: jsPDF,
  category: IconCategory,
  numberText: string,
  centerXMm: number,
  centerYMm: number,
  sizeGridPx: number
): Promise<void> {
  const ratioMap: Record<IconCategory, { wScale: number; hOverW: number }> = {
    restaurant: { wScale: 1.0, hOverW: 88.38 / 88.38 },
    snack: { wScale: 1.4, hOverW: 93.83 / 99.67 },
    bar: { wScale: 1.0, hOverW: 86.85 / 83.53 },
    beach_club: { wScale: 1.0, hOverW: 86.34 / 83.02 },
    cafe: { wScale: 1.0, hOverW: 85.66 / 80.47 },
  };
  const { wScale, hOverW } = ratioMap[category];
  const wMm = gw(sizeGridPx * wScale);
  const hMm = wMm * hOverW;

  await drawSvg(
    doc,
    buildCategoryShapeSvg(category),
    centerXMm - wMm / 2,
    centerYMm - hMm / 2,
    wMm,
    hMm
  );

  const targetGridFontPx =
    numberText.length >= 3 ? sizeGridPx * 0.34 : sizeGridPx * 0.425;
  doc.setFont('Jakarta800', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(pt(targetGridFontPx));
  doc.text(numberText, centerXMm, centerYMm, {
    align: 'center',
    baseline: 'middle',
  });
}

async function drawAccessSymbolMm(
  doc: jsPDF,
  value: AccessLevel,
  centerXMm: number,
  centerYMm: number
): Promise<void> {
  if (value === '-') return;
  const s = 13.5;

  if (value === '✓') {
    const w = gw(s * 0.92);
    const h = w * (10.37 / 10.9);
    await drawSvg(doc, SVG_CHECKMARK, centerXMm - w / 2, centerYMm - h / 2, w, h);
    return;
  }

  if (value === '$') {
    const w = gw(s);
    const h = w * (12.33 / 12.71);
    await drawSvg(doc, SVG_DOLLAR, centerXMm - w / 2, centerYMm - h / 2, w, h);
    return;
  }

  if (value === '$✓') {
    const w = gw(18.5);
    const h = gw(16.2);
    await drawSvg(doc, SVG_DOLLAR_CHECK, centerXMm - w / 2, centerYMm - h / 2, w, h);
    return;
  }

  // '✓*'
  const checkW = gw(11);
  const checkH = checkW * (10.37 / 10.9);
  await drawSvg(
    doc,
    SVG_CHECKMARK,
    centerXMm - gw(4.8),
    centerYMm - checkH / 2 + gw(0.6),
    checkW,
    checkH
  );
  doc.setFont('Jakarta800', 'normal');
  doc.setTextColor('#E07A22');
  doc.setFontSize(pt(9.2));
  doc.text('*', centerXMm + gw(5.2), centerYMm - gw(2.5), {
    align: 'center',
    baseline: 'middle',
  });
}

async function drawHotelCategoryHeaderBoxMm(
  doc: jsPDF,
  rightEdgeGridX: number,
  bottomGridY: number
): Promise<void> {
  const totalW = 75;
  const totalH = 24.5;
  const x0 = rightEdgeGridX - totalW;
  const y0 = bottomGridY - totalH;

  const badgeSize = 22;
  const badgeY = y0 + (totalH - badgeSize) / 2;
  const centers = [x0 + 12.5, x0 + 37.5, x0 + 62.5];

  await drawSvg(
    doc,
    SVG_GOC_BADGE,
    gx(centers[0] - badgeSize / 2),
    gy(badgeY),
    gw(badgeSize),
    gw(badgeSize)
  );
  await drawSvg(
    doc,
    SVG_PYRAMID_BADGE,
    gx(centers[1] - badgeSize / 2),
    gy(badgeY),
    gw(badgeSize),
    gw(badgeSize)
  );
  await drawSvg(
    doc,
    SVG_SK_BADGE,
    gx(centers[2] - badgeSize / 2),
    gy(badgeY),
    gw(badgeSize),
    gw(badgeSize)
  );
}

// Slanted header ribbon matching CSS clip-path: polygon(0 0, 100% 0, slantPct% 100%, 0% 100%)
function drawSlantedRibbonRight(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  slantX: number,
  fillHex: string
): void {
  doc.setFillColor(fillHex);
  doc.lines(
    [
      [gw(w), 0],
      [-gw(slantX), gw(h)],
      [-gw(w - slantX), 0],
    ],
    gx(x),
    gy(y),
    [1, 1],
    'F',
    true
  );
}

// Red validity slanted ribbon matching clip-path: polygon(5% 0, 100% 0, 100% 100%, 0% 100%)
function drawSlantedRibbonLeft(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  slantX: number,
  fillHex: string
): void {
  doc.setFillColor(fillHex);
  doc.lines(
    [
      [gw(w - slantX), 0],
      [0, gw(h)],
      [-gw(w), 0],
    ],
    gx(x + slantX),
    gy(y),
    [1, 1],
    'F',
    true
  );
}

function drawRoundedTopRightBox(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fillHex: string
): void {
  const k = 0.5522847498 * r;
  doc.setFillColor(fillHex);
  doc.lines(
    [
      [gw(w - r), 0],
      [gw(k), 0, gw(r), gw(r - k), gw(r), gw(r)],
      [0, gw(h - r)],
      [-gw(w), 0],
    ],
    gx(x),
    gy(y),
    [1, 1],
    'F',
    true
  );
}

async function drawHeaderMapPin(doc: jsPDF, xGrid: number, yCenterGrid: number): Promise<void> {
  doc.setFont('Montserrat800', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(pt(4.6));
  doc.text('MAP', gx(xGrid + 4.75), gy(yCenterGrid - 5.2), {
    align: 'center',
    baseline: 'middle',
  });
  await drawSvg(
    doc,
    SVG_MAP_PIN,
    gx(xGrid),
    gy(yCenterGrid - 2.6),
    gw(9.5),
    gw(12.2)
  );
}

// Load image URL -> rotated & print-optimized image dataURL (JPEG for full-page Page 2 artwork keeps PDF lightweight at ~300 DPI)
async function loadImageRotated(
  srcUrl: string,
  rotationDeg: 0 | 90 | -90,
  options?: {
    format?: 'PNG' | 'JPEG';
    quality?: number;
    maxLongEdgePx?: number;
  }
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG'; width: number; height: number }> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${srcUrl}`));
    img.src = srcUrl;
  });

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const rotW = rotationDeg === 0 ? natW : natH;
  const rotH = rotationDeg === 0 ? natH : natW;

  const maxEdge = options?.maxLongEdgePx ?? 0;
  const longEdge = Math.max(rotW, rotH);
  const scale = maxEdge > 0 && longEdge > maxEdge ? maxEdge / longEdge : 1;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rotW * scale));
  canvas.height = Math.max(1, Math.round(rotH * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el lienzo de imagen para PDF.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const drawW = natW * scale;
  const drawH = natH * scale;
  if (rotationDeg === 90) {
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  } else if (rotationDeg === -90) {
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    ctx.drawImage(img, 0, 0, drawW, drawH);
  }

  const format = options?.format ?? 'PNG';
  const dataUrl =
    format === 'JPEG'
      ? canvas.toDataURL('image/jpeg', options?.quality ?? 0.9)
      : canvas.toDataURL('image/png');

  return {
    dataUrl,
    format,
    width: canvas.width,
    height: canvas.height,
  };
}

// Draw Page 2 Map Symbology rotated -90deg (reads bottom-to-top) with pure vectors + Montserrat700
async function drawPage2SymbologyMm(
  doc: jsPDF,
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number
): Promise<void> {
  // Original coordinate space of MapSymbologyBlock: 563.6 wide x 90.39 tall.
  // Rotated -90deg inside widthMm x heightMm:
  // Original X (0..563.6) maps UPWARD from yBottom = yMm + heightMm to yMm!
  // Original Y (0..90.39) maps RIGHTWARD from xMm to xMm + widthMm!
  const scale = Math.min(heightMm / 563.6, widthMm / 90.39);
  const drawW = 90.39 * scale;
  const drawH = 563.6 * scale;
  const ox = xMm + (widthMm - drawW) / 2;
  const yBottom = yMm + (heightMm + drawH) / 2;

  const sx = (origX: number, origY: number) => ox + origY * scale;
  const sy = (origX: number, origY: number) => yBottom - origX * scale;

  // 3 alternating light-blue stripes (#3771b7 @ 5% opacity on white -> #F5F8FC)
  const stripeBands: [number, number][] = [
    [0.65, 14.85],
    [30.35, 14.85],
    [60.06, 14.85],
  ];
  doc.setFillColor('#F4F7FB');
  for (const [bandY, bandH] of stripeBands) {
    // origX: 18.11..563.6, origY: bandY..(bandY+bandH)
    doc.rect(
      ox + bandY * scale,
      yBottom - 563.6 * scale,
      bandH * scale,
      (563.6 - 18.11) * scale,
      'F'
    );
  }

  // Row divider ticks at origX = 199.89 and 381.74
  const tickXs = [199.89, 381.74];
  const tickYs: [number, number][] = [
    [4.05, 12.55],
    [18.55, 27.05],
    [33.63, 42.14],
    [48.48, 56.99],
    [63.23, 71.74],
    [77.68, 86.18],
  ];
  doc.setDrawColor('#9E9A9C');
  doc.setLineWidth(0.21 * scale);
  for (const tx of tickXs) {
    for (const [y1, y2] of tickYs) {
      doc.line(sx(tx, y1), sy(tx, y1), sx(tx, y2), sy(tx, y2));
    }
  }

  // Outer left/right borders along origY = 0.65 and origY = 89.74
  doc.setDrawColor('#342e6e');
  doc.setLineWidth(1.3 * scale);
  doc.line(ox + 0.65 * scale, yBottom - 563.6 * scale, ox + 0.65 * scale, yBottom);
  doc.line(ox + 89.74 * scale, yBottom - 563.6 * scale, ox + 89.74 * scale, yBottom);

  // Dark bottom spine bar ("SIMBOLOGÍA · MAP KEY")
  doc.setFillColor('#342e6e');
  doc.rect(
    ox + 0.26 * scale,
    yBottom - 18.03 * scale,
    89.48 * scale,
    17.77 * scale,
    'F'
  );
  doc.setFont('Montserrat700', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(5.4 * scale * 2.83464567);
  doc.text('SIMBOLOGÍA', ox + 45.0 * scale, yBottom - 11.4 * scale, {
    align: 'center',
    baseline: 'middle',
  });
  doc.text('· MAP KEY', ox + 45.0 * scale, yBottom - 5.2 * scale, {
    align: 'center',
    baseline: 'middle',
  });

  // Helper to draw rotated SVG icon inside MapSymbologyBlock coordinate frame
  const drawRotSvgIcon = async (
    rawInnerMarkup: string,
    vbW: number,
    vbH: number,
    origX: number,
    origY: number,
    targetOrigW: number,
    targetOrigH: number
  ) => {
    const rotatedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbH} ${vbW}">
      <g transform="translate(0, ${vbW}) rotate(-90)">
        ${rawInnerMarkup}
      </g>
    </svg>`;
    const boxX = ox + origY * scale;
    const boxY = yBottom - (origX + targetOrigW) * scale;
    await drawSvg(
      doc,
      rotatedSvg,
      boxX,
      boxY,
      targetOrigH * scale,
      targetOrigW * scale
    );
  };

  // Category shapes (Col 1: origX ~ 26..37)
  const catRows: {
    kind: IconCategory | 'entertainment';
    label: string;
    vbW: number;
    vbH: number;
    iconX: number;
    iconY: number;
    iconW: number;
    iconH: number;
    textY: number;
  }[] = [
    {
      kind: 'restaurant',
      label: 'RESTAURANTES · RESTAURANTS',
      vbW: 88.38,
      vbH: 88.38,
      iconX: 27.11,
      iconY: 3.55,
      iconW: 9.72,
      iconH: 9.72,
      textY: 10.52,
    },
    {
      kind: 'snack',
      label: 'SNACKS',
      vbW: 99.67,
      vbH: 93.83,
      iconX: 25.82,
      iconY: 16.74,
      iconW: 11.96,
      iconH: 11.26,
      textY: 24.42,
    },
    {
      kind: 'cafe',
      label: 'CAFETERÍA & GELATERÍA',
      vbW: 80.47,
      vbH: 85.66,
      iconX: 27.14,
      iconY: 32.67,
      iconW: 9.66,
      iconH: 10.28,
      textY: 39.63,
    },
    {
      kind: 'bar',
      label: 'BARES · BARS',
      vbW: 83.53,
      vbH: 86.85,
      iconX: 27.3,
      iconY: 47.85,
      iconW: 9.19,
      iconH: 9.55,
      textY: 54.56,
    },
    {
      kind: 'entertainment',
      label: 'ENTRETENIMIENTO · ENTERTAINMENT',
      vbW: 80.47,
      vbH: 85.66,
      iconX: 27.3,
      iconY: 62.11,
      iconW: 9.66,
      iconH: 10.28,
      textY: 69.27,
    },
    {
      kind: 'beach_club',
      label: 'BEACH CLUBS',
      vbW: 83.02,
      vbH: 86.34,
      iconX: 27.18,
      iconY: 77.04,
      iconW: 9.96,
      iconH: 10.36,
      textY: 83.86,
    },
  ];

  for (const row of catRows) {
    const fullSvg = buildCategoryShapeSvg(row.kind);
    const inner = fullSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    await drawRotSvgIcon(inner, row.vbW, row.vbH, row.iconX, row.iconY, row.iconW, row.iconH);
    doc.setFont('Montserrat700', 'normal');
    doc.setTextColor('#342e6e');
    doc.setFontSize(5.7 * scale * 2.83464567);
    doc.text(row.label, sx(47.6, row.textY), sy(47.6, row.textY), {
      angle: 90,
      baseline: 'alphabetic',
    });
  }

  // Helper for rotated base64 blue 3D square badge + crisp white vector glyph overlay
  const badgeOverlayCache: { rotatedPng?: string } = {};
  const ensureRotatedBlueBadge = async (): Promise<string> => {
    if (!badgeOverlayCache.rotatedPng) {
      const res = await loadImageRotated(INSTALACIONES_BADGE_PNG, -90, { format: 'PNG' });
      badgeOverlayCache.rotatedPng = res.dataUrl;
    }
    return badgeOverlayCache.rotatedPng;
  };
  const rotBlueBadgeUrl = await ensureRotatedBlueBadge();

  const placeBlueBadge = (origX: number, origY: number) => {
    const wOrig = 85.68 * 0.14;
    const hOrig = 83.52 * 0.14;
    doc.addImage(
      rotBlueBadgeUrl,
      'PNG',
      ox + origY * scale,
      yBottom - (origX + wOrig) * scale,
      hOrig * scale,
      wOrig * scale,
      undefined,
      'FAST'
    );
  };

  // Col 2 (origX base ~209.45 / label ~225.62) & Col 3 (origX base ~391.43 / label ~408.97)
  // Using absolute-positioned glyphs in original 563.6x90.39 SVG viewBox rotated -90deg as single crisp overlay:
  const blueGlyphsOverlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90.39 563.6">
    <g transform="translate(0, 563.6) rotate(-90)" fill="#ffffff">
      <!-- Lobby -->
      <polygon points="218.82 8.9 218.48 8.9 212.42 8.9 212.08 8.9 212.08 9.58 212.42 9.58 212.42 11.26 218.48 11.26 218.48 9.58 218.82 9.58 218.82 8.9"/>
      <circle cx="215.45" cy="5.36" r=".84"/>
      <path d="M216.47,6.54h-.19c-.21.21-.5.34-.82.34s-.61-.13-.82-.34h-.19c-.37,0-.67.3-.67.67v1.02h3.37v-1.02c0-.37-.3-.67-.67-.67ZM214.78,7.55h-.67v-.34h.67v.34Z"/>
      <!-- O Plus / Concierge -->
      <path d="M215.3,19.5c-1.88,0-3.41,1.52-3.41,3.41,0,1.52,1,2.81,2.38,3.25l.32-.97c-.97-.3-1.67-1.21-1.67-2.28,0-1.32,1.07-2.38,2.38-2.38s2.38,1.07,2.38,2.38h1.02c0-1.88-1.52-3.41-3.41-3.41Z"/>
      <path d="M216.81,22.41l.39,1.2h0s1.26,0,1.26,0c.23,0,.33.3.14.44l-1.02.74h0s.39,1.2.39,1.2c.07.22-.18.41-.37.27l-1.02-.74h0l-1.02.74c-.19.14-.45-.05-.37-.27l.39-1.2h0s-1.02-.74-1.02-.74c-.19-.14-.09-.44.14-.44h1.26s.39-1.2.39-1.2c.07-.22.39-.22.46,0Z"/>
      <!-- Checkroom -->
      <path d="M217.08,35.65h-.66v-.99c0-.18-.15-.33-.33-.33h-1.32c-.18,0-.33.15-.33.33v.99h-.66c-.36,0-.66.3-.66.66v3.62c0,.36.3.66.66.66,0,.18.15.33.33.33s.33-.15.33-.33h1.97c0,.18.15.33.33.33s.33-.15.33-.33c.36,0,.66-.3.66-.66v-3.62c0-.36-.3-.66-.66-.66ZM214.37,39.59h0c-.13,0-.25-.11-.25-.25v-2.47c0-.13.11-.25.25-.25h0c.13,0,.25.11.25.25v2.47c0,.13-.11.25-.25.25ZM215.43,39.59h0c-.13,0-.25-.11-.25-.25v-2.47c0-.13.11-.25.25-.25h0c.13,0,.25.11.25.25v2.47c0,.13-.11.25-.25.25ZM215.93,35.65h-.99v-.82h.99v.82ZM216.5,39.59h0c-.13,0-.25-.11-.25-.25v-2.47c0-.13.11-.25.25-.25h0c.13,0,.25.11.25.25v2.47c0,.13-.11.25-.25.25Z"/>
      <!-- Towels -->
      <path d="M219.02,54.03c0,.35-.14.66-.35.87l-.9.25-2.15.61c-.46.13-.94.1-1.38-.09l-2.07-.89v-.17c0-.09.08-.16.16-.13l.18.08,1.72.73h0c.17.07.34-.07.34-.27v-.34c0-.25-.14-.47-.34-.56h0s-1.55-.65-1.55-.65c-.08-.03-.17.03-.17.13h0c0,.11.06.21.15.25l1.42.6c.09.04.15.13.15.24h0c0,.1-.09.17-.18.14l-1.54-.65h0c-.21-.09-.34-.31-.34-.55v-.34c0-.2.18-.34.34-.27l1.73.74c.44.19.92.22,1.37.09l1.52-.43,1.38-.39c.31.2.52.58.52,1.01Z"/>
      <path d="M218.5,50.6l-1.71-.76c-.47-.21-.99-.25-1.48-.11l-2.95.84h0c-.11.03-.2.14-.2.28v.34c0,.25.14.47.34.55l1.54.65c.09.04.18-.04.18-.14s-.06-.2-.15-.24l-1.42-.6c-.09-.04-.15-.14-.15-.25,0-.1.09-.17.17-.13l1.55.65c.21.09.34.31.34.56v.34c0,.2-.18.34-.34.27l-1.72-.73-.18-.08c-.08-.03-.16.03-.16.13v.17l2.07.89c.44.19.92.22,1.38.09l2.15-.61.9-.25c.22-.21.35-.52.35-.87,0-.43-.21-.81-.52-1.01Z"/>
      <!-- Restrooms WC -->
      <polygon points="215.86 65.65 215.12 68.11 214.38 65.65 213.64 65.65 212.9 68.12 212.16 65.65 211.42 65.65 212.53 69.35 213.27 69.35 214.01 66.88 214.75 69.35 215.49 69.35 216.6 65.65 215.86 65.65"/>
      <path d="M218.08,68.61c-.62,0-1.12-.5-1.12-1.12s.5-1.12,1.12-1.12c.25,0,.49.08.67.22l.44-.58c-.31-.23-.69-.37-1.11-.37-1.02,0-1.85.83-1.85,1.85s.83,1.85,1.85,1.85c.41,0,.8-.14,1.11-.37l-.44-.58c-.19.14-.42.22-.67.22Z"/>
      <!-- ATM -->
      <polygon points="216.14 81.46 215.47 81.46 215.47 83.14 214.7 83.14 214.7 81.46 214.04 81.46 214.04 80.87 216.14 80.87 216.14 81.46"/>
      <polygon points="218.36 83.14 218.36 82.1 217.86 82.94 217.53 82.94 217.03 82.14 217.03 83.14 216.33 83.14 216.33 80.87 216.96 80.87 217.71 82.08 218.43 80.87 219.06 80.87 219.06 83.14 218.36 83.14"/>
      <path d="M213.21,80.87h-.75l-.99,2.27h.78l.15-.4h.86l.15.4h.79l-.99-2.27ZM212.6,82.19l.22-.57.22.57h-.44Z"/>
      <!-- SPA -->
      <path d="M398.52,9.88h-4.23c-.21,0-.38.17-.38.38s.17.38.38.38h.38v1.15h.77v-1.15h1.92v1.15h.77v-1.15h.38c.21,0,.38-.17.38-.38s-.17-.38-.38-.38Z"/>
      <path d="M401.31,9.29s-.76.06-.77.06c-.01-.02-.85-.84-.87-.87-.1-.1-.23-.18-.38-.18,0,0,0,0-.01,0h0s-5,.21-5,.21c-.21,0-.38.18-.38.39s.17.38.38.38h4.85c.24.16,1.04.67,1.06.69.07.04.14.08.22.08.04,0,.07-.01.11-.02.02,0,.82-.19.84-.19.14-.03.25-.13.25-.28,0-.16-.13-.28-.28-.28Z"/>
      <path d="M400.63,8.52c.32,0,.58-.26.58-.58s-.26-.58-.58-.58-.58.26-.58.58.26.58.58.58Z"/>
      <circle cx="397.55" cy="4.69" r=".58"/>
      <path d="M397.36,6.61c.35.44.8.98.81,1,.06.08.14.15.25.15.16,0,.28-.13.28-.28,0-.09-.03-.15-.08-.22-.02-.03-1.22-1.5-1.24-1.53,0-.01-.02-.02-.03-.03,0,0,0,0-.01-.01,0,0-.02-.02-.03-.02-.12-.1-.26-.16-.43-.16-.32,0-.59.24-.65.54h0s-.3,1.85-.3,1.85l1.44-.06v-1.22Z"/>
      <!-- Gift shop -->
      <path d="M400.47,21.69l-.32-1.04c-.07-.28-.31-.47-.59-.47h-4.28c-.28,0-.52.19-.59.47l-.32,1.04c-.14.61.26.96.28.98v2.45c0,.34.28.62.62.62h1.86c.16,0,.29-.13.29-.29v-1.88c0-.16.13-.29.29-.29h.95c.16,0,.29.13.29.29v1.88c0,.16.13.29.29.29h.32c.34,0,.62-.28.62-.62v-2.45c.35-.34.34-.74.28-.98ZM395.7,21.99c-.03.2-.18.35-.37.35-.29,0-.42-.3-.37-.51l.31-1.04h.61l-.18,1.19ZM397.11,21.94c0,.22-.17.4-.4.4s-.4-.22-.38-.46l.17-1.09h.6v1.14ZM398.1,22.34c-.21,0-.38-.18-.38-.4v-1.14h.6l.17,1.09c.03.22-.12.46-.39.46ZM399.5,22.34c-.19,0-.35-.15-.37-.35l-.18-1.19h.59s.32,1.04.32,1.04c.05.21-.08.51-.37.51Z"/>
      <!-- Gym -->
      <rect x="396.06" y="37.16" width="2.71" height="1.03" transform="translate(89.76 292.05) rotate(-45)"/>
      <polygon points="397.42 40.55 396.7 41.27 395.98 40.55 395.5 41.03 394.07 39.59 394.54 39.11 393.83 38.4 394.54 37.68 397.42 40.55"/>
      <polygon points="401.01 36.96 400.29 37.68 397.42 34.8 398.14 34.09 398.85 34.8 399.33 34.33 400.77 35.76 400.29 36.24 401.01 36.96"/>
      <!-- MICE rooms -->
      <circle cx="397.42" cy="49.85" r=".7"/>
      <path d="M398.32,50.89h-.27c-.18.11-.4.18-.63.18s-.45-.06-.63-.18h-.27c-.2,0-.35.16-.35.35v1.73c0,.2.16.35.35.35h.21v2.47c0,.17.14.32.32.32h.76c.17,0,.32-.14.32-.32v-2.47h.21c.2,0,.35-.16.35-.35v-1.73c0-.2-.16-.35-.35-.35Z"/>
      <circle cx="399.42" cy="50.2" r=".7"/>
      <path d="M400.51,51.55v1.5c0,.17-.14.31-.31.31h-.18v2.14c0,.15-.12.28-.27.28h-.66c-.15,0-.27-.12-.27-.28v-1.8c.23-.16.38-.42.38-.72v-1.61c.07.01.15.02.23.02.2,0,.39-.06.55-.15h.24c.17,0,.31.14.31.31Z"/>
      <circle cx="395.42" cy="50.2" r=".7"/>
      <path d="M396.02,53.69v1.79c0,.15-.12.28-.27.28h-.66c-.15,0-.27-.12-.27-.28v-2.14h-.18c-.17,0-.31-.14-.31-.31v-1.5c0-.17.14-.31.31-.31h.24c.16.1.35.15.55.15.08,0,.15,0,.22-.02v1.61c0,.3.15.56.38.72Z"/>
      <!-- Kids Club -->
      <path d="M396.7,69.67c-.22.07-.49,0-.81-.22-.34-.23-.69-.26-1-.1-.33.18-.55.57-.55.98h.31c0-.29.16-.58.38-.71.2-.11.44-.08.68.08.41.27.77.36,1.08.26.38-.12.53-.48.53-.5l-.29-.11s-.1.24-.34.32Z"/>
      <path d="M398.48,64.21c-1.03-.16-2.03.73-2.23,2-.16,1.03.25,1.99.96,2.41l-.23.27c-.05.06-.03.15.05.18l.69.23c.07.02.15-.03.14-.11l-.03-.36c1,.1,1.96-.78,2.15-2.01.2-1.27-.47-2.43-1.5-2.6Z"/>
      <!-- El Mirador Yoga -->
      <circle cx="397.35" cy="79.11" r=".89"/>
      <path d="M400.57,82.87c0,.2-.16.36-.36.36-.08,0-.16-.03-.22-.08-.02-.01-1.01-.67-1.02-.68-.07-.04-.13-.11-.16-.19,0-.01-.2-.4-.38-.76v1.71l.97.36h0c.26.04.46.26.46.53,0,.23-.14.42-.34.5h0s-1.11.4-1.11.4c.01-.06.02-.12.02-.18,0-.4-.21-.74-.53-.93h0s-.08-.05-.12-.06l-.58-.29-.88.33,1.25.45c.19.08.33.27.33.49,0,.3-.24.54-.54.54-.05,0-.1-.01-.15-.02h0s-2.08-.76-2.08-.76h0c-.17-.09-.28-.27-.28-.47,0-.25.18-.46.41-.52h0s1.02-.38,1.02-.38v-1.71c-.18.36-.37.75-.38.76-.03.08-.09.15-.16.19-.02.01-1,.67-1.02.68-.06.05-.14.08-.22.08-.2,0-.36-.16-.36-.36,0-.14.08-.24.19-.31.02-.01.97-.65.97-.65,0,0,.65-1.29.66-1.32.05-.13.18-.23.33-.23h.2c.22.22.53.36.87.36s.65-.14.87-.36h.2c.15,0,.28.1.33.23.01.02.66,1.32.66,1.32,0,0,.95.63.97.65.1.07.19.18.19.31Z"/>
    </g>
  </svg>`;

  // Blue square badges (10)
  const bluePositions: [number, number][] = [
    [209.46, 2.58],
    [209.45, 17.16],
    [209.45, 32],
    [209.45, 46.84],
    [209.45, 61.71],
    [209.45, 76.38],
    [391.43, 2.49],
    [391.43, 16.99],
    [391.43, 32.07],
    [391.43, 46.93],
  ];
  for (const [bx, by] of bluePositions) {
    placeBlueBadge(bx, by);
  }

  // 2 Entertainment pink crystals (Kids Club & El Mirador)
  const entSvg = buildCategoryShapeSvg('entertainment').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  await drawRotSvgIcon(entSvg, 80.47, 85.66, 392.06, 61.75, 80.47 * 0.13, 85.66 * 0.13);
  await drawRotSvgIcon(entSvg, 80.47, 85.66, 392.06, 76.2, 80.47 * 0.13, 85.66 * 0.13);

  // Overlay all white vector glyphs cleanly across the full rotated symbology
  await drawSvg(doc, blueGlyphsOverlaySvg, ox, yBottom - drawH, drawW, drawH);

  // Col 2 & Col 3 text labels
  const col2Labels: { text: string; y: number }[] = [
    { text: 'RECEPCIÓN · LOBBY', y: 10.22 },
    { text: 'O PLUS / CONCIERGE', y: 25.09 },
    { text: 'MALETERO · CHECKROOM', y: 40.14 },
    { text: 'TOALLAS · TOWELS / OASIS EXPERIENCE', y: 54.89 },
    { text: 'BAÑOS · RESTROOMS', y: 69.96 },
    { text: 'ATM', y: 84.51 },
  ];
  doc.setFont('Montserrat700', 'normal');
  doc.setTextColor('#342e6e');
  doc.setFontSize(6.0 * scale * 2.83464567);
  for (const item of col2Labels) {
    doc.text(item.text, sx(225.62, item.y), sy(225.62, item.y), {
      angle: 90,
      baseline: 'alphabetic',
    });
  }

  const col3Labels: { text: string; y: number }[] = [
    { text: 'SPA', y: 10.22 },
    { text: 'TABAQUERÍA · GIFT SHOP', y: 25.09 },
    { text: 'GIMNASIO · GYM', y: 40.14 },
    { text: 'SALONES MICE · MICE ROOMS', y: 54.89 },
    { text: 'KIDS CLUB', y: 69.96 },
    { text: 'EL MIRADOR | TERRAZA GAZEBO', y: 84.12 },
  ];
  for (const item of col3Labels) {
    doc.text(item.text, sx(408.97, item.y), sy(408.97, item.y), {
      angle: 90,
      baseline: 'alphabetic',
    });
  }
}

/**
 * Generates a 100% vector + embedded TTF font 2-page US Letter Landscape PDF
 * following GOC_GUÍA DE CONSUMO_YYYY_MM_DD-DD_MES.pdf and saves it directly.
 */
export async function exportGuideToPdf(
  params: ExportGuidePdfParams
): Promise<GeneratedGuidePdf> {
  const { items, fixedTexts, entertainmentProgramUrl, resortMapUrl } = params;
  const fontData = await loadAllFontsBase64();

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
    compress: true,
  });
  registerFontsOnDoc(doc, fontData);

  const grouped = groupActiveGuideRows(items);

  // =========================================================================
  // PAGE 1: CONSUMPTION GUIDE (100% VECTOR + REAL EMBEDDED FONTS)
  // =========================================================================

  // --- Measure Column 1 Footnotes (1D) from actual TTF widths ---
  const resEsFontPt = pt(6.6);
  const resEnFontPt = pt(6.6);
  const astEsFontPt = pt(6.3);
  const astEnFontPt = pt(6.3);
  const note1MaxMm = gw(498);
  const note2MaxMm = gw(500);

  doc.setFont('Jakarta700', 'normal');
  doc.setFontSize(resEsFontPt);
  const resEsLines = doc.splitTextToSize(fixedTexts.reservationFootnoteEs, note1MaxMm) as string[];
  doc.setFont('Jakarta600', 'normal');
  doc.setFontSize(resEnFontPt);
  const resEnLines = doc.splitTextToSize(fixedTexts.reservationFootnoteEn, note1MaxMm) as string[];

  doc.setFont('Jakarta700', 'normal');
  doc.setFontSize(astEsFontPt);
  const astEsLines = doc.splitTextToSize(fixedTexts.asteriskFootnoteEs, note2MaxMm) as string[];
  doc.setFont('Jakarta600', 'normal');
  doc.setFontSize(astEnFontPt);
  const astEnLines = doc.splitTextToSize(fixedTexts.asteriskFootnoteEn, note2MaxMm) as string[];

  const lineH1 = 8.4; // grid-px per line
  const lineH2 = 8.0;
  const note1H = Math.max(15, (resEsLines.length + resEnLines.length) * lineH1);
  const note2H = Math.max(15, (astEsLines.length + astEnLines.length) * lineH2);
  const footnotesH = note1H + 4 + note2H;
  const footnotesTopY = 822 - footnotesH;

  // Render 1D Left Footnotes
  await drawSvg(doc, SVG_CLOCK, gx(0), gy(footnotesTopY + 1), gw(14), gw(14 * (10.61 / 10.97)));
  let curNoteY = footnotesTopY + 5.2;
  doc.setFont('Jakarta700', 'normal');
  doc.setFontSize(resEsFontPt);
  doc.setTextColor('#18181B');
  for (const line of resEsLines) {
    doc.text(line, gx(20), gy(curNoteY), { baseline: 'alphabetic' });
    curNoteY += lineH1;
  }
  doc.setFont('Jakarta600', 'normal');
  doc.setFontSize(resEnFontPt);
  for (const line of resEnLines) {
    doc.text(line, gx(20), gy(curNoteY), { baseline: 'alphabetic' });
    curNoteY += lineH1;
  }

  const note2TopY = footnotesTopY + note1H + 4;
  doc.setFont('Jakarta800', 'normal');
  doc.setFontSize(pt(11));
  doc.setTextColor('#18181B');
  doc.text('*', gx(3), gy(note2TopY + 7.5), { baseline: 'alphabetic' });

  curNoteY = note2TopY + 5.0;
  doc.setFont('Jakarta700', 'normal');
  doc.setFontSize(astEsFontPt);
  for (const line of astEsLines) {
    doc.text(line, gx(16), gy(curNoteY), { baseline: 'alphabetic' });
    curNoteY += lineH2;
  }
  doc.setFont('Jakarta600', 'normal');
  doc.setFontSize(astEnFontPt);
  for (const line of astEnLines) {
    doc.text(line, gx(16), gy(curNoteY), { baseline: 'alphabetic' });
    curNoteY += lineH2;
  }

  // --- Compute Vertical Budget for Restaurants (1B) + Beach Clubs (1C) ---
  const restHeaderH = 24;
  const bcHeaderH = 24;
  const restRowCount =
    grouped.desayunos.length + grouped.almuerzo.length + grouped.cenas.length;
  const bcAllCount = grouped.beachClubsAllDay.length;
  const bcTerCount = grouped.beachClubsTerraza.length;
  const hasTerrazaSep = bcTerCount > 0 ? 1 : 0;

  // Natural heights matching GuideCanvas proportions so column fills cleanly down to footnotes
  const usableCol1BodyH = footnotesTopY - 8 - restHeaderH - 10 - bcHeaderH - 4;
  const totalWeightedUnits = Math.max(1, restRowCount + bcAllCount + bcTerCount + hasTerrazaSep);
  const restBodyH = Math.round(
    usableCol1BodyH * (Math.max(1, restRowCount) / totalWeightedUnits)
  );
  const bcBodyH = Math.max(40, usableCol1BodyH - restBodyH);

  // --- 1A. RESTAURANTES HEADER ---
  drawSlantedRibbonRight(doc, 0, 0, 260, 22, 20, '#2E2956');
  await drawSvg(doc, SVG_PLATE_HEADER, gx(8), gy(4.2), gw(16), gw(13.4));
  await drawHeaderMapPin(doc, 32, 11);
  doc.setFont('Montserrat700', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(pt(11));
  const restTitlePrefix = 'RESTAURANTES ';
  doc.text(restTitlePrefix, gx(49), gy(14.5));
  const pipeX = 49 + doc.getTextWidth(restTitlePrefix) / GRID_SCALE;
  doc.setFont('Montserrat500', 'normal');
  doc.text('| ', gx(pipeX), gy(14.5));
  const restEnX = pipeX + doc.getTextWidth('| ') / GRID_SCALE;
  doc.setFont('Montserrat700I', 'normal');
  doc.text('RESTAURANTS', gx(restEnX), gy(14.5));
  await drawHotelCategoryHeaderBoxMm(doc, 520, 22);

  // --- 1B. RESTAURANTES BODY ---
  const restTopY = 24;
  const renderRestaurantSubSection = async (
    rows: ConsumptionRow[],
    yStart: number,
    secH: number,
    barColor: string,
    stripeColor: string,
    barLines: { text: string; sizePx: number }[],
    bottomBorderColor?: string
  ) => {
    if (rows.length === 0 || secH <= 0) return;

    // Left vertical bar
    doc.setFillColor(barColor);
    doc.rect(gx(0), gy(yStart), gw(23), gw(secH), 'F');

    doc.setFont('Montserrat700', 'normal');
    doc.setTextColor('#FFFFFF');
    const barCenterY = gy(yStart + secH / 2);
    const maxBarTextH = gw(Math.max(12, secH - 6));
    if (barLines.length === 1) {
      drawVerticalSidebarText(
        doc,
        barLines[0].text,
        gx(11.5),
        barCenterY,
        maxBarTextH,
        pt(barLines[0].sizePx),
        pt(5.5)
      );
    } else {
      drawVerticalSidebarText(
        doc,
        barLines[0].text,
        gx(7.3),
        barCenterY,
        maxBarTextH,
        pt(barLines[0].sizePx),
        pt(5.5)
      );
      drawVerticalSidebarText(
        doc,
        barLines[1].text,
        gx(15.7),
        barCenterY,
        maxBarTextH,
        pt(barLines[1].sizePx),
        pt(5.5)
      );
    }

    const rowH = secH / rows.length;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const ry = yStart + i * rowH;
      const bg = i % 2 === 0 ? stripeColor : '#FFFFFF';
      doc.setFillColor(bg);
      doc.rect(gx(23), gy(ry), gw(497), gw(rowH), 'F');

      const centerY = ry + rowH / 2;
      await drawMapCategoryIconMm(doc, row.iconType, row.mapNumber, gx(39.5), gy(centerY), 16);

      // Access columns (75px = 3 x 25px aligned at 445..520)
      const colCenters = [457.5, 482.5, 507.5];
      doc.setDrawColor('#D4D4D8');
      doc.setLineWidth(gw(0.5));
      doc.line(gx(470), gy(ry + 3), gx(470), gy(ry + rowH - 3));
      doc.line(gx(495), gy(ry + 3), gx(495), gy(ry + rowH - 3));

      await drawAccessSymbolMm(doc, row.accessGOC, gx(colCenters[0]), gy(centerY));
      await drawAccessSymbolMm(doc, row.accessPyramid, gx(colCenters[1]), gy(centerY));
      await drawAccessSymbolMm(doc, row.accessSianKaan, gx(colCenters[2]), gy(centerY));

      // Schedule & Closed Days (340..441)
      const closedFormatted = formatClosedDays(row.closedDays);
      if (row.schedule && closedFormatted) {
        doc.setFont('Jakarta700', 'normal');
        doc.setTextColor('#18181B');
        doc.setFontSize(fitTextFontSize(doc, row.schedule, gw(100), pt(7.6), pt(6.4)));
        doc.text(row.schedule, gx(341), gy(centerY - 1.4));

        doc.setFont('Jakarta800', 'normal');
        doc.setTextColor('#232329');
        doc.setFontSize(fitTextFontSize(doc, closedFormatted, gw(100), pt(5.8), pt(4.9)));
        doc.text(closedFormatted, gx(341), gy(centerY + 6.0));
      } else if (row.schedule) {
        doc.setFont('Jakarta700', 'normal');
        doc.setTextColor('#18181B');
        doc.setFontSize(fitTextFontSize(doc, row.schedule, gw(100), pt(7.6), pt(6.4)));
        doc.text(row.schedule, gx(341), gy(centerY + 2.6));
      } else if (closedFormatted) {
        doc.setFont('Jakarta800', 'normal');
        doc.setTextColor('#232329');
        doc.setFontSize(fitTextFontSize(doc, closedFormatted, gw(100), pt(5.8), pt(4.9)));
        doc.text(closedFormatted, gx(341), gy(centerY + 2.2));
      }

      // Badges (18+, Clock) left of schedule (up to x=336)
      let badgeRightX = 336;
      if (row.reservationRequired) {
        badgeRightX -= 13.5;
        await drawSvg(
          doc,
          SVG_CLOCK,
          gx(badgeRightX),
          gy(centerY - 6.5),
          gw(13.5),
          gw(13.5 * (10.61 / 10.97))
        );
        badgeRightX -= 3;
      }
      if (row.adultsOnly) {
        badgeRightX -= 13.5;
        await drawSvg(
          doc,
          SVG_ADULTS_ONLY,
          gx(badgeRightX),
          gy(centerY - 6.5),
          gw(13.5),
          gw(13.5 * (10.12 / 10.47))
        );
        badgeRightX -= 3;
      }

      // Name, Tag, Asterisk, TempNote, Subtitle (x = 55..badgeRightX)
      const textMaxW = Math.max(80, badgeRightX - 55);
      const nameY = row.subtitle ? centerY - 1.2 : centerY + 2.8;
      doc.setFont('Jakarta800', 'normal');
      doc.setTextColor('#22254A');
      doc.setFontSize(pt(8.7));
      doc.text(row.name, gx(55), gy(nameY));
      let curX = 55 + doc.getTextWidth(row.name) / GRID_SCALE;

      if (row.nameTag) {
        curX += 3;
        doc.setFontSize(pt(6.8));
        doc.text(row.nameTag, gx(curX), gy(nameY));
        curX += doc.getTextWidth(row.nameTag) / GRID_SCALE;
      }
      if (row.hasAsterisk) {
        curX += 2.5;
        doc.setTextColor('#E07A22');
        doc.setFontSize(pt(9.5));
        doc.text('*', gx(curX), gy(nameY));
        curX += doc.getTextWidth('*') / GRID_SCALE;
      }
      if (row.tempNote) {
        curX += 3;
        const noteTxt = `· ${row.tempNote}`;
        doc.setFont('Jakarta700', 'normal');
        doc.setTextColor('#B45309');
        const remainMm = Math.max(gw(40), gx(badgeRightX) - gx(curX));
        doc.setFontSize(fitTextFontSize(doc, noteTxt, remainMm, pt(6.3), pt(5.0)));
        doc.text(noteTxt, gx(curX), gy(nameY));
      }

      if (row.subtitle) {
        doc.setFont('Jakarta600', 'normal');
        doc.setTextColor('#2E325C');
        doc.setFontSize(fitTextFontSize(doc, row.subtitle, gw(textMaxW), pt(6.8), pt(5.5)));
        doc.text(row.subtitle, gx(55), gy(centerY + 6.4));
      }
    }

    if (bottomBorderColor) {
      doc.setDrawColor(bottomBorderColor);
      doc.setLineWidth(gw(1.5));
      doc.line(gx(0), gy(yStart + secH), gx(520), gy(yStart + secH));
    }
  };

  // Top border of RESTAURANTES
  doc.setDrawColor('#2E2956');
  doc.setLineWidth(gw(1.5));
  doc.line(gx(0), gy(restTopY), gx(520), gy(restTopY));

  const desH = restRowCount > 0 ? restBodyH * (grouped.desayunos.length / restRowCount) : 0;
  const almH = restRowCount > 0 ? restBodyH * (grouped.almuerzo.length / restRowCount) : 0;
  const cenH = Math.max(0, restBodyH - desH - almH);

  await renderRestaurantSubSection(
    grouped.desayunos,
    restTopY,
    desH,
    '#E6552B',
    '#FBECE6',
    [
      { text: 'DESAYUNOS', sizePx: 9.5 },
      { text: 'BREAKFAST', sizePx: 8.6 },
    ],
    '#00A887'
  );
  await renderRestaurantSubSection(
    grouped.almuerzo,
    restTopY + desH,
    almH,
    '#00A887',
    '#EAF6F3',
    [{ text: 'ALMUERZO · LUNCH', sizePx: 10.4 }],
    '#4C286E'
  );
  await renderRestaurantSubSection(
    grouped.cenas,
    restTopY + desH + almH,
    cenH,
    '#4C286E',
    '#EFEBF5',
    [{ text: 'CENAS · DINNER', sizePx: 10.6 }],
    '#4C286E'
  );

  // --- 1C. BEACH CLUBS SECTION ---
  const bcHeaderTopY = restTopY + restBodyH + 10;
  drawSlantedRibbonRight(doc, 0, bcHeaderTopY, 260, 22, 20, '#116835');
  await drawSvg(doc, SVG_UMBRELLA_HEADER, gx(8), gy(bcHeaderTopY + 4.2), gw(16.2), gw(13.5));
  await drawHeaderMapPin(doc, 32, bcHeaderTopY + 11);
  doc.setFont('Montserrat700', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(pt(11));
  doc.text('BEACH CLUBS', gx(49), gy(bcHeaderTopY + 14.5));
  const triX = 49 + doc.getTextWidth('BEACH CLUBS ') / GRID_SCALE + 1;
  // Tiny crisp white vector triangle instead of Unicode ▸
  doc.setFillColor('#FFFFFF');
  doc.lines(
    [
      [gw(4.2), gw(2.8)],
      [-gw(4.2), gw(2.8)],
    ],
    gx(triX),
    gy(bcHeaderTopY + 8.3),
    [1, 1],
    'F',
    true
  );
  doc.text(fixedTexts.beachClubsHeaderHours, gx(triX + 7.5), gy(bcHeaderTopY + 14.5));
  await drawHotelCategoryHeaderBoxMm(doc, 520, bcHeaderTopY + 22);

  const bcTopY = bcHeaderTopY + 24;
  doc.setDrawColor('#116835');
  doc.setLineWidth(gw(1.5));
  doc.line(gx(0), gy(bcTopY), gx(520), gy(bcTopY));

  doc.setFillColor('#47B649');
  doc.rect(gx(0), gy(bcTopY), gw(23), gw(bcBodyH), 'F');
  doc.setFont('Montserrat700', 'normal');
  doc.setTextColor('#FFFFFF');
  drawVerticalSidebarText(
    doc,
    'ALL DAY',
    gx(11.5),
    gy(bcTopY + bcBodyH / 2),
    gw(Math.max(12, bcBodyH - 6)),
    pt(10.5),
    pt(5.5)
  );

  const sepH = bcTerCount > 0 ? 13.5 : 0;
  const totalBcRows = Math.max(1, bcAllCount + bcTerCount);
  // Split-tier row gets ~1.35x weight so two lines fit comfortably
  const weightsAll = grouped.beachClubsAllDay.map((r) => (r.isSplitTier ? 1.35 : 1));
  const weightsTer = grouped.beachClubsTerraza.map((r) => (r.isSplitTier ? 1.35 : 1));
  const sumWeights = Math.max(
    1,
    weightsAll.reduce((a, b) => a + b, 0) + weightsTer.reduce((a, b) => a + b, 0)
  );
  const availBcRowsH = bcBodyH - sepH;

  const renderBeachClubRowMm = async (
    row: ConsumptionRow,
    ry: number,
    rh: number,
    bgHex: string
  ) => {
    doc.setFillColor(bgHex);
    doc.rect(gx(23), gy(ry), gw(497), gw(rh), 'F');
    doc.setDrawColor('#D1E7D1');
    doc.setLineWidth(gw(0.5));
    doc.line(gx(23), gy(ry + rh), gx(520), gy(ry + rh));

    const centerY = ry + rh / 2;
    await drawMapCategoryIconMm(doc, row.iconType, row.mapNumber, gx(39.5), gy(centerY), 16);

    // Access columns (75px at 445..520)
    const colCenters = [457.5, 482.5, 507.5];
    if (row.isSplitTier) {
      const topCenterY = ry + rh * 0.27;
      const botCenterY = ry + rh * 0.74;
      doc.setDrawColor('#C6DFC6');
      doc.setLineWidth(gw(0.5));
      doc.line(gx(445), gy(centerY), gx(520), gy(centerY));
      doc.setDrawColor('#D4D4D8');
      doc.line(gx(470), gy(ry + 2), gx(470), gy(centerY - 2));
      doc.line(gx(495), gy(ry + 2), gx(495), gy(centerY - 2));
      doc.line(gx(470), gy(centerY + 2), gx(470), gy(ry + rh - 2));
      doc.line(gx(495), gy(centerY + 2), gx(495), gy(ry + rh - 2));

      await drawAccessSymbolMm(doc, row.accessGOC, gx(colCenters[0]), gy(topCenterY));
      await drawAccessSymbolMm(doc, row.accessPyramid, gx(colCenters[1]), gy(topCenterY));
      await drawAccessSymbolMm(doc, row.accessSianKaan, gx(colCenters[2]), gy(topCenterY));
      await drawAccessSymbolMm(doc, row.tier2AccessGOC || '$', gx(colCenters[0]), gy(botCenterY));
      await drawAccessSymbolMm(doc, row.tier2AccessPyramid || '$', gx(colCenters[1]), gy(botCenterY));
      await drawAccessSymbolMm(doc, row.tier2AccessSianKaan || '$', gx(colCenters[2]), gy(botCenterY));

      // Name
      doc.setFont('Jakarta800', 'normal');
      doc.setTextColor('#22254A');
      doc.setFontSize(pt(8.3));
      doc.text(row.name, gx(55), gy(centerY + 2.5));
      if (row.hasAsterisk) {
        const starX = 55 + doc.getTextWidth(row.name) / GRID_SCALE + 2;
        doc.setTextColor('#E07A22');
        doc.setFontSize(pt(9.5));
        doc.text('*', gx(starX), gy(centerY + 2.5));
      }

      // Descriptive split lines
      doc.setDrawColor('#C6DFC6');
      doc.setLineWidth(gw(0.5));
      doc.line(gx(168), gy(centerY), gx(440), gy(centerY));
      doc.setFont('Jakarta700', 'normal');
      doc.setTextColor('#22254A');
      doc.setFontSize(pt(6.7));
      if (row.subtitle) {
        doc.text(row.subtitle, gx(168), gy(topCenterY + 2.0));
      }
      if (row.tier2Label) {
        doc.text(row.tier2Label, gx(168), gy(botCenterY + 2.0));
      }
    } else {
      doc.setDrawColor('#D4D4D8');
      doc.setLineWidth(gw(0.5));
      doc.line(gx(470), gy(ry + 3), gx(470), gy(ry + rh - 3));
      doc.line(gx(495), gy(ry + 3), gx(495), gy(ry + rh - 3));

      await drawAccessSymbolMm(doc, row.accessGOC, gx(colCenters[0]), gy(centerY));
      await drawAccessSymbolMm(doc, row.accessPyramid, gx(colCenters[1]), gy(centerY));
      await drawAccessSymbolMm(doc, row.accessSianKaan, gx(colCenters[2]), gy(centerY));

      // Name & tempNote
      doc.setFont('Jakarta800', 'normal');
      doc.setTextColor('#22254A');
      doc.setFontSize(pt(8.3));
      const nameY = row.tempNote ? centerY - 0.5 : centerY + 2.5;
      doc.text(row.name, gx(55), gy(nameY));
      if (row.hasAsterisk) {
        const starX = 55 + doc.getTextWidth(row.name) / GRID_SCALE + 2;
        doc.setTextColor('#E07A22');
        doc.setFontSize(pt(9.5));
        doc.text('*', gx(starX), gy(nameY));
      }
      if (row.tempNote) {
        doc.setFont('Jakarta700', 'normal');
        doc.setTextColor('#B45309');
        doc.setFontSize(pt(6.3));
        doc.text(`· ${row.tempNote}`, gx(55), gy(centerY + 6.5));
      }

      // Descriptive lines
      const lines = [row.subtitle, row.middleNoteLine1, row.middleNoteLine2].filter(
        (l): l is string => Boolean(l && l.trim())
      );
      const startLineY =
        lines.length >= 2 ? centerY - 2.2 : centerY + 2.2;
      doc.setFont('Jakarta700', 'normal');
      doc.setTextColor('#22254A');
      doc.setFontSize(pt(6.5));
      for (let li = 0; li < lines.length; li++) {
        const ly = startLineY + li * 7.6;
        doc.text(lines[li], gx(168), gy(ly));
        if (li === lines.length - 1 && row.hasInlineExtraCostBadge) {
          const iconX = 168 + doc.getTextWidth(lines[li]) / GRID_SCALE + 3;
          await drawSvg(
            doc,
            SVG_DOLLAR,
            gx(iconX),
            gy(ly - 6.6),
            gw(9.5),
            gw(9.5 * (12.33 / 12.71))
          );
        }
      }

      // Badges & Schedule (aligned with Restaurants)
      const closedFormatted = formatClosedDays(row.closedDays);
      let bRight = 336;
      if (row.reservationRequired) {
        bRight -= 13.5;
        await drawSvg(
          doc,
          SVG_CLOCK,
          gx(bRight),
          gy(centerY - 6.5),
          gw(13.5),
          gw(13.5 * (10.61 / 10.97))
        );
        bRight -= 3;
      }
      if (row.adultsOnly) {
        bRight -= 13.5;
        await drawSvg(
          doc,
          SVG_ADULTS_ONLY,
          gx(bRight),
          gy(centerY - 6.5),
          gw(13.5),
          gw(13.5 * (10.12 / 10.47))
        );
      }

      if (row.schedule) {
        doc.setFont('Jakarta700', 'normal');
        doc.setTextColor('#18181B');
        doc.setFontSize(pt(7.6));
        doc.text(row.schedule, gx(341), gy(centerY + (closedFormatted ? -1.4 : 2.5)));
      }
      if (closedFormatted) {
        doc.setFont('Jakarta800', 'normal');
        doc.setTextColor('#232329');
        doc.setFontSize(pt(5.8));
        doc.text(closedFormatted, gx(341), gy(centerY + (row.schedule ? 6.0 : 2.5)));
      }
    }
  };

  let curBcY = bcTopY;
  for (let i = 0; i < grouped.beachClubsAllDay.length; i++) {
    const rh = (availBcRowsH * weightsAll[i]) / sumWeights;
    await renderBeachClubRowMm(
      grouped.beachClubsAllDay[i],
      curBcY,
      rh,
      i % 2 === 0 ? '#ECF6EC' : '#FFFFFF'
    );
    curBcY += rh;
  }

  if (bcTerCount > 0) {
    doc.setFillColor('#FFFFFF');
    doc.rect(gx(23), gy(curBcY), gw(497), gw(sepH), 'F');
    doc.setDrawColor('#47B649');
    doc.setLineWidth(gw(1.0));
    doc.setLineDashPattern([gw(2.2), gw(2.0)], 0);
    doc.line(gx(23), gy(curBcY), gx(520), gy(curBcY));
    doc.setLineDashPattern([], 0);
    doc.setFont('Montserrat700', 'normal');
    doc.setTextColor('#116835');
    doc.setFontSize(pt(6.8));
    doc.text('TERRAZA POOL', gx(29), gy(curBcY + 9.2));
    curBcY += sepH;

    for (let i = 0; i < grouped.beachClubsTerraza.length; i++) {
      const rh = (availBcRowsH * weightsTer[i]) / sumWeights;
      await renderBeachClubRowMm(
        grouped.beachClubsTerraza[i],
        curBcY,
        rh,
        (i + 1) % 2 === 0 ? '#ECF6EC' : '#FFFFFF'
      );
      curBcY += rh;
    }
  }

  // Bottom border of BEACH CLUBS
  doc.setDrawColor('#116835');
  doc.setLineWidth(gw(1.5));
  doc.line(gx(0), gy(bcTopY + bcBodyH), gx(520), gy(bcTopY + bcBodyH));

  // =========================================================================
  // COLUMN 2 (RIGHT, x = 547..1067): BARES + BOTTOM-ALIGNED FOOTER BLOCK
  // =========================================================================
  const col2X = 547;

  // --- 2A. BARES HEADER ---
  drawSlantedRibbonRight(doc, col2X, 0, 215, 22, 19, '#00A88F');
  await drawSvg(doc, SVG_COCKTAIL_HEADER, gx(col2X + 8), gy(4.2), gw(16), gw(13.4));
  await drawHeaderMapPin(doc, col2X + 32, 11);
  doc.setFont('Montserrat700', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(pt(11));
  const baresPrefix = 'BARES ';
  doc.text(baresPrefix, gx(col2X + 49), gy(14.5));
  const baresPipeX = col2X + 49 + doc.getTextWidth(baresPrefix) / GRID_SCALE;
  doc.setFont('Montserrat500', 'normal');
  doc.text('| ', gx(baresPipeX), gy(14.5));
  const baresEnX = baresPipeX + doc.getTextWidth('| ') / GRID_SCALE;
  doc.setFont('Montserrat700I', 'normal');
  doc.text('BARS', gx(baresEnX), gy(14.5));
  await drawHotelCategoryHeaderBoxMm(doc, col2X + 520, 22);

  // --- Measure Column 2 Bottom Block (2C + 2D + 2E) so bottom aligns flush with y=822 ---
  const barRowH = 22.8;
  const baresTotalRows =
    grouped.baresPalmar1.length + grouped.baresPalmar2.length + grouped.baresPyramid.length;
  const baresBodyH = baresTotalRows * barRowH;

  const discFontPt = pt(6.5);
  const discLineH = 8.1;
  doc.setFont('Jakarta800', 'normal');
  doc.setFontSize(discFontPt);
  const schedDiscText = `${fixedTexts.scheduleDisclaimerEs} / ${fixedTexts.scheduleDisclaimerEn}`;
  const screensDiscText = `${fixedTexts.screensDisclaimerEs} / ${fixedTexts.screensDisclaimerEn}`;
  const schedDiscLines = doc.splitTextToSize(schedDiscText, gw(520)) as string[];
  const screensDiscLines = doc.splitTextToSize(screensDiscText, gw(520)) as string[];
  doc.setFont('Jakarta700', 'normal');
  doc.setFontSize(discFontPt);
  const rainLines = doc.splitTextToSize(fixedTexts.rainNoticeText, gw(520)) as string[];

  const h2e =
    (schedDiscLines.length + screensDiscLines.length) * discLineH +
    3.5 +
    rainLines.length * discLineH;
  const h2d = 28;
  const h2c = 113; // El Mirador header (23) + purple card (90) matches GuideCanvas

  const top2e = 822 - h2e;
  const top2d = top2e - 7 - h2d;
  const top2c = top2d - 9 - h2c;

  // Guard if user added extra bar rows so BARES never overlaps 2C
  const maxBaresBottom = top2c - 10;
  const actualBarRowH =
    baresTotalRows > 0
      ? Math.min(barRowH, (maxBaresBottom - 24) / baresTotalRows)
      : barRowH;

  // --- 2B. BARES BODY ---
  const baresTopY = 24;
  doc.setDrawColor('#00A88F');
  doc.setLineWidth(gw(1.5));
  doc.line(gx(col2X), gy(baresTopY), gx(col2X + 520), gy(baresTopY));

  const renderBarSubSection = async (
    rows: ConsumptionRow[],
    yStart: number,
    barColor: string,
    barLabel: string,
    barFontPx: number,
    bottomBorderColor: string
  ) => {
    if (rows.length === 0) return;
    const secH = rows.length * actualBarRowH;

    doc.setFillColor(barColor);
    doc.rect(gx(col2X), gy(yStart), gw(23), gw(secH), 'F');
    doc.setFont('Montserrat700', 'normal');
    doc.setTextColor('#FFFFFF');
    drawVerticalSidebarText(
      doc,
      barLabel,
      gx(col2X + 11.5),
      gy(yStart + secH / 2),
      gw(Math.max(12, secH - 6)),
      pt(barFontPx),
      pt(5.5)
    );

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const ry = yStart + i * actualBarRowH;
      const bg = i % 2 === 0 ? '#FFFFFF' : '#EDEDEE';
      doc.setFillColor(bg);
      doc.rect(gx(col2X + 23), gy(ry), gw(497), gw(actualBarRowH), 'F');
      doc.setDrawColor('#E4E4E7');
      doc.setLineWidth(gw(0.5));
      doc.line(gx(col2X + 23), gy(ry + actualBarRowH), gx(col2X + 520), gy(ry + actualBarRowH));

      const centerY = ry + actualBarRowH / 2;
      await drawMapCategoryIconMm(
        doc,
        row.iconType,
        row.mapNumber,
        gx(col2X + 40),
        gy(centerY),
        16
      );

      // Access columns (75px at col2X + 445..520)
      const colCenters = [col2X + 457.5, col2X + 482.5, col2X + 507.5];
      doc.setDrawColor('#D4D4D8');
      doc.setLineWidth(gw(0.5));
      doc.line(gx(col2X + 470), gy(ry + 3.5), gx(col2X + 470), gy(ry + actualBarRowH - 3.5));
      doc.line(gx(col2X + 495), gy(ry + 3.5), gx(col2X + 495), gy(ry + actualBarRowH - 3.5));

      await drawAccessSymbolMm(doc, row.accessGOC, gx(colCenters[0]), gy(centerY));
      await drawAccessSymbolMm(doc, row.accessPyramid, gx(colCenters[1]), gy(centerY));
      await drawAccessSymbolMm(doc, row.accessSianKaan, gx(colCenters[2]), gy(centerY));

      // Vertical separator left of schedule
      const schedLeftX = col2X + 340;
      doc.setDrawColor('#D4D4D8');
      doc.setLineWidth(gw(0.6));
      doc.line(gx(schedLeftX - 7), gy(ry + 3.5), gx(schedLeftX - 7), gy(ry + actualBarRowH - 3.5));

      const closedFormatted = formatClosedDays(row.closedDays);
      if (row.schedule && closedFormatted) {
        doc.setFont('Jakarta700', 'normal');
        doc.setTextColor('#18181B');
        doc.setFontSize(fitTextFontSize(doc, row.schedule, gw(100), pt(7.8), pt(6.5)));
        doc.text(row.schedule, gx(schedLeftX), gy(centerY - 1.5));

        doc.setFont('Jakarta800', 'normal');
        doc.setFontSize(fitTextFontSize(doc, closedFormatted, gw(100), pt(6.0), pt(4.9)));
        doc.text(closedFormatted, gx(schedLeftX), gy(centerY + 6.1));
      } else if (row.schedule) {
        doc.setFont('Jakarta700', 'normal');
        doc.setTextColor('#18181B');
        doc.setFontSize(fitTextFontSize(doc, row.schedule, gw(100), pt(7.8), pt(6.5)));
        doc.text(row.schedule, gx(schedLeftX), gy(centerY + 2.6));
      }

      // Badges (18+, Clock)
      let bRight = schedLeftX - 12;
      if (row.reservationRequired) {
        bRight -= 14;
        await drawSvg(
          doc,
          SVG_CLOCK,
          gx(bRight),
          gy(centerY - 6.8),
          gw(14),
          gw(14 * (10.61 / 10.97))
        );
        bRight -= 3;
      }
      if (row.adultsOnly) {
        bRight -= 14;
        await drawSvg(
          doc,
          SVG_ADULTS_ONLY,
          gx(bRight),
          gy(centerY - 6.8),
          gw(14),
          gw(14 * (10.12 / 10.47))
        );
      }

      // Name & optional asterisk/tempNote/subtitle
      const nameY = row.subtitle ? centerY - 1.0 : centerY + 2.7;
      doc.setFont('Jakarta800', 'normal');
      doc.setTextColor('#22254A');
      doc.setFontSize(pt(8.8));
      doc.text(row.name, gx(col2X + 56), gy(nameY));
      let curX = col2X + 56 + doc.getTextWidth(row.name) / GRID_SCALE;

      if (row.hasAsterisk) {
        curX += 2.5;
        doc.setTextColor('#E07A22');
        doc.setFontSize(pt(9.6));
        doc.text('*', gx(curX), gy(nameY));
        curX += doc.getTextWidth('*') / GRID_SCALE;
      }
      if (row.tempNote) {
        curX += 3;
        doc.setFont('Jakarta700', 'normal');
        doc.setTextColor('#B45309');
        doc.setFontSize(pt(6.3));
        doc.text(`· ${row.tempNote}`, gx(curX), gy(nameY));
      }
      if (row.subtitle) {
        doc.setFont('Jakarta600', 'normal');
        doc.setTextColor('#2E325C');
        doc.setFontSize(pt(6.6));
        doc.text(row.subtitle, gx(col2X + 56), gy(centerY + 6.4));
      }
    }

    doc.setDrawColor(bottomBorderColor);
    doc.setLineWidth(gw(1.5));
    doc.line(gx(col2X), gy(yStart + secH), gx(col2X + 520), gy(yStart + secH));
  };

  const p1H = grouped.baresPalmar1.length * actualBarRowH;
  const p2H = grouped.baresPalmar2.length * actualBarRowH;
  await renderBarSubSection(
    grouped.baresPalmar1,
    baresTopY,
    '#F39A27',
    'PALMAR 1 - PLAYA 1',
    10.2,
    '#0097A7'
  );
  await renderBarSubSection(
    grouped.baresPalmar2,
    baresTopY + p1H,
    '#0097A7',
    'PALMAR 2 - PLAYA 2',
    8.2,
    '#18181B'
  );
  await renderBarSubSection(
    grouped.baresPyramid,
    baresTopY + p1H + p2H,
    '#1A1A1A',
    'THE PYRAMID',
    10.4,
    '#18181B'
  );

  // --- 2C. WELLNESS (EL MIRADOR) + OASIS APP QR + VALIDITY RIBBON ---
  // Left: EL MIRADOR (x = col2X .. col2X + 266)
  drawSlantedRibbonRight(doc, col2X, top2c, 180, 26, 14, '#00ACC1');
  await drawSvg(
    doc,
    SVG_WELLNESS_CRYSTAL,
    gx(col2X + 14),
    gy(top2c + 4.2),
    gw(16.5),
    gw(16.5 * (85.66 / 80.47))
  );
  doc.setFont('Montserrat700', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(pt(11));
  doc.text(fixedTexts.gazeboTitleLine1, gx(col2X + 38), gy(top2c + 12.2));
  doc.setFontSize(pt(7.2));
  doc.text(fixedTexts.gazeboTitleLine2, gx(col2X + 38), gy(top2c + 21.0));

  const miradorBoxY = top2c + 26;
  const miradorBoxH = h2c - 26;
  drawRoundedTopRightBox(doc, col2X, miradorBoxY, 266, miradorBoxH, 18, '#2A2656');

  // Yoga row
  const yogaRowCenterY = miradorBoxY + miradorBoxH * 0.27;
  await drawSvg(doc, SVG_YOGA, gx(col2X + 14), gy(yogaRowCenterY - 10), gw(20), gw(20));
  doc.setFont('Jakarta800', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(pt(9.4));
  doc.text(fixedTexts.yogaLabel, gx(col2X + 44), gy(yogaRowCenterY + 3.0));
  doc.setFont('Jakarta700', 'normal');
  doc.setFontSize(pt(8.1));
  doc.text(fixedTexts.yogaDaysEs, gx(col2X + 150), gy(yogaRowCenterY - 1.5));
  doc.setFont('Jakarta400I', 'normal');
  doc.text(fixedTexts.yogaDaysEn, gx(col2X + 150), gy(yogaRowCenterY + 8.5));

  // Subtle divider
  doc.setDrawColor('#5A5780');
  doc.setLineWidth(gw(0.6));
  doc.line(
    gx(col2X + 14),
    gy(miradorBoxY + miradorBoxH / 2),
    gx(col2X + 252),
    gy(miradorBoxY + miradorBoxH / 2)
  );

  // Pilates row
  const pilRowCenterY = miradorBoxY + miradorBoxH * 0.74;
  await drawSvg(doc, SVG_PILATES, gx(col2X + 14), gy(pilRowCenterY - 10), gw(20), gw(20));
  doc.setFont('Jakarta800', 'normal');
  doc.setTextColor('#FFFFFF');
  doc.setFontSize(pt(9.4));
  doc.text(fixedTexts.pilatesLabel, gx(col2X + 44), gy(pilRowCenterY + 3.0));
  doc.setFont('Jakarta700', 'normal');
  doc.setFontSize(pt(8.1));
  doc.text(fixedTexts.pilatesDaysEs, gx(col2X + 150), gy(pilRowCenterY - 1.5));
  doc.setFont('Jakarta400I', 'normal');
  doc.text(fixedTexts.pilatesDaysEn, gx(col2X + 150), gy(pilRowCenterY + 8.5));

  // Right: OASIS APP Vector Block + Validity Ribbon
  const appW = 220;
  const appH = appW * (63.24 / 156.38); // ~88.97 grid-px
  const appX = col2X + 520 - appW;
  const appY = top2c;
  await drawSvg(doc, SVG_OASIS_APP_ARTWORK_BASE, gx(appX), gy(appY), gw(appW), gw(appH));

  // Crisp vector QR modules generated from actual appQrUrl
  const qrUrl = fixedTexts.appQrUrl?.trim() || 'https://oasishoteles.com/es/oasis-app';
  const qrData = QRCode.create(qrUrl, { errorCorrectionLevel: 'M' });
  const qrModCount = qrData.modules.size;
  const qrBoxOrigX = 54.42 + 1.2;
  const qrBoxOrigY = 23.17 + 1.2;
  const qrBoxOrigSize = 36.92 - 2.4;
  const modScale = appW / 156.38;
  const modStepMm = gw((qrBoxOrigSize / qrModCount) * modScale);
  const qrOriginXMm = gx(appX + qrBoxOrigX * modScale);
  const qrOriginYMm = gy(appY + qrBoxOrigY * modScale);
  doc.setFillColor('#1E1718');
  for (let r = 0; r < qrModCount; r++) {
    for (let c = 0; c < qrModCount; c++) {
      if (qrData.modules.get(r, c)) {
        doc.rect(
          qrOriginXMm + c * modStepMm,
          qrOriginYMm + r * modStepMm,
          modStepMm + 0.015,
          modStepMm + 0.015,
          'F'
        );
      }
    }
  }

  // Gradient bubble CTA text in embedded Montserrat
  const ctaX = gx(appX + 91.5 * modScale);
  const ctaY = gy(appY + 7.1 * modScale);
  doc.setTextColor('#FFFFFF');
  const ctaFull = fixedTexts.appDownloadCta.trim();
  if (ctaFull === '¡Descárgala ya! Download now!') {
    const part1 = '¡Descárgala ya! ';
    const part2 = 'Download now!';
    doc.setFontSize(pt(6.66 * modScale));
    doc.setFont('Montserrat700', 'normal');
    const w1 = doc.getTextWidth(part1);
    doc.setFont('Montserrat400', 'normal');
    const w2 = doc.getTextWidth(part2);
    const startX = ctaX - (w1 + w2) / 2;
    doc.setFont('Montserrat700', 'normal');
    doc.text(part1, startX, ctaY, { baseline: 'middle' });
    doc.setFont('Montserrat400', 'normal');
    doc.text(part2, startX + w1, ctaY, { baseline: 'middle' });
  } else {
    doc.setFont('Montserrat700', 'normal');
    doc.setFontSize(pt(6.4 * modScale));
    doc.text(ctaFull, ctaX, ctaY, { align: 'center', baseline: 'middle' });
  }

  // Red Slanted Validity Ribbon flush right below Oasis App
  const validityLabel = `${fixedTexts.validityPrefix} ${fixedTexts.validityText}`;
  doc.setFont('Jakarta800', 'normal');
  doc.setFontSize(pt(7.6));
  const valTextGridW = doc.getTextWidth(validityLabel) / GRID_SCALE;
  const valRibbonW = valTextGridW + 32;
  const valRibbonX = col2X + 520 - valRibbonW;
  const valRibbonY = appY + appH + 6;
  drawSlantedRibbonLeft(doc, valRibbonX, valRibbonY, valRibbonW, 18, 10, '#CE2B2B');
  doc.setTextColor('#FFFFFF');
  doc.text(validityLabel, gx(col2X + 520 - 12), gy(valRibbonY + 11.8), {
    align: 'right',
    baseline: 'alphabetic',
  });

  // --- 2D. LEGEND STRIP ---
  doc.setDrawColor('#D4D4D8');
  doc.setLineWidth(gw(0.8));
  doc.line(gx(col2X), gy(top2d), gx(col2X + 520), gy(top2d));
  doc.line(gx(col2X), gy(top2d + h2d), gx(col2X + 520), gy(top2d + h2d));

  const legendMidY = top2d + h2d / 2;
  const drawLegendItem = async (
    xGrid: number,
    svg: string,
    iconW: number,
    iconH: number,
    l1: string,
    l2: string,
    l2Weight: 'Jakarta800' | 'Jakarta600'
  ) => {
    await drawSvg(doc, svg, gx(xGrid), gy(legendMidY - iconH / 2), gw(iconW), gw(iconH));
    const tx = xGrid + iconW + 4;
    doc.setTextColor('#18181B');
    doc.setFont('Jakarta800', 'normal');
    doc.setFontSize(pt(5.5));
    doc.text(l1, gx(tx), gy(legendMidY - 1.2));
    doc.setFont(l2Weight, 'normal');
    doc.text(l2, gx(tx), gy(legendMidY + 5.2));
  };

  await drawLegendItem(
    col2X,
    SVG_DOLLAR,
    15,
    15 * (12.33 / 12.71),
    'CON COSTO ADICIONAL',
    'ADDITIONAL COST',
    'Jakarta600'
  );
  await drawLegendItem(
    col2X + 108,
    SVG_SK_BADGE,
    15,
    15,
    'INCLUIDO/ INCLUDES',
    "SIAN KA'AN",
    'Jakarta800'
  );
  await drawLegendItem(
    col2X + 206,
    SVG_GOC_BADGE,
    15,
    15,
    'INCLUIDO/ INCLUDES',
    'GRAND OASIS CANCUN',
    'Jakarta800'
  );
  await drawLegendItem(
    col2X + 324,
    SVG_PYRAMID_BADGE,
    15,
    15,
    'INCLUIDO/ INCLUDES',
    'THE PYRAMID CANCUN',
    'Jakarta800'
  );
  await drawLegendItem(
    col2X + 438,
    SVG_ADULTS_ONLY,
    15,
    15 * (10.12 / 10.47),
    'SOLO ADULTOS',
    'ADULTS ONLY',
    'Jakarta600'
  );

  // --- 2E. RIGHT BOTTOM DISCLAIMERS (Flush bottom baseline with left footnotes) ---
  let cur2eY = top2e + 5.5;
  doc.setFontSize(discFontPt);
  doc.setTextColor('#18181B');

  // Render sched & screens disclaimers with bold ES + semibold EN
  const renderBilingualLine = (es: string, en: string) => {
    const full = `${es} / ${en}`;
    const fullW = doc.getTextWidth(full);
    if (fullW <= gw(520)) {
      doc.setFont('Jakarta800', 'normal');
      doc.text(`${es} `, gx(col2X), gy(cur2eY));
      const slashX = col2X + doc.getTextWidth(`${es} `) / GRID_SCALE;
      doc.setFont('Jakarta600', 'normal');
      doc.text(`/ ${en}`, gx(slashX), gy(cur2eY));
      cur2eY += discLineH;
    } else {
      doc.setFont('Jakarta800', 'normal');
      const wrapped = doc.splitTextToSize(full, gw(520)) as string[];
      for (const l of wrapped) {
        doc.text(l, gx(col2X), gy(cur2eY));
        cur2eY += discLineH;
      }
    }
  };

  renderBilingualLine(fixedTexts.scheduleDisclaimerEs, fixedTexts.scheduleDisclaimerEn);
  renderBilingualLine(fixedTexts.screensDisclaimerEs, fixedTexts.screensDisclaimerEn);

  cur2eY += 3.5;
  doc.setFont('Jakarta700', 'normal');
  doc.setFontSize(discFontPt);
  for (const line of rainLines) {
    doc.text(line, gx(col2X), gy(cur2eY));
    cur2eY += discLineH;
  }

  // =========================================================================
  // PAGE 2: ENTERTAINMENT PROGRAM (LEFT 5.5x8.5 UNSHRUNK) + MAP & SYMBOLOGY (RIGHT)
  // =========================================================================
  doc.addPage('letter', 'landscape');

  const programSrc = entertainmentProgramUrl || DEFAULT_ENTERTAINMENT_PROGRAM_URL;
  const mapSrc = resortMapUrl || DEFAULT_RESORT_MAP_URL;

  // Left half = exact 139.7mm x 215.9mm (5.5 x 8.5 in), ZERO outer margin shrinkage!
  const progRotated = await loadImageRotated(programSrc, 90, {
    format: 'JPEG',
    quality: 0.9,
    maxLongEdgePx: 2550,
  });
  const leftHalfW = PAGE_W / 2; // 139.7 mm
  const leftHalfH = PAGE_H; // 215.9 mm
  const progScale = Math.min(leftHalfW / progRotated.width, leftHalfH / progRotated.height);
  const drawProgW = progRotated.width * progScale;
  const drawProgH = progRotated.height * progScale;
  const drawProgX = (leftHalfW - drawProgW) / 2;
  const drawProgY = (leftHalfH - drawProgH) / 2;
  doc.addImage(
    progRotated.dataUrl,
    'JPEG',
    drawProgX,
    drawProgY,
    drawProgW,
    drawProgH,
    undefined,
    'MEDIUM'
  );

  // Far-left vertical editable legend (CSS rotate(90deg) -> top-to-bottom -> angle: -90 in jsPDF)
  const p2FontPt = 7.65 * 0.75; // 5.74 pt (exact 1pt larger than Page 1 small print)
  const p2Line1Es = `${fixedTexts.scheduleDisclaimerEs} `;
  const p2Line1En = `/ ${fixedTexts.scheduleDisclaimerEn}.`;
  const p2Line2Es = `${fixedTexts.screensDisclaimerEs} `;
  const p2Line2En = `/ ${fixedTexts.screensDisclaimerEn}`;

  doc.setTextColor('#18181B');
  doc.setFontSize(p2FontPt);

  // Line 1 (slightly further right, x = 5.5mm) & Line 2 (further left, x = 3.0mm) reading top-to-bottom
  const drawTopToBottomBilingual = (xPosMm: number, esBold: string, enMedium: string) => {
    doc.setFont('Montserrat700', 'normal');
    const wEs = doc.getTextWidth(esBold);
    doc.setFont('Montserrat500', 'normal');
    const wEn = doc.getTextWidth(enMedium);
    const totalLen = wEs + wEn;
    const startY = (PAGE_H - totalLen) / 2;
    doc.setFont('Montserrat700', 'normal');
    doc.text(esBold, xPosMm, startY, { angle: -90, baseline: 'alphabetic' });
    doc.setFont('Montserrat500', 'normal');
    doc.text(enMedium, xPosMm, startY + wEs, { angle: -90, baseline: 'alphabetic' });
  };

  drawTopToBottomBilingual(5.6, p2Line1Es, p2Line1En);
  drawTopToBottomBilingual(3.1, p2Line2Es, p2Line2En);

  // Right half: Resort Map (rotated -90deg) + Vector Symbology directly below (far right)
  const rightPadL = 12 * PX_TO_MM;
  const rightPadR = 20 * PX_TO_MM;
  const rightPadY = 16 * PX_TO_MM;
  const rightStartX = PAGE_W / 2 + rightPadL;
  const rightEndX = PAGE_W - rightPadR;
  const rightAreaH = PAGE_H - rightPadY * 2;

  // Symbology block at far right (width = 760px scaled -> height 201.08mm)
  const symbH = 760 * PX_TO_MM;
  const symbW = symbH * (90.39 / 563.6);
  const symbX = rightEndX - symbW;
  const symbY = (PAGE_H - symbH) / 2;
  await drawPage2SymbologyMm(doc, symbX, symbY, symbW, symbH);

  // Resort map fills remaining box cleanly
  const mapGap = 8 * PX_TO_MM;
  const mapAvailW = symbX - mapGap - rightStartX;
  const mapAvailH = rightAreaH;
  const mapRotated = await loadImageRotated(mapSrc, -90, {
    format: 'JPEG',
    quality: 0.88,
    maxLongEdgePx: 2550,
  });
  const mapScale = Math.min(mapAvailW / mapRotated.width, mapAvailH / mapRotated.height);
  const drawMapW = mapRotated.width * mapScale;
  const drawMapH = mapRotated.height * mapScale;
  const drawMapX = rightStartX + (mapAvailW - drawMapW) / 2;
  const drawMapY = rightPadY + (mapAvailH - drawMapH) / 2;
  doc.addImage(
    mapRotated.dataUrl,
    'JPEG',
    drawMapX,
    drawMapY,
    drawMapW,
    drawMapH,
    undefined,
    'MEDIUM'
  );

  // Save final vector PDF
  const meta = parseGuideDateInfo(fixedTexts.validityText);
  const arrayBuffer = doc.output('arraybuffer');
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
  doc.save(meta.filename);

  return {
    blob,
    filename: meta.filename,
    yearFolder: meta.year,
  };
}
