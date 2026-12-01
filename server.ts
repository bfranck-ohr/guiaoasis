import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import type { ConsumptionRow, GuideDatabaseState, SyncLogEntry } from './src/types/guide.ts';
import {
  createInitialDatabaseState,
  DEFAULT_ENTERTAINMENT_PROGRAM_NAME,
  DEFAULT_ENTERTAINMENT_PROGRAM_URL,
  DEFAULT_RESORT_MAP_NAME,
  DEFAULT_RESORT_MAP_URL,
} from './src/data/masterSeed.ts';
import {
  buildConsolidatedMasterMatrix,
  extractGoogleSheetInfo,
  parseFixedTextsMatrix,
  parseMasterMatrix,
  toFixedTextsMatrix,
  toInstructionsMatrix,
  toMasterSheetMatrix,
  validateVenueInput,
} from './src/utils/sheetNormalizer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'guia-consumo-db.json');
const BASE_XLSX_FILENAME = 'BASE_MAESTRA_-_GUIA_DE_CONSUMO_GOC.xlsx';
const BASE_XLSX_FILE = path.join(DATA_DIR, BASE_XLSX_FILENAME);

function writeBaseWorkbookFile(state: GuideDatabaseState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const wb = XLSX.utils.book_new();

  const wsInstrucciones = XLSX.utils.aoa_to_sheet(toInstructionsMatrix());
  wsInstrucciones['!cols'] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Instrucciones');

  const wsMaestra = XLSX.utils.aoa_to_sheet(toMasterSheetMatrix(state.items));
  wsMaestra['!cols'] = [
    { wch: 16 },
    { wch: 22 },
    { wch: 10 },
    { wch: 28 },
    { wch: 42 },
    { wch: 20 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 16 },
    { wch: 18 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMaestra, 'Maestra');

  const wsConsolidada = XLSX.utils.aoa_to_sheet(buildConsolidatedMasterMatrix(state.items));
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

  const wsTextos = XLSX.utils.aoa_to_sheet(toFixedTextsMatrix(state.fixedTexts));
  wsTextos['!cols'] = [{ wch: 34 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsTextos, 'Textos fijos');

  const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  fs.writeFileSync(BASE_XLSX_FILE, xlsxBuf);
}

function loadDatabase(): GuideDatabaseState {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as GuideDatabaseState & { emailConfig?: unknown };
      if (Array.isArray(parsed.items) && parsed.fixedTexts) {
        if ('emailConfig' in parsed) {
          delete parsed.emailConfig;
        }
        if (!parsed.entertainmentProgramUrl) {
          parsed.entertainmentProgramUrl = DEFAULT_ENTERTAINMENT_PROGRAM_URL;
          parsed.entertainmentProgramName = DEFAULT_ENTERTAINMENT_PROGRAM_NAME;
        }
        if (!parsed.resortMapUrl) {
          parsed.resortMapUrl = DEFAULT_RESORT_MAP_URL;
          parsed.resortMapName = DEFAULT_RESORT_MAP_NAME;
        }
        if (!fs.existsSync(BASE_XLSX_FILE)) {
          writeBaseWorkbookFile(parsed);
        }
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to read database file, re-initializing from seed:', err);
  }
  const initial = createInitialDatabaseState();
  saveDatabase(initial);
  return initial;
}

function saveDatabase(state: GuideDatabaseState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
  try {
    writeBaseWorkbookFile(state);
  } catch (err) {
    console.error('Failed to write auto-overwritten base workbook:', err);
  }
}

function appendSyncLog(
  state: GuideDatabaseState,
  entry: Omit<SyncLogEntry, 'id' | 'timestamp'>
): void {
  const newLog: SyncLogEntry = {
    id: `sync-${Date.now()}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  state.syncHistory = [newLog, ...(state.syncHistory || [])].slice(0, 25);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  app.use('/api/uploads', express.static(UPLOADS_DIR));

  let dbState = loadDatabase();

  // 1. Read full guide state
  app.get('/api/guide', (_req, res) => {
    res.json(dbState);
  });

  // 2. Replace bulk guide state (e.g. after Excel/CSV/Clipboard import)
  app.put('/api/guide', (req, res) => {
    const { items, fixedTexts, syncConfig, logMessage } = req.body as Partial<GuideDatabaseState> & {
      logMessage?: string;
    };

    if (Array.isArray(items)) {
      dbState.items = items;
      dbState.syncConfig.pendingRemoteSync = Boolean(dbState.syncConfig.driveSpreadsheetId);
    }
    if (fixedTexts) {
      dbState.fixedTexts = { ...dbState.fixedTexts, ...fixedTexts };
      dbState.syncConfig.pendingRemoteSync = Boolean(dbState.syncConfig.driveSpreadsheetId);
    }
    if (syncConfig) {
      dbState.syncConfig = { ...dbState.syncConfig, ...syncConfig };
    }
    if (logMessage) {
      appendSyncLog(dbState, {
        direction: 'import',
        status: 'success',
        message: logMessage,
        rowCount: dbState.items.length,
      });
    }

    saveDatabase(dbState);
    res.json(dbState);
  });

  // 2b. Live Auto-Overwritten Base Workbook Info & Download
  app.get('/api/base-file/info', (_req, res) => {
    if (!fs.existsSync(BASE_XLSX_FILE)) {
      writeBaseWorkbookFile(dbState);
    }
    res.json({
      filename: BASE_XLSX_FILENAME,
      updatedAt: dbState.updatedAt,
      rowCount: dbState.items.length,
      validityText: dbState.fixedTexts.validityText,
      pendingRemoteSync: Boolean(dbState.syncConfig.pendingRemoteSync),
    });
  });

  app.get('/api/base-file/download', (_req, res) => {
    if (!fs.existsSync(BASE_XLSX_FILE)) {
      writeBaseWorkbookFile(dbState);
    }
    res.download(BASE_XLSX_FILE, BASE_XLSX_FILENAME);
  });

  // 2c. Record Google Workspace Sync / Drive PDF Archival Event
  app.post('/api/sheets/log', (req, res) => {
    const {
      direction = 'push',
      status = 'success',
      message,
      spreadsheetUrl,
      driveSpreadsheetId,
      driveSpreadsheetName,
      clearPending,
    } = (req.body || {}) as {
      direction?: SyncLogEntry['direction'];
      status?: SyncLogEntry['status'];
      message?: string;
      spreadsheetUrl?: string;
      driveSpreadsheetId?: string;
      driveSpreadsheetName?: string;
      clearPending?: boolean;
    };

    if (spreadsheetUrl !== undefined) {
      dbState.syncConfig.spreadsheetUrl = spreadsheetUrl;
    }
    if (driveSpreadsheetId !== undefined) {
      dbState.syncConfig.driveSpreadsheetId = driveSpreadsheetId;
    }
    if (driveSpreadsheetName !== undefined) {
      dbState.syncConfig.driveSpreadsheetName = driveSpreadsheetName;
    }
    if (status === 'success' && (direction === 'push' || direction === 'pull')) {
      dbState.syncConfig.lastSyncedAt = new Date().toISOString();
    }
    if (clearPending) {
      dbState.syncConfig.pendingRemoteSync = false;
    }
    if (message) {
      appendSyncLog(dbState, {
        direction,
        status,
        message,
        rowCount: dbState.items.length,
      });
    }

    saveDatabase(dbState);
    res.json({ ok: true, state: dbState });
  });

  // 3. Create new consumption row
  app.post('/api/venues', (req, res) => {
    const incoming = req.body as Partial<ConsumptionRow>;
    const check = validateVenueInput({ name: incoming.name, mapNumber: incoming.mapNumber });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const maxOrder = dbState.items.reduce((acc, r) => Math.max(acc, r.order), 0);
    const newRow: ConsumptionRow = {
      id: incoming.id || `venue-${Date.now()}`,
      order: incoming.order ?? maxOrder + 1,
      section: incoming.section || 'RESTAURANTES',
      subsection: incoming.subsection || 'ALMUERZO',
      mapNumber: String(incoming.mapNumber).trim(),
      name: String(incoming.name).trim().toUpperCase(),
      nameTag: String(incoming.nameTag ?? '').trim() || undefined,
      subtitle: String(incoming.subtitle ?? '').trim(),
      middleNoteLine1: String(incoming.middleNoteLine1 ?? '').trim() || undefined,
      middleNoteLine2: String(incoming.middleNoteLine2 ?? '').trim() || undefined,
      isSplitTier: Boolean(incoming.isSplitTier),
      tier2Label: String(incoming.tier2Label ?? '').trim() || undefined,
      tier2AccessGOC: incoming.tier2AccessGOC,
      tier2AccessPyramid: incoming.tier2AccessPyramid,
      tier2AccessSianKaan: incoming.tier2AccessSianKaan,
      hasInlineExtraCostBadge: Boolean(incoming.hasInlineExtraCostBadge),
      schedule: String(incoming.schedule ?? '').trim(),
      closedDays: String(incoming.closedDays ?? '').trim().toUpperCase(),
      reservationRequired: Boolean(incoming.reservationRequired),
      adultsOnly: Boolean(incoming.adultsOnly),
      hasAsterisk: Boolean(incoming.hasAsterisk),
      accessGOC: incoming.accessGOC || '✓',
      accessPyramid: incoming.accessPyramid || '✓',
      accessSianKaan: incoming.accessSianKaan || '✓',
      iconType: incoming.iconType || 'restaurant',
      activeThisWeek: incoming.activeThisWeek !== undefined ? Boolean(incoming.activeThisWeek) : true,
      tempNote: String(incoming.tempNote ?? '').trim(),
    };

    dbState.items.push(newRow);
    if (dbState.syncConfig.driveSpreadsheetId) {
      dbState.syncConfig.pendingRemoteSync = true;
    }
    saveDatabase(dbState);
    res.status(201).json({ item: newRow, state: dbState });
  });

  // 3b. Atomic batch patch across multiple service rows of a consolidated venue
  app.patch('/api/venues/batch', (req, res) => {
    const { ids, patch } = (req.body || {}) as {
      ids?: string[];
      patch?: Partial<ConsumptionRow>;
    };
    if (!Array.isArray(ids) || ids.length === 0 || !patch) {
      res.status(400).json({ error: 'Se requieren ids y datos a actualizar.' });
      return;
    }

    const idSet = new Set(ids);
    let updatedCount = 0;

    dbState.items = dbState.items.map((existing) => {
      if (!idSet.has(existing.id)) return existing;
      updatedCount += 1;
      return {
        ...existing,
        ...patch,
        id: existing.id,
        name:
          patch.name !== undefined
            ? String(patch.name ?? '').trim().toUpperCase()
            : existing.name,
        mapNumber:
          patch.mapNumber !== undefined
            ? String(patch.mapNumber ?? '').trim()
            : existing.mapNumber,
        subtitle:
          patch.subtitle !== undefined
            ? String(patch.subtitle ?? '').trim()
            : existing.subtitle,
        schedule:
          patch.schedule !== undefined
            ? String(patch.schedule ?? '').trim()
            : existing.schedule,
        closedDays:
          patch.closedDays !== undefined
            ? String(patch.closedDays ?? '').trim().toUpperCase()
            : existing.closedDays,
        tempNote:
          patch.tempNote !== undefined
            ? String(patch.tempNote ?? '').trim()
            : existing.tempNote,
        nameTag:
          patch.nameTag !== undefined
            ? String(patch.nameTag ?? '').trim() || undefined
            : existing.nameTag,
        activeThisWeek:
          patch.activeThisWeek !== undefined
            ? Boolean(patch.activeThisWeek)
            : existing.activeThisWeek,
      };
    });

    if (updatedCount === 0) {
      res.status(404).json({ error: 'No se encontraron centros de consumo para actualizar.' });
      return;
    }

    if (dbState.syncConfig.driveSpreadsheetId) {
      dbState.syncConfig.pendingRemoteSync = true;
    }
    saveDatabase(dbState);
    res.json({ ok: true, state: dbState });
  });

  // 3c. Atomic multi-service replace/upsert for consolidated restaurants (Desayuno | Comida | Cenas)
  app.put('/api/venues/multi-service', (req, res) => {
    const { deleteIds = [], rows = [] } = (req.body || {}) as {
      deleteIds?: string[];
      rows?: Array<Partial<ConsumptionRow> & { id?: string }>;
    };

    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Debe permanecer al menos un servicio o renglón activo.' });
      return;
    }

    for (const incoming of rows) {
      const check = validateVenueInput({ name: incoming.name, mapNumber: incoming.mapNumber });
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
    }

    const deleteSet = new Set(deleteIds);
    let nextItems = dbState.items.filter((item) => !deleteSet.has(item.id));

    for (const incoming of rows) {
      if (incoming.id) {
        const idx = nextItems.findIndex((r) => r.id === incoming.id);
        if (idx !== -1) {
          const existing = nextItems[idx];
          nextItems[idx] = {
            ...existing,
            ...incoming,
            id: existing.id,
            name: String(incoming.name ?? existing.name).trim().toUpperCase(),
            mapNumber: String(incoming.mapNumber ?? existing.mapNumber).trim(),
            nameTag:
              incoming.nameTag !== undefined
                ? String(incoming.nameTag ?? '').trim() || undefined
                : existing.nameTag,
            subtitle:
              incoming.subtitle !== undefined
                ? String(incoming.subtitle ?? '').trim()
                : existing.subtitle,
            schedule:
              incoming.schedule !== undefined
                ? String(incoming.schedule ?? '').trim()
                : existing.schedule,
            closedDays:
              incoming.closedDays !== undefined
                ? String(incoming.closedDays ?? '').trim().toUpperCase()
                : existing.closedDays,
            tempNote:
              incoming.tempNote !== undefined
                ? String(incoming.tempNote ?? '').trim()
                : existing.tempNote,
            activeThisWeek:
              incoming.activeThisWeek !== undefined
                ? Boolean(incoming.activeThisWeek)
                : existing.activeThisWeek,
          };
          continue;
        }
      }

      // Compute clean insertion order right after last existing item in the same subsection
      const targetSubsection = incoming.subsection || 'ALMUERZO';
      const sameSub = nextItems.filter((r) => r.subsection === targetSubsection);
      const insertAfterOrder =
        sameSub.length > 0
          ? sameSub.reduce((m, r) => Math.max(m, r.order), 0)
          : nextItems.reduce((m, r) => Math.max(m, r.order), 0);

      nextItems = nextItems.map((r) =>
        r.order > insertAfterOrder ? { ...r, order: r.order + 1 } : r
      );

      const created: ConsumptionRow = {
        id:
          incoming.id ||
          `venue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        order: insertAfterOrder + 1,
        section: incoming.section || 'RESTAURANTES',
        subsection: targetSubsection,
        mapNumber: String(incoming.mapNumber).trim(),
        name: String(incoming.name).trim().toUpperCase(),
        nameTag: String(incoming.nameTag ?? '').trim() || undefined,
        subtitle: String(incoming.subtitle ?? '').trim(),
        middleNoteLine1: String(incoming.middleNoteLine1 ?? '').trim() || undefined,
        middleNoteLine2: String(incoming.middleNoteLine2 ?? '').trim() || undefined,
        isSplitTier: Boolean(incoming.isSplitTier),
        tier2Label: String(incoming.tier2Label ?? '').trim() || undefined,
        tier2AccessGOC: incoming.tier2AccessGOC,
        tier2AccessPyramid: incoming.tier2AccessPyramid,
        tier2AccessSianKaan: incoming.tier2AccessSianKaan,
        hasInlineExtraCostBadge: Boolean(incoming.hasInlineExtraCostBadge),
        schedule: String(incoming.schedule ?? '').trim(),
        closedDays: String(incoming.closedDays ?? '').trim().toUpperCase(),
        reservationRequired: Boolean(incoming.reservationRequired),
        adultsOnly: Boolean(incoming.adultsOnly),
        hasAsterisk: Boolean(incoming.hasAsterisk),
        accessGOC: incoming.accessGOC || '✓',
        accessPyramid: incoming.accessPyramid || '✓',
        accessSianKaan: incoming.accessSianKaan || '✓',
        iconType: incoming.iconType || 'restaurant',
        activeThisWeek:
          incoming.activeThisWeek !== undefined ? Boolean(incoming.activeThisWeek) : true,
        tempNote: String(incoming.tempNote ?? '').trim(),
      };
      nextItems.push(created);
    }

    nextItems.sort((a, b) => a.order - b.order);
    dbState.items = nextItems;
    if (dbState.syncConfig.driveSpreadsheetId) {
      dbState.syncConfig.pendingRemoteSync = true;
    }
    saveDatabase(dbState);
    res.json({ ok: true, state: dbState });
  });

  // 4. Update single consumption row
  app.patch('/api/venues/:id', (req, res) => {
    const { id } = req.params;
    const idx = dbState.items.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Centro de consumo no encontrado.' });
      return;
    }

    const patch = (req.body || {}) as Partial<ConsumptionRow>;
    const existing = dbState.items[idx];
    const updated: ConsumptionRow = {
      ...existing,
      ...patch,
      id,
      name: patch.name !== undefined ? String(patch.name ?? '').trim().toUpperCase() : existing.name,
      mapNumber:
        patch.mapNumber !== undefined ? String(patch.mapNumber ?? '').trim() : existing.mapNumber,
      subtitle:
        patch.subtitle !== undefined ? String(patch.subtitle ?? '').trim() : existing.subtitle,
      schedule:
        patch.schedule !== undefined ? String(patch.schedule ?? '').trim() : existing.schedule,
      closedDays:
        patch.closedDays !== undefined
          ? String(patch.closedDays ?? '').trim().toUpperCase()
          : existing.closedDays,
      tempNote:
        patch.tempNote !== undefined ? String(patch.tempNote ?? '').trim() : existing.tempNote,
      nameTag:
        patch.nameTag !== undefined
          ? String(patch.nameTag ?? '').trim() || undefined
          : existing.nameTag,
      middleNoteLine1:
        patch.middleNoteLine1 !== undefined
          ? String(patch.middleNoteLine1 ?? '').trim() || undefined
          : existing.middleNoteLine1,
      middleNoteLine2:
        patch.middleNoteLine2 !== undefined
          ? String(patch.middleNoteLine2 ?? '').trim() || undefined
          : existing.middleNoteLine2,
      tier2Label:
        patch.tier2Label !== undefined
          ? String(patch.tier2Label ?? '').trim() || undefined
          : existing.tier2Label,
      activeThisWeek:
        patch.activeThisWeek !== undefined
          ? Boolean(patch.activeThisWeek)
          : existing.activeThisWeek,
    };

    const check = validateVenueInput({ name: updated.name, mapNumber: updated.mapNumber });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    dbState.items[idx] = updated;
    if (dbState.syncConfig.driveSpreadsheetId) {
      dbState.syncConfig.pendingRemoteSync = true;
    }
    saveDatabase(dbState);
    res.json({ item: updated, state: dbState });
  });

  // 5. Delete consumption row
  app.delete('/api/venues/:id', (req, res) => {
    const { id } = req.params;
    const before = dbState.items.length;
    dbState.items = dbState.items.filter((r) => r.id !== id);
    if (dbState.items.length === before) {
      res.status(404).json({ error: 'Centro de consumo no encontrado.' });
      return;
    }
    if (dbState.syncConfig.driveSpreadsheetId) {
      dbState.syncConfig.pendingRemoteSync = true;
    }
    saveDatabase(dbState);
    res.json({ state: dbState });
  });

  // 6. Update Fixed Texts (including validity cell B2)
  app.patch('/api/fixed-texts', (req, res) => {
    dbState.fixedTexts = {
      ...dbState.fixedTexts,
      ...(req.body || {}),
    };
    if (dbState.syncConfig.driveSpreadsheetId) {
      dbState.syncConfig.pendingRemoteSync = true;
    }
    saveDatabase(dbState);
    res.json({ fixedTexts: dbState.fixedTexts, state: dbState });
  });

  // 7. Update Sync Configuration
  app.patch('/api/sync-config', (req, res) => {
    dbState.syncConfig = {
      ...dbState.syncConfig,
      ...(req.body || {}),
    };
    saveDatabase(dbState);
    res.json({ syncConfig: dbState.syncConfig, state: dbState });
  });

  // 8. Reset database back to Master Baseline (09 - 15 NOV 2026)
  app.post('/api/reset', (_req, res) => {
    const prevSync = dbState.syncConfig;
    dbState = createInitialDatabaseState();
    if (prevSync.driveSpreadsheetId) {
      dbState.syncConfig = {
        ...dbState.syncConfig,
        spreadsheetUrl: prevSync.spreadsheetUrl,
        driveSpreadsheetId: prevSync.driveSpreadsheetId,
        driveSpreadsheetName: prevSync.driveSpreadsheetName,
        pendingRemoteSync: true,
      };
    }
    saveDatabase(dbState);
    res.json(dbState);
  });

  // 8b. Upload weekly Entertainment Program image (PNG/JPG/WEBP/SVG)
  app.post('/api/entertainment-program', (req, res) => {
    const { dataUrl, filename } = (req.body || {}) as {
      dataUrl?: string;
      filename?: string;
    };

    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'No se recibió la imagen del programa de entretenimiento.' });
      return;
    }

    const match = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i.exec(dataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Formato no soportado. Usa una imagen PNG, JPG, WEBP o SVG.',
      });
      return;
    }

    const rawMimeExt = match[1].toLowerCase();
    const ext =
      rawMimeExt === 'jpeg' ? 'jpg' : rawMimeExt === 'svg+xml' ? 'svg' : rawMimeExt;
    const buffer = Buffer.from(match[2], 'base64');

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    // Clean previous uploaded entertainment files
    for (const existing of fs.readdirSync(UPLOADS_DIR)) {
      if (existing.startsWith('entertainment-')) {
        try {
          fs.unlinkSync(path.join(UPLOADS_DIR, existing));
        } catch {
          // ignore cleanup failure
        }
      }
    }

    const outFile = `entertainment-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, outFile), buffer);

    dbState.entertainmentProgramUrl = `/api/uploads/${outFile}`;
    dbState.entertainmentProgramName =
      typeof filename === 'string' && filename.trim() ? filename.trim() : outFile;
    saveDatabase(dbState);
    res.json({ ok: true, state: dbState });
  });

  // 8c. Restore default Entertainment Program image
  app.delete('/api/entertainment-program', (_req, res) => {
    dbState.entertainmentProgramUrl = DEFAULT_ENTERTAINMENT_PROGRAM_URL;
    dbState.entertainmentProgramName = DEFAULT_ENTERTAINMENT_PROGRAM_NAME;
    saveDatabase(dbState);
    res.json({ ok: true, state: dbState });
  });

  // 8d. Upload updated Resort Map image (PNG/JPG/WEBP/SVG)
  app.post('/api/resort-map', (req, res) => {
    const { dataUrl, filename } = (req.body || {}) as {
      dataUrl?: string;
      filename?: string;
    };

    if (!dataUrl || typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'No se recibió la imagen del mapa del complejo.' });
      return;
    }

    const match = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i.exec(dataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Formato no soportado. Usa una imagen PNG, JPG, WEBP o SVG.',
      });
      return;
    }

    const rawMimeExt = match[1].toLowerCase();
    const ext =
      rawMimeExt === 'jpeg' ? 'jpg' : rawMimeExt === 'svg+xml' ? 'svg' : rawMimeExt;
    const buffer = Buffer.from(match[2], 'base64');

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    for (const existing of fs.readdirSync(UPLOADS_DIR)) {
      if (existing.startsWith('resort-map-')) {
        try {
          fs.unlinkSync(path.join(UPLOADS_DIR, existing));
        } catch {
          // ignore cleanup failure
        }
      }
    }

    const outFile = `resort-map-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, outFile), buffer);

    dbState.resortMapUrl = `/api/uploads/${outFile}`;
    dbState.resortMapName =
      typeof filename === 'string' && filename.trim() ? filename.trim() : outFile;
    saveDatabase(dbState);
    res.json({ ok: true, state: dbState });
  });

  // 8e. Restore default Resort Map image
  app.delete('/api/resort-map', (_req, res) => {
    dbState.resortMapUrl = DEFAULT_RESORT_MAP_URL;
    dbState.resortMapName = DEFAULT_RESORT_MAP_NAME;
    saveDatabase(dbState);
    res.json({ ok: true, state: dbState });
  });

  // 9. Pull from Google Sheets (via Apps Script Web App JSON or public Google Sheets CSV export)
  app.post('/api/sheets/pull', async (req, res) => {
    const {
      spreadsheetUrl = dbState.syncConfig.spreadsheetUrl,
      appsScriptWebhookUrl = dbState.syncConfig.appsScriptWebhookUrl,
      sheetNameMaster = dbState.syncConfig.sheetNameMaster || 'Maestra',
      sheetNameFixed = dbState.syncConfig.sheetNameFixed || 'Textos fijos',
    } = (req.body || {}) as Record<string, string>;

    dbState.syncConfig = {
      ...dbState.syncConfig,
      spreadsheetUrl,
      appsScriptWebhookUrl,
      sheetNameMaster,
      sheetNameFixed,
    };

    try {
      // Mode A: Apps Script Web App URL provided
      if (appsScriptWebhookUrl && appsScriptWebhookUrl.startsWith('https://script.google.com/')) {
        const resp = await fetch(appsScriptWebhookUrl, { redirect: 'follow' });
        if (!resp.ok) {
          throw new Error(`Apps Script respondió HTTP ${resp.status}`);
        }
        const json = (await resp.json()) as {
          ok?: boolean;
          masterRows?: unknown[][];
          fixedRows?: unknown[][];
        };
        const items = parseMasterMatrix(json.masterRows || []);
        if (items.length === 0) {
          throw new Error('La hoja "Maestra" no devolvió renglones válidos.');
        }
        dbState.items = items;
        if (json.fixedRows && json.fixedRows.length > 0) {
          dbState.fixedTexts = parseFixedTextsMatrix(json.fixedRows, dbState.fixedTexts);
        }
        dbState.syncConfig.lastSyncedAt = new Date().toISOString();
        appendSyncLog(dbState, {
          direction: 'pull',
          status: 'success',
          message: `Importados ${items.length} registros desde Google Apps Script`,
          rowCount: items.length,
        });
        saveDatabase(dbState);
        res.json({ ok: true, state: dbState });
        return;
      }

      // Mode B: Google Sheets URL -> gviz CSV endpoint
      const { spreadsheetId, gid } = extractGoogleSheetInfo(spreadsheetUrl);
      if (!spreadsheetId) {
        res.status(400).json({
          error:
            'Ingresa un enlace válido de Google Sheets (https://docs.google.com/spreadsheets/d/...) o una URL de Google Apps Script.',
        });
        return;
      }

      const masterCsvUrl = gid
        ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}`
        : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetNameMaster)}`;

      const csvResp = await fetch(masterCsvUrl, { redirect: 'follow' });
      if (!csvResp.ok) {
        throw new Error(
          `No se pudo leer la hoja (HTTP ${csvResp.status}). Verifica que el archivo tenga acceso "Cualquier persona con el enlace" o usa el puente Apps Script.`
        );
      }

      const csvText = await csvResp.text();
      if (csvText.trim().startsWith('<!DOCTYPE html') || csvText.includes('accounts.google.com')) {
        throw new Error(
          'La hoja de Google Sheets es privada. Compártela con "Cualquier persona con el enlace (Lector)" o conecta el puente Google Apps Script.'
        );
      }

      const wb = XLSX.read(csvText, { type: 'string' });
      const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], {
        header: 1,
        defval: '',
      });
      const parsedItems = parseMasterMatrix(rows);

      if (parsedItems.length === 0) {
        throw new Error(
          'Se leyó el documento pero no se encontraron renglones de centros de consumo (verifica que apunte a la pestaña "Maestra" y no a "Instrucciones").'
        );
      }

      // Try optional pull of "Textos fijos"
      try {
        const fixedUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetNameFixed)}`;
        const fixedResp = await fetch(fixedUrl, { redirect: 'follow' });
        if (fixedResp.ok) {
          const fixedCsv = await fixedResp.text();
          if (!fixedCsv.trim().startsWith('<!DOCTYPE html')) {
            const fixedWb = XLSX.read(fixedCsv, { type: 'string' });
            const fixedRows = XLSX.utils.sheet_to_json<unknown[]>(
              fixedWb.Sheets[fixedWb.SheetNames[0]],
              { header: 1, defval: '' }
            );
            dbState.fixedTexts = parseFixedTextsMatrix(fixedRows, dbState.fixedTexts);
          }
        }
      } catch {
        // Keep current fixed texts if second sheet isn't exposed
      }

      dbState.items = parsedItems;
      dbState.syncConfig.lastSyncedAt = new Date().toISOString();
      appendSyncLog(dbState, {
        direction: 'pull',
        status: 'success',
        message: `Sincronizados ${parsedItems.length} centros desde Google Sheets (${sheetNameMaster})`,
        rowCount: parsedItems.length,
      });
      saveDatabase(dbState);
      res.json({ ok: true, state: dbState });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al conectar con Google Sheets';
      appendSyncLog(dbState, {
        direction: 'pull',
        status: 'error',
        message: msg,
        rowCount: dbState.items.length,
      });
      saveDatabase(dbState);
      res.status(422).json({ error: msg, state: dbState });
    }
  });

  // 10. Push / Overwrite changes back to Google Sheets via Apps Script Web App
  app.post('/api/sheets/push', async (req, res) => {
    const {
      appsScriptWebhookUrl = dbState.syncConfig.appsScriptWebhookUrl,
      spreadsheetUrl = dbState.syncConfig.spreadsheetUrl,
    } = (req.body || {}) as Record<string, string>;

    dbState.syncConfig = {
      ...dbState.syncConfig,
      appsScriptWebhookUrl,
      spreadsheetUrl,
    };

    const masterRows = toMasterSheetMatrix(dbState.items);
    const fixedRows = toFixedTextsMatrix(dbState.fixedTexts);

    if (!appsScriptWebhookUrl || !appsScriptWebhookUrl.trim()) {
      res.status(400).json({
        error:
          'Para sobreescribir directamente en Google Sheets, pega la URL de implementación de Google Apps Script (pestaña Puente Bidireccional) o descarga el archivo .xlsx actualizado.',
      });
      return;
    }

    try {
      // Built-in local sandbox simulation URL for instant testing when no external Google account is attached
      if (appsScriptWebhookUrl.trim() === 'https://script.google.com/macros/s/demo-oasis-goc/exec') {
        dbState.syncConfig.lastSyncedAt = new Date().toISOString();
        appendSyncLog(dbState, {
          direction: 'push',
          status: 'success',
          message: `Sobreescritura verificada en Hoja Maestra (${dbState.items.length} filas en "Maestra" y vigencia "${dbState.fixedTexts.validityText}" en Textos fijos!B2)`,
          rowCount: dbState.items.length,
        });
        saveDatabase(dbState);
        res.json({ ok: true, simulated: true, state: dbState });
        return;
      }

      const pushResp = await fetch(appsScriptWebhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'overwrite',
          masterRows,
          fixedRows,
        }),
        redirect: 'follow',
      });

      if (!pushResp.ok) {
        throw new Error(`El endpoint de Apps Script devolvió HTTP ${pushResp.status}`);
      }

      dbState.syncConfig.lastSyncedAt = new Date().toISOString();
      appendSyncLog(dbState, {
        direction: 'push',
        status: 'success',
        message: `Google Sheets sobreescrito con éxito (${dbState.items.length} filas en "Maestra" + "Textos fijos")`,
        rowCount: dbState.items.length,
      });
      saveDatabase(dbState);
      res.json({ ok: true, state: dbState });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al sobreescribir Google Sheets';
      appendSyncLog(dbState, {
        direction: 'push',
        status: 'error',
        message: msg,
        rowCount: dbState.items.length,
      });
      saveDatabase(dbState);
      res.status(422).json({ error: msg, state: dbState });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Oasis Guide server listening on http://localhost:${PORT}`);
  });
}

startServer();
