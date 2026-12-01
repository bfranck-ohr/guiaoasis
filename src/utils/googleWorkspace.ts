import type { ConsumptionRow, FixedTexts } from '../types/guide';
import {
  parseFixedTextsMatrix,
  parseMasterMatrix,
  toFixedTextsMatrix,
  toInstructionsMatrix,
  toMasterSheetMatrix,
} from './sheetNormalizer';

export const TARGET_DRIVE_FOLDER_ID = '1L4uXCupMCkz6YDsdvaHk-fmStWdxPyw4';
export const TARGET_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1L4uXCupMCkz6YDsdvaHk-fmStWdxPyw4?usp=sharing';
export const BASE_SPREADSHEET_TITLE = 'BASE_MAESTRA_-_GUIA_DE_CONSUMO_GOC';

export interface DriveFileSummary {
  id: string;
  name: string;
  webViewLink: string;
  modifiedTime?: string;
}

export interface DrivePdfUploadResult {
  fileId: string;
  filename: string;
  webViewLink: string;
  yearFolder: string;
  yearFolderId: string;
  yearFolderUrl: string;
  folderCreated: boolean;
  overwritten: boolean;
}

export function getSpreadsheetEditUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function googleApiFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const resp = await fetch(url, { ...init, headers });

  if (!resp.ok) {
    let detail = '';
    try {
      const json = (await resp.json()) as { error?: { message?: string } };
      detail = json.error?.message || '';
    } catch {
      // ignore non-json body
    }
    if (resp.status === 401) {
      throw new Error(
        'Tu sesión de Google expiró o no tiene permisos suficientes. Vuelve a iniciar sesión con Google.'
      );
    }
    if (resp.status === 403) {
      throw new Error(
        `Sin permisos suficientes en Google Drive/Sheets${detail ? `: ${detail}` : ''}. Verifica que tu cuenta tenga acceso de edición a la carpeta.`
      );
    }
    if (resp.status === 404) {
      throw new Error(
        `Archivo o carpeta no encontrado en Google Drive/Sheets${detail ? `: ${detail}` : ''}.`
      );
    }
    throw new Error(detail || `Error de Google Workspace (HTTP ${resp.status})`);
  }

  return resp;
}

export async function findOrCreateYearFolder(
  accessToken: string,
  yearFolder: string,
  parentFolderId: string = TARGET_DRIVE_FOLDER_ID
): Promise<{ folderId: string; folderUrl: string; created: boolean }> {
  const safeYear = escapeDriveQueryValue(yearFolder.trim());
  const safeParent = escapeDriveQueryValue(parentFolderId.trim());
  const q = `'${safeParent}' in parents and name = '${safeYear}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;

  const searchUrl =
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}` +
    `&fields=files(id,name,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const searchResp = await googleApiFetch(searchUrl, accessToken);
  const searchJson = (await searchResp.json()) as {
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  };

  if (searchJson.files && searchJson.files.length > 0) {
    const existing = searchJson.files[0];
    return {
      folderId: existing.id,
      folderUrl:
        existing.webViewLink || `https://drive.google.com/drive/folders/${existing.id}`,
      created: false,
    };
  }

  const createResp = await googleApiFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: yearFolder.trim(),
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentFolderId.trim()],
      }),
    }
  );
  const createdFolder = (await createResp.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };
  return {
    folderId: createdFolder.id,
    folderUrl:
      createdFolder.webViewLink ||
      `https://drive.google.com/drive/folders/${createdFolder.id}`,
    created: true,
  };
}

export async function findFileInFolder(
  accessToken: string,
  folderId: string,
  filename: string
): Promise<DriveFileSummary | null> {
  const safeFolder = escapeDriveQueryValue(folderId);
  const safeName = escapeDriveQueryValue(filename);
  const q = `'${safeFolder}' in parents and name = '${safeName}' and trashed = false`;
  const url =
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}` +
    `&fields=files(id,name,webViewLink,modifiedTime)&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const resp = await googleApiFetch(url, accessToken);
  const data = (await resp.json()) as { files?: DriveFileSummary[] };
  if (!data.files || data.files.length === 0) return null;
  const f = data.files[0];
  return {
    id: f.id,
    name: f.name,
    webViewLink: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
    modifiedTime: f.modifiedTime,
  };
}

