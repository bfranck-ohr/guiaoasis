import * as XLSX from 'xlsx';
import { ConsumptionRow, FixedTexts } from '../types/guide';
import {
  buildConsolidatedMasterMatrix,
  parseConsolidatedMasterMatrix,
  parseFixedTextsMatrix,
  parseMasterMatrix,
  toFixedTextsMatrix,
  toInstructionsMatrix,
  toMasterSheetMatrix,
} from './sheetNormalizer';

/**
 * Exports a complete Excel (.xlsx) workbook matching the Google Sheets structure:
 * 1. "Instrucciones"
 * 2. "Maestra" (Cols A..P + extended Beach Club tiers)
 * 3. "Horarios por Servicio" (Vista consolidada Desayuno | Comida | Cenas)
 * 4. "Textos fijos" (Cell B2 = vigencia)
 */
export function exportMasterWorkbookXlsx(
  items: ConsumptionRow[],
  fixedTexts: FixedTexts,
  filename = `BASE_MAESTRA_GUIA_DE_CONSUMO_${fixedTexts.validityText.replace(/\s+/g, '_')}.xlsx`
): void {
  const wb = XLSX.utils.book_new();

  const wsInstrucciones = XLSX.utils.aoa_to_sheet(toInstructionsMatrix());
  wsInstrucciones['!cols'] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Instrucciones');

  const wsMaestra = XLSX.utils.aoa_to_sheet(toMasterSheetMatrix(items));
  wsMaestra['!cols'] = [
    { wch: 16 }, // A Sección
    { wch: 22 }, // B Subsección
    { wch: 10 }, // C Mapa
    { wch: 28 }, // D Nombre
    { wch: 42 }, // E Subtítulo
    { wch: 20 }, // F Horario
    { wch: 16 }, // G Cierre
    { wch: 12 }, // H Reservación
    { wch: 12 }, // I 18+
    { wch: 10 }, // J *
    { wch: 18 }, // K GOC
    { wch: 18 }, // L Pyramid
    { wch: 14 }, // M SK
    { wch: 16 }, // N Icono
    { wch: 18 }, // O Activo
    { wch: 30 }, // P Nota temporal
  ];
  XLSX.utils.book_append_sheet(wb, wsMaestra, 'Maestra');

  const wsConsolidada = XLSX.utils.aoa_to_sheet(buildConsolidatedMasterMatrix(items));
  wsConsolidada['!cols'] = [
    { wch: 15 },
    { wch: 9 },
    { wch: 28 },
    { wch: 38 },
    { wch: 10 },
    { wch: 18 },
    { wch: 10 },
    { wch: 18 },
    { wch: 10 },
    { wch: 18 },
    { wch: 20 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsConsolidada, 'Horarios por Servicio');

  const wsTextos = XLSX.utils.aoa_to_sheet(toFixedTextsMatrix(fixedTexts));
  wsTextos['!cols'] = [{ wch: 34 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsTextos, 'Textos fijos');

  XLSX.writeFile(wb, filename);
}

/**
 * Exports "Maestra" sheet as UTF-8 CSV (with BOM for Excel/Google Sheets compatibility).
 */
export function exportMasterCsv(items: ConsumptionRow[], validityText: string): void {
  const ws = XLSX.utils.aoa_to_sheet(toMasterSheetMatrix(items));
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Maestra_Guia_Consumo_${validityText.replace(/\s+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Parses an uploaded .xlsx, .xls, .csv, or .tsv file into ConsumptionRow[] and optional FixedTexts.
 */
export async function parseSpreadsheetFile(
  file: File,
  currentFixed: FixedTexts
): Promise<{ items: ConsumptionRow[]; fixedTexts: FixedTexts; sheetNames: string[] }> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  // Locate "Maestra" sheet if multi-tab, or first sheet containing venue rows
  const masterSheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('maestra')) ||
    wb.SheetNames.find(
      (n) =>
        !n.toLowerCase().includes('instruc') &&
        !n.toLowerCase().includes('texto') &&
        !n.toLowerCase().includes('horarios por servicio')
    ) ||
    wb.SheetNames[0];

  const masterSheet = wb.Sheets[masterSheetName];
  const masterRows = XLSX.utils.sheet_to_json<unknown[]>(masterSheet, { header: 1, defval: '' });
  let items = parseMasterMatrix(masterRows);

  if (items.length === 0) {
    const consolidatedSheetName = wb.SheetNames.find((n) =>
      n.toLowerCase().includes('horarios por servicio')
    );
    if (consolidatedSheetName) {
      const consolidatedRows = XLSX.utils.sheet_to_json<unknown[]>(
        wb.Sheets[consolidatedSheetName],
        { header: 1, defval: '' }
      );
      items = parseConsolidatedMasterMatrix(consolidatedRows);
    }
  }

  let fixedTexts = currentFixed;
  const fixedSheetName = wb.SheetNames.find(
    (n) => n.toLowerCase().includes('texto') || n.toLowerCase().includes('fijo')
  );
  if (fixedSheetName) {
    const fixedRows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[fixedSheetName], {
      header: 1,
      defval: '',
    });
    fixedTexts = parseFixedTextsMatrix(fixedRows, currentFixed);
  }

  return { items, fixedTexts, sheetNames: wb.SheetNames };
}

/**
 * Parses clipboard TSV/CSV text pasted directly from Google Sheets.
 */
export function parseClipboardSpreadsheetText(rawText: string): ConsumptionRow[] {
  const wb = XLSX.read(rawText, { type: 'string' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, { header: 1, defval: '' });
  return parseMasterMatrix(matrix);
}

/**
 * Returns the ready-to-paste Google Apps Script code so any Google Sheet
 * can support 1-click bidirectional read & overwrite from this application.
 */
export function getGoogleAppsScriptSnippet(): string {
  return `// ============================================================================
// PUENTE BIDIRECCIONAL · GUÍA DE CONSUMO OASIS (GOOGLE APPS SCRIPT)
// 1. En tu Google Sheet, abre Extensiones -> Apps Script
// 2. Pega este código y haz clic en "Implementar" -> "Nueva implementación"
// 3. Tipo: "Aplicación web" | Ejecutar como: "Yo" | Acceso: "Cualquier persona"
// 4. Copia la URL generada y pégala en el panel de Sincronización de la App.
// ============================================================================

function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var maestra = ss.getSheetByName('Maestra') || ss.getSheets()[0];
  var textos = ss.getSheetByName('Textos fijos');

  var payload = {
    ok: true,
    masterRows: maestra ? maestra.getDataRange().getValues() : [],
    fixedRows: textos ? textos.getDataRange().getValues() : []
  };

  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (body.masterRows && body.masterRows.length > 0) {
    var maestra = ss.getSheetByName('Maestra') || ss.insertSheet('Maestra');
    maestra.clearContents();
    maestra.getRange(1, 1, body.masterRows.length, body.masterRows[0].length)
           .setValues(body.masterRows);
  }

  if (body.fixedRows && body.fixedRows.length > 0) {
    var textos = ss.getSheetByName('Textos fijos') || ss.insertSheet('Textos fijos');
    textos.clearContents();
    textos.getRange(1, 1, body.fixedRows.length, body.fixedRows[0].length)
          .setValues(body.fixedRows);
  }

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, updatedAt: new Date().toISOString() }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
}