export async function uploadPdfToDriveFolder(
  accessToken: string,
  params: {
    blob: Blob;
    filename: string;
    yearFolder: string;
    parentFolderId?: string;
  }
): Promise<DrivePdfUploadResult> {
  const parentId = params.parentFolderId || TARGET_DRIVE_FOLDER_ID;
  const { folderId, folderUrl, created } = await findOrCreateYearFolder(
    accessToken,
    params.yearFolder,
    parentId
  );

  const existing = await findFileInFolder(accessToken, folderId, params.filename);

  const metadata = existing
    ? { name: params.filename, mimeType: 'application/pdf' }
    : { name: params.filename, parents: [folderId], mimeType: 'application/pdf' };

  const boundary = `oasis-pdf-boundary-${Date.now()}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/pdf\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const bodyBlob = new Blob([metadataPart, params.blob, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const uploadUrl = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true`;

  const uploadResp = await googleApiFetch(uploadUrl, accessToken, {
    method: existing ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: bodyBlob,
  });

  const uploaded = (await uploadResp.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };

  return {
    fileId: uploaded.id,
    filename: uploaded.name || params.filename,
    webViewLink:
      uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
    yearFolder: params.yearFolder,
    yearFolderId: folderId,
    yearFolderUrl: folderUrl,
    folderCreated: created,
    overwritten: Boolean(existing),
  };
}

export async function findBaseSpreadsheetsInDrive(
  accessToken: string
): Promise<DriveFileSummary[]> {
  const q = `mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
  const url =
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}` +
    `&orderBy=modifiedTime desc&pageSize=30` +
    `&fields=files(id,name,webViewLink,modifiedTime)&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const resp = await googleApiFetch(url, accessToken);
  const data = (await resp.json()) as { files?: DriveFileSummary[] };
  const files = (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    webViewLink: f.webViewLink || getSpreadsheetEditUrl(f.id),
    modifiedTime: f.modifiedTime,
  }));

  // Prioritize files matching BASE_MAESTRA / GUIA DE CONSUMO / GOC
  return files.sort((a, b) => {
    const score = (name: string) => {
      const up = name.toUpperCase();
      let s = 0;
      if (up.includes('BASE_MAESTRA') || up.includes('BASE MAESTRA')) s += 4;
      if (up.includes('GUIA') || up.includes('GUÍA')) s += 2;
      if (up.includes('GOC') || up.includes('CONSUMO')) s += 1;
      return s;
    };
    return score(b.name) - score(a.name);
  });
}

interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl?: string;
  properties?: { title?: string };
  sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
}

async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`;
  const resp = await googleApiFetch(url, accessToken);
  return (await resp.json()) as SpreadsheetMetadata;
}

export async function readBaseSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  currentFixed: FixedTexts
): Promise<{
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  items: ConsumptionRow[];
  fixedTexts: FixedTexts;
}> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const sheetTitles = (meta.sheets || [])
    .map((s) => s.properties?.title || '')
    .filter(Boolean);

  const masterTab =
    sheetTitles.find((t) => t.toLowerCase().includes('maestra')) ||
    sheetTitles.find(
      (t) => !t.toLowerCase().includes('instruc') && !t.toLowerCase().includes('texto')
    ) ||
    sheetTitles[0];

  if (!masterTab) {
    throw new Error('La hoja de Google Sheets no tiene pestañas legibles.');
  }

  const masterRangeUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`'${masterTab}'!A:X`)}`;
  const masterResp = await googleApiFetch(masterRangeUrl, accessToken);
  const masterJson = (await masterResp.json()) as { values?: unknown[][] };
  const items = parseMasterMatrix(masterJson.values || []);
  if (items.length === 0) {
    throw new Error(
      `La pestaña "${masterTab}" no contiene centros de consumo válidos en el formato Maestra (Columnas A-P).`
    );
  }

  let fixedTexts = currentFixed;
  const fixedTab = sheetTitles.find(
    (t) => t.toLowerCase().includes('texto') || t.toLowerCase().includes('fijo')
  );
  if (fixedTab) {
    try {
      const fixedUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`'${fixedTab}'!A:B`)}`;
      const fixedResp = await googleApiFetch(fixedUrl, accessToken);
      const fixedJson = (await fixedResp.json()) as { values?: unknown[][] };
      if (fixedJson.values && fixedJson.values.length > 0) {
        fixedTexts = parseFixedTextsMatrix(fixedJson.values, currentFixed);
      }
    } catch {
      // Keep current fixed texts if tab cannot be read
    }
  }

  return {
    spreadsheetId,
    title: meta.properties?.title || BASE_SPREADSHEET_TITLE,
    spreadsheetUrl: meta.spreadsheetUrl || getSpreadsheetEditUrl(spreadsheetId),
    items,
    fixedTexts,
  };
}

export async function createBaseSpreadsheetInDrive(
  accessToken: string,
  items: ConsumptionRow[],
  fixedTexts: FixedTexts,
  parentFolderId: string = TARGET_DRIVE_FOLDER_ID
): Promise<{
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
}> {
  const createResp = await googleApiFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        properties: { title: BASE_SPREADSHEET_TITLE },
        sheets: [
          { properties: { title: 'Instrucciones' } },
          { properties: { title: 'Maestra' } },
          { properties: { title: 'Textos fijos' } },
        ],
      }),
    }
  );
  const created = (await createResp.json()) as SpreadsheetMetadata;
  const spreadsheetId = created.spreadsheetId;

  // Populate initial content across all 3 sheets
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: "'Instrucciones'!A1", values: toInstructionsMatrix() },
          { range: "'Maestra'!A1", values: toMasterSheetMatrix(items) },
          { range: "'Textos fijos'!A1", values: toFixedTextsMatrix(fixedTexts) },
        ],
      }),
    }
  );

  // Best-effort move into target Drive folder if user has editor access to it
  if (parentFolderId) {
    try {
      const fileMetaResp = await googleApiFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          spreadsheetId
        )}?fields=parents&supportsAllDrives=true`,
        accessToken
      );
      const fileMeta = (await fileMetaResp.json()) as { parents?: string[] };
      const previousParents = (fileMeta.parents || []).join(',');
      await googleApiFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          spreadsheetId
        )}?addParents=${encodeURIComponent(parentFolderId)}${
          previousParents ? `&removeParents=${encodeURIComponent(previousParents)}` : ''
        }&supportsAllDrives=true`,
        accessToken,
        { method: 'PATCH' }
      );
    } catch {
      // Leave in My Drive root if target folder doesn't permit moving
    }
  }

  return {
    spreadsheetId,
    title: created.properties?.title || BASE_SPREADSHEET_TITLE,
    spreadsheetUrl: created.spreadsheetUrl || getSpreadsheetEditUrl(spreadsheetId),
  };
}

export async function overwriteBaseSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  items: ConsumptionRow[],
  fixedTexts: FixedTexts
): Promise<{
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  updatedAt: string;
}> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const existingTitles = new Set(
    (meta.sheets || []).map((s) => s.properties?.title || '').filter(Boolean)
  );

  const requiredTabs = ['Instrucciones', 'Maestra', 'Textos fijos'];
  const missingTabs = requiredTabs.filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
  }

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ranges: ["'Instrucciones'!A:Z", "'Maestra'!A:Z", "'Textos fijos'!A:Z"],
      }),
    }
  );

  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: "'Instrucciones'!A1", values: toInstructionsMatrix() },
          { range: "'Maestra'!A1", values: toMasterSheetMatrix(items) },
          { range: "'Textos fijos'!A1", values: toFixedTextsMatrix(fixedTexts) },
        ],
      }),
    }
  );

  return {
    spreadsheetId,
    title: meta.properties?.title || BASE_SPREADSHEET_TITLE,
    spreadsheetUrl: meta.spreadsheetUrl || getSpreadsheetEditUrl(spreadsheetId),
    updatedAt: new Date().toISOString(),
  };
}
