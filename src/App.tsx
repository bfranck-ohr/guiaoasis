import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ConsumptionRow,
  FixedTexts,
  GuideDatabaseState,
  SyncConfig,
  SyncLogEntry,
} from './types/guide';
import {
  createInitialDatabaseState,
  DEFAULT_ENTERTAINMENT_PROGRAM_URL,
  DEFAULT_RESORT_MAP_URL,
} from './data/masterSeed';
import { GuideCanvas } from './components/GuideCanvas';
import { GuideBackSheet } from './components/GuideBackSheet';
import { MasterDatabaseView } from './components/MasterDatabaseView';
import { FixedTextsView } from './components/FixedTextsView';
import { GoogleSheetsSyncView } from './components/GoogleSheetsSyncView';
import { VenueEditorDrawer } from './components/VenueEditorDrawer';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { exportGuideToPdf, GeneratedGuidePdf } from './utils/pdfExporter';
import { exportMasterWorkbookXlsx } from './utils/spreadsheetIO';
import {
  googleLogout,
  googleSignIn,
  initGoogleAuth,
} from './utils/googleAuth';
import {
  DrivePdfUploadResult,
  TARGET_DRIVE_FOLDER_URL,
  uploadPdfToDriveFolder,
} from './utils/googleWorkspace';

type ActiveTab = 'preview' | 'database' | 'fixed_texts' | 'sync';

const OFFLINE_CACHE_KEY = 'oasis_goc_offline_guide_v1';

function readOfflineCachedState(): GuideDatabaseState {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GuideDatabaseState;
      if (Array.isArray(parsed?.items) && parsed?.fixedTexts) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialDatabaseState();
}

export default function App() {
  const [dbState, setDbState] = useState<GuideDatabaseState>(() => readOfflineCachedState());
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('preview');

  // Desktop Preview Workspace Controls
  const [zoom, setZoom] = useState<number>(0.92);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [uploadingEntertainment, setUploadingEntertainment] = useState<boolean>(false);
  const [uploadingMap, setUploadingMap] = useState<boolean>(false);
  const [isOnPage2, setIsOnPage2] = useState<boolean>(false);
  const [disclaimerModalOpen, setDisclaimerModalOpen] = useState<boolean>(false);
  const [disclaimerDraft, setDisclaimerDraft] = useState({
    scheduleDisclaimerEs: '',
    scheduleDisclaimerEn: '',
    screensDisclaimerEs: '',
    screensDisclaimerEn: '',
  });
  const [savingDisclaimer, setSavingDisclaimer] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const entertainmentInputRef = useRef<HTMLInputElement | null>(null);
  const mapInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const page1AnchorRef = useRef<HTMLDivElement | null>(null);
  const page2AnchorRef = useRef<HTMLDivElement | null>(null);

  // Google Workspace Auth & Drive PDF Archival Modal State
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [googleLoggingIn, setGoogleLoggingIn] = useState<boolean>(false);
  const [pendingDrivePdf, setPendingDrivePdf] = useState<GeneratedGuidePdf | null>(null);
  const [uploadingDrivePdf, setUploadingDrivePdf] = useState<boolean>(false);
  const [drivePdfResult, setDrivePdfResult] = useState<DrivePdfUploadResult | null>(null);
  const [drivePdfError, setDrivePdfError] = useState<string | null>(null);

  // Venue Editor Drawer State
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [editingRow, setEditingRow] = useState<ConsumptionRow | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  // Load persisted database from Express backend (with offline cache backup)
  useEffect(() => {
    let active = true;
    fetch('/api/guide')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load'))))
      .then((data: GuideDatabaseState) => {
        if (active && data?.items) {
          setDbState(data);
        }
      })
      .catch(() => {
        // Fallback to offline local cache or deterministic seed state
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist non-sensitive guide state locally so installed PWA opens offline cleanly
  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(dbState));
    } catch {
      // ignore storage quota errors
    }
  }, [dbState]);

  // Initialize Firebase Google Auth listener (token stored in memory only)
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleToken(token);
      },
      (user) => {
        setGoogleUser(user);
        setGoogleToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    setGoogleLoggingIn(true);
    try {
      const { user, accessToken } = await googleSignIn();
      setGoogleUser(user);
      setGoogleToken(accessToken);
      showToast(`Conectado con Google: ${user.email || 'sesión activa'}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.'
      );
    } finally {
      setGoogleLoggingIn(false);
    }
  }, [showToast]);

  const handleGoogleLogout = useCallback(async () => {
    await googleLogout();
    setGoogleUser(null);
    setGoogleToken(null);
    showToast('Sesión de Google desconectada.');
  }, [showToast]);

  // Desktop auto-fit zoom based on viewport width accounting for 280px sidebar
  useEffect(() => {
    const updateDesktopZoom = () => {
      const vw = window.innerWidth;
      if (vw < 1380) setZoom(0.78);
      else if (vw < 1540) setZoom(0.92);
      else setZoom(1);
    };
    updateDesktopZoom();
    window.addEventListener('resize', updateDesktopZoom);
    return () => window.removeEventListener('resize', updateDesktopZoom);
  }, []);

  const activeCount = useMemo(
    () => dbState.items.filter((i) => i.activeThisWeek).length,
    [dbState.items]
  );

  const parseJsonSafe = async <T,>(resp: Response): Promise<T | null> => {
    const text = await resp.text();
    if (!text) return null;
    try {
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  };

  // CRUD Handlers
  const handleSaveVenue = async (data: Partial<ConsumptionRow>, existingId?: string) => {
    if (existingId) {
      const resp = await fetch(`/api/venues/${encodeURIComponent(existingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await parseJsonSafe<{ error?: string; state?: GuideDatabaseState; item?: ConsumptionRow }>(
        resp
      );
      if (!resp.ok || !json?.state || !json?.item) {
        throw new Error(json?.error || `Error al actualizar centro (HTTP ${resp.status})`);
      }
      setDbState(json.state);
      showToast(`Actualizado: ${json.item.name}`);
    } else {
      const resp = await fetch('/api/venues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await parseJsonSafe<{ error?: string; state?: GuideDatabaseState; item?: ConsumptionRow }>(
        resp
      );
      if (!resp.ok || !json?.state || !json?.item) {
        throw new Error(json?.error || `Error al crear centro (HTTP ${resp.status})`);
      }
      setDbState(json.state);
      showToast(`Agregado a la guía: ${json.item.name}`);
    }
  };

  const handleQuickPatch = async (id: string, patch: Partial<ConsumptionRow>) => {
    const previousItems = dbState.items;
    setDbState((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
    try {
      const resp = await fetch(`/api/venues/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = await parseJsonSafe<{ error?: string; state?: GuideDatabaseState }>(resp);
      if (!resp.ok || !json?.state) {
        throw new Error(json?.error || `No se pudo actualizar (HTTP ${resp.status})`);
      }
      setDbState(json.state);
    } catch (err) {
      setDbState((prev) => ({ ...prev, items: previousItems }));
      showToast(err instanceof Error ? err.message : 'Error al actualizar centro de consumo.');
    }
  };

  const handleBatchPatch = async (ids: string[], patch: Partial<ConsumptionRow>) => {
    if (ids.length === 0) return;
    const previousItems = dbState.items;
    const idSet = new Set(ids);
    setDbState((prev) => ({
      ...prev,
      items: prev.items.map((item) => (idSet.has(item.id) ? { ...item, ...patch } : item)),
    }));
    try {
      const resp = await fetch('/api/venues/batch', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, patch }),
      });
      const json = await parseJsonSafe<{ error?: string; state?: GuideDatabaseState }>(resp);
      if (!resp.ok || !json?.state) {
        throw new Error(json?.error || `No se pudo actualizar (HTTP ${resp.status})`);
      }
      setDbState(json.state);
    } catch (err) {
      setDbState((prev) => ({ ...prev, items: previousItems }));
      showToast(err instanceof Error ? err.message : 'Error al actualizar centro de consumo.');
    }
  };

  const handleSaveMultiService = async (payload: {
    deleteIds?: string[];
    rows: Partial<ConsumptionRow>[];
    successMessage?: string;
  }) => {
    const resp = await fetch('/api/venues/multi-service', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deleteIds: payload.deleteIds || [],
        rows: payload.rows,
      }),
    });
    const json = await parseJsonSafe<{ error?: string; state?: GuideDatabaseState }>(resp);
    if (!resp.ok || !json?.state) {
      throw new Error(json?.error || `Error al guardar servicios (HTTP ${resp.status})`);
    }
    setDbState(json.state);
    if (payload.successMessage) {
      showToast(payload.successMessage);
    }
  };

  const handleDeleteVenue = async (id: string) => {
    const resp = await fetch(`/api/venues/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (resp.ok) {
      const json = await parseJsonSafe<{ state?: GuideDatabaseState }>(resp);
      if (json?.state) setDbState(json.state);
      showToast('Renglón eliminado de la base maestra.');
    }
  };

  const handleSaveFixedTexts = async (patch: Partial<FixedTexts>) => {
    const resp = await fetch('/api/fixed-texts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (resp.ok) {
      const json = await parseJsonSafe<{ state?: GuideDatabaseState }>(resp);
      if (json?.state) setDbState(json.state);
      showToast('Textos fijos y vigencia actualizados.');
    }
  };

  const handleResetBaseline = async () => {
    const resp = await fetch('/api/reset', { method: 'POST' });
    if (resp.ok) {
      const state = await resp.json();
      setDbState(state);
      showToast('Base maestra restaurada a la guía 09 - 15 NOV 2026.');
    }
  };

  const handleImportBulkData = async (
    nextItems: ConsumptionRow[],
    nextFixed: FixedTexts,
    logMessage: string,
    extraSyncConfig?: Partial<SyncConfig>
  ) => {
    const resp = await fetch('/api/guide', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: nextItems,
        fixedTexts: nextFixed,
        syncConfig: extraSyncConfig,
        logMessage,
      }),
    });
    if (resp.ok) {
      const state = await resp.json();
      setDbState(state);
    }
  };

  const handleRecordWorkspaceLog = async (payload: {
    direction: SyncLogEntry['direction'];
    status: SyncLogEntry['status'];
    message: string;
    spreadsheetUrl?: string;
    driveSpreadsheetId?: string;
    driveSpreadsheetName?: string;
    clearPending?: boolean;
  }) => {
    const resp = await fetch('/api/sheets/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (resp.ok) {
      const json = await resp.json();
      if (json?.state) setDbState(json.state);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    setDrivePdfResult(null);
    setDrivePdfError(null);
    try {
      const pdf = await exportGuideToPdf({
        items: dbState.items,
        fixedTexts: dbState.fixedTexts,
        entertainmentProgramUrl: dbState.entertainmentProgramUrl,
        resortMapUrl: dbState.resortMapUrl,
      });
      setPendingDrivePdf(pdf);
      showToast(`PDF descargado: ${pdf.filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al generar PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleConfirmUploadPdfToDrive = async () => {
    if (!pendingDrivePdf) return;
    if (!googleToken) {
      await handleGoogleLogin();
      return;
    }
    setUploadingDrivePdf(true);
    setDrivePdfError(null);
    try {
      const result = await uploadPdfToDriveFolder(googleToken, {
        blob: pendingDrivePdf.blob,
        filename: pendingDrivePdf.filename,
        yearFolder: pendingDrivePdf.yearFolder,
      });
      setDrivePdfResult(result);
      await handleRecordWorkspaceLog({
        direction: 'export',
        status: 'success',
        message: `PDF guardado en Google Drive: ${result.yearFolder}/${result.filename}${
          result.folderCreated ? ' (carpeta del año creada)' : ''
        }${result.overwritten ? ' (archivo actualizado)' : ''}${
          googleUser?.email ? ` · ${googleUser.email}` : ''
        }`,
      });
      showToast(`Guardado en Drive: ${result.yearFolder}/${result.filename}`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo subir el PDF a Google Drive.';
      setDrivePdfError(msg);
      showToast(msg);
    } finally {
      setUploadingDrivePdf(false);
    }
  };

  const handlePrintGuide = async () => {
    if (activeTab !== 'preview') {
      setActiveTab('preview');
      await new Promise((r) => setTimeout(r, 240));
    }
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    window.print();
  };

  const readFileAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
      reader.readAsDataURL(file);
    });

  const handleEntertainmentFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingEntertainment(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const resp = await fetch('/api/entertainment-program', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl, filename: file.name }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'No se pudo subir el programa de entretenimiento.');
      }

      setDbState(json.state);
      if (activeTab !== 'preview') {
        setActiveTab('preview');
        await new Promise((r) => setTimeout(r, 140));
      }
      setTimeout(() => {
        page2AnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      showToast(`Programa de entretenimiento adjuntado: ${file.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al adjuntar imagen.');
    } finally {
      setUploadingEntertainment(false);
    }
  };

  const handleMapFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingMap(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const resp = await fetch('/api/resort-map', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl, filename: file.name }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'No se pudo subir el nuevo mapa.');
      }

      setDbState(json.state);
      if (activeTab !== 'preview') {
        setActiveTab('preview');
        await new Promise((r) => setTimeout(r, 140));
      }
      setTimeout(() => {
        page2AnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      showToast(`Mapa del complejo actualizado: ${file.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al adjuntar mapa.');
    } finally {
      setUploadingMap(false);
    }
  };

  const handleRestoreDefaultEntertainment = async () => {
    const resp = await fetch('/api/entertainment-program', { method: 'DELETE' });
    if (resp.ok) {
      const json = await resp.json();
      setDbState(json.state);
      showToast('Programa de entretenimiento restaurado a la base semanal.');
    }
  };

  const handleRestoreDefaultMap = async () => {
    const resp = await fetch('/api/resort-map', { method: 'DELETE' });
    if (resp.ok) {
      const json = await resp.json();
      setDbState(json.state);
      showToast('Mapa restaurado a la versión base.');
    }
  };

  const openDisclaimerEditor = () => {
    setDisclaimerDraft({
      scheduleDisclaimerEs: dbState.fixedTexts.scheduleDisclaimerEs,
      scheduleDisclaimerEn: dbState.fixedTexts.scheduleDisclaimerEn,
      screensDisclaimerEs: dbState.fixedTexts.screensDisclaimerEs,
      screensDisclaimerEn: dbState.fixedTexts.screensDisclaimerEn,
    });
    setDisclaimerModalOpen(true);
  };

  const handleSaveBackDisclaimer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDisclaimer(true);
    try {
      await handleSaveFixedTexts(disclaimerDraft);
      setDisclaimerModalOpen(false);
    } finally {
      setSavingDisclaimer(false);
    }
  };

  const handlePreviewScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    const p2 = page2AnchorRef.current;
    if (!container || !p2) return;
    const containerRect = container.getBoundingClientRect();
    const p2Rect = p2.getBoundingClientRect();
    const midpoint = containerRect.top + containerRect.height * 0.48;
    setIsOnPage2(p2Rect.top <= midpoint);
  }, []);

  const handleFitZoom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) {
      setZoom(0.92);
      return;
    }
    const availableW = Math.max(480, container.clientWidth - 48);
    const fit = Math.min(1, Math.max(0.45, Number((availableW / 1056).toFixed(2))));
    setZoom(fit);
    container.scrollTo({ left: 0, behavior: 'smooth' });
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#f2f2f2] text-[#1a1a1a]">
      {/* Fixed Desktop Sidebar (280px) */}
      <aside className="w-[280px] shrink-0 bg-[#141414] border-r border-[#262626] p-8 flex flex-col justify-between z-10 overflow-y-auto no-print text-white">
        <div>
          {/* Brand Logo */}
          <div className="mb-8">
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className="flex flex-col items-start gap-2 cursor-pointer text-left"
            >
              <svg
                viewBox="0 0 88.86 27.27"
                role="img"
                aria-label="Oasis Hotels & Resorts"
                className="h-10 w-auto block text-white"
              >
                <g fill="currentColor">
                  <path d="M2.83,13.64c-.25.11-.46.27-.63.44-1.72,1.86,1.23,3.51.29,5.35-.83,1.46-2.22,1.03-2.49.93.48-.25,1.01-.66,1.15-1.47.21-1.46-1.52-2.75-.79-4.26C.57,14.11,1.36,13.17,2.83,13.64" />
                  <path d="M61.9,21.84l-.03-.06-7.33-15.61c-.22-.46-.88-.46-1.09,0l-7.34,15.6v.02c-.05.11-.08.23-.08.35,0,.52.41.93.92.93h.02c.38,0,.7-.23.84-.56h0s5.92-12.56,5.92-12.56c.1-.21.4-.21.5,0l5.94,12.56h0c.14.31.44.52.79.55h.13c.49-.03.87-.42.87-.92C61.96,22.04,61.94,21.94,61.9,21.84Z" />
                  <rect x="75.17" y="5.81" width="1.92" height="17.32" rx=".96" ry=".96" />
                  <path d="M43.11,8.17c-1.77-1.71-3.96-2.57-6.5-2.57s-4.71.86-6.46,2.58c-1.77,1.71-2.66,3.83-2.66,6.3s.89,4.57,2.65,6.28c1.76,1.71,3.94,2.58,6.47,2.58s4.73-.87,6.5-2.58c1.76-1.71,2.66-3.82,2.66-6.28S44.87,9.89,43.11,8.17ZM41.7,19.48c-1.36,1.35-3.06,2.04-5.04,2.04s-3.7-.69-5.07-2.04c-1.38-1.35-2.08-3.04-2.08-5s.7-3.67,2.08-5.02c1.38-1.36,3.08-2.04,5.07-2.04s3.67.68,5.04,2.04c1.36,1.35,2.05,3.04,2.05,5.02S43.06,18.13,41.7,19.48Z" />
                  <path d="M72.36,15.93c-.44-.65-.97-1.15-1.59-1.49-.6-.33-1.52-.72-2.82-1.22-1.2-.45-2-.92-2.36-1.39-.35-.46-.53-.98-.53-1.55,0-.8.31-1.49.91-2.03.61-.55,1.38-.83,2.31-.83.75,0,1.65.27,2.66.76.1.06.29.09.44.09.52,0,.94-.42.94-.94h0c0-.23-.07-.47-.23-.6-.14-.11-.25-.19-.45-.29-1.13-.59-2.32-.84-3.49-.84-1.4,0-2.61.46-3.6,1.37-1,.92-1.51,2.06-1.51,3.37,0,.94.21,1.73.63,2.34.41.6.92,1.07,1.52,1.4.56.31,1.51.71,2.8,1.21,1.23.47,2.05.98,2.43,1.49.38.51.57,1.09.57,1.73,0,.84-.31,1.56-.92,2.13-.62.58-1.39.88-2.29.88s-1.86-.33-3.01-1.05c0,0-.33-.19-.57-.19-.5,0-.91.4-.93.9v.08c.01.33.2.6.46.76.05.03.09.05.13.07,1.35.82,2.7,1.25,4,1.25,1.42,0,2.65-.48,3.65-1.41,1-.94,1.5-2.11,1.5-3.48C73.01,17.43,72.79,16.58,72.36,15.93Z" />
                  <path d="M88.2,15.93c-.43-.65-.97-1.15-1.59-1.49-.59-.33-1.51-.72-2.81-1.22-1.21-.45-2-.92-2.36-1.39-.35-.46-.53-.98-.53-1.55,0-.8.3-1.49.91-2.03.61-.55,1.38-.83,2.3-.83.75,0,1.66.27,2.67.76.1.06.28.09.44.09.52,0,.94-.42.94-.94h0c0-.23-.07-.47-.23-.6-.14-.11-.25-.19-.45-.29-1.14-.59-2.32-.84-3.49-.84-1.4,0-2.61.46-3.6,1.37-1.01.92-1.51,2.06-1.51,3.37,0,.94.21,1.73.63,2.34.41.6.92,1.07,1.52,1.4.56.31,1.5.71,2.8,1.21,1.23.47,2.05.98,2.43,1.49.37.51.57,1.09.57,1.73,0,.84-.31,1.56-.92,2.13-.62.58-1.39.88-2.29.88s-1.86-.33-3.01-1.05c0,0-.33-.19-.57-.19-.51,0-.91.4-.94.9v.08c.02.33.2.6.47.76.04.03.08.05.12.07,1.36.82,2.7,1.25,4,1.25,1.43,0,2.66-.48,3.65-1.41,1-.94,1.51-2.11,1.51-3.48C88.86,17.43,88.64,16.58,88.2,15.93Z" />
                  <path d="M15.77,13.63c.26-.11.46-.26.63-.44,1.72-1.86-1.23-3.51-.29-5.34.84-1.46,2.23-1.04,2.49-.94-.47.26-1.01.66-1.15,1.48-.21,1.45,1.52,2.75.79,4.26C18.03,13.16,17.24,14.1,15.77,13.63" />
                  <path d="M20.79,13.63c.25-.11.46-.26.62-.44,1.73-1.86-1.22-3.51-.28-5.34.83-1.46,2.22-1.04,2.49-.94-.48.26-1.02.66-1.15,1.48-.21,1.45,1.52,2.75.79,4.26C23.05,13.16,22.25,14.1,20.79,13.63" />
                  <path d="M18.28,13.63c.26-.11.46-.26.62-.44,1.73-1.86-1.22-3.51-.28-5.34.83-1.46,2.22-1.04,2.49-.94-.48.26-1.01.66-1.15,1.48-.21,1.45,1.52,2.75.79,4.26C20.54,13.16,19.75,14.1,18.28,13.63" />
                  <path d="M13.76,17.13c.23.16.46.26.7.32,2.47.56,2.43-2.82,4.49-2.92,1.67-.01,2.01,1.4,2.05,1.69-.46-.29-1.08-.55-1.85-.26-1.37.54-1.63,2.69-3.29,2.81C15.3,18.85,14.09,18.64,13.76,17.13" />
                  <path d="M16.27,21.47c.23.16.46.26.7.32,2.47.56,2.42-2.82,4.48-2.92,1.68,0,2.01,1.4,2.05,1.69-.45-.29-1.07-.55-1.84-.26-1.37.55-1.63,2.69-3.3,2.82C17.81,23.19,16.59,22.98,16.27,21.47" />
                  <path d="M15.02,19.3c.22.16.46.26.69.32,2.48.56,2.43-2.82,4.49-2.92,1.68,0,2.01,1.4,2.05,1.69-.45-.29-1.07-.55-1.85-.26-1.37.55-1.62,2.69-3.29,2.82C16.55,21.02,15.34,20.81,15.02,19.3" />
                  <path d="M9.74,17.12c-.03.28,0,.53.07.77.75,2.41,3.64.69,4.77,2.42.84,1.45-.22,2.44-.44,2.62.02-.53-.06-1.2-.7-1.73-1.16-.91-3.14-.06-4.09-1.44C9.01,19.31,8.59,18.16,9.74,17.12" />
                  <path d="M7.22,21.47c-.02.27,0,.52.08.76.75,2.42,3.65.69,4.77,2.42.85,1.45-.21,2.44-.44,2.62.02-.53-.06-1.2-.7-1.73-1.16-.9-3.14-.06-4.08-1.44C6.5,23.65,6.08,22.5,7.22,21.47" />
                  <path d="M8.48,19.3c-.03.27,0,.53.07.75.75,2.43,3.65.7,4.77,2.43.85,1.45-.21,2.45-.43,2.62.02-.53-.06-1.2-.7-1.73-1.16-.91-3.15-.06-4.09-1.44C7.76,21.48,7.34,20.33,8.48,19.3" />
                  <path d="M7.72,13.64c-.25.11-.46.27-.62.44-1.73,1.86,1.22,3.51.28,5.35-.83,1.46-2.22,1.03-2.49.93.48-.25,1.02-.66,1.15-1.47.21-1.46-1.52-2.75-.79-4.26C5.46,14.11,6.25,13.17,7.72,13.64" />
                  <path d="M5.21,13.64c-.25.11-.45.27-.62.44-1.72,1.86,1.23,3.51.28,5.35-.83,1.46-2.22,1.03-2.48.93.47-.25,1.01-.66,1.14-1.47.22-1.46-1.52-2.75-.79-4.26C2.96,14.11,3.75,13.17,5.21,13.64" />
                  <path d="M9.74,10.15c-.23-.16-.46-.26-.7-.32-2.47-.56-2.42,2.82-4.48,2.92-1.68,0-2.01-1.41-2.05-1.69.45.28,1.07.55,1.84.26,1.38-.55,1.63-2.69,3.3-2.82C8.21,8.43,9.41,8.64,9.74,10.15" />
                  <path d="M7.24,5.8c-.23-.16-.47-.26-.7-.31-2.47-.56-2.43,2.81-4.49,2.92-1.68,0-2.01-1.41-2.05-1.69.45.28,1.07.55,1.85.26,1.36-.55,1.62-2.69,3.29-2.82C5.7,4.08,6.9,4.3,7.24,5.8" />
                  <path d="M8.49,7.98c-.23-.17-.47-.26-.7-.32-2.47-.56-2.43,2.81-4.49,2.91-1.68.01-2.01-1.4-2.05-1.68.46.28,1.08.55,1.85.26,1.37-.55,1.62-2.7,3.29-2.82C6.95,6.26,8.16,6.47,8.49,7.98" />
                  <path d="M13.76,10.15c.03-.28,0-.53-.07-.76-.75-2.42-3.65-.7-4.77-2.43-.85-1.45.21-2.44.44-2.62-.02.54.06,1.21.7,1.73,1.16.91,3.14.06,4.08,1.44C14.49,7.96,14.9,9.11,13.76,10.15" />
                  <path d="M16.27,5.8c.03-.27,0-.52-.07-.76-.75-2.42-3.66-.69-4.77-2.43-.85-1.44.21-2.43.43-2.61-.01.53.07,1.2.7,1.73,1.16.91,3.15.06,4.09,1.44C16.99,3.62,17.41,4.77,16.27,5.8" />
                  <path d="M15.02,7.98c.02-.28,0-.53-.08-.76-.74-2.43-3.65-.7-4.77-2.43-.84-1.45.22-2.44.44-2.62-.02.53.06,1.2.7,1.73,1.16.91,3.14.06,4.09,1.44C15.74,5.79,16.16,6.94,15.02,7.98" />
                </g>
              </svg>
              <span
                className="text-[13px] font-bold tracking-[0.02em] text-white whitespace-nowrap"
                style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 700 }}
              >
                Oasis Guide
              </span>
            </button>
          </div>

          {/* Módulos */}
          <nav aria-label="Navegación principal" className="mb-8">
            <span className="font-mono-tabular text-[10.5px] uppercase tracking-[0.1em] text-[#8c8c8c] block mb-3">
              Módulos
            </span>
            <div className="flex flex-col space-y-1">
              {(
                [
                  { id: 'preview', label: 'Vista Previa Guía' },
                  { id: 'database', label: 'Base Maestra' },
                  { id: 'fixed_texts', label: 'Textos Fijos' },
                  { id: 'sync', label: 'Google Sheets' },
                ] as const
              ).map((nav) => {
                const isActive = activeTab === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => setActiveTab(nav.id)}
                    className={`text-left text-[13.5px] font-semibold py-2 transition-colors cursor-pointer whitespace-nowrap flex items-center ${
                      isActive
                        ? 'text-white underline underline-offset-4 decoration-2 decoration-[#52fd00]'
                        : 'text-[#8c8c8c] hover:text-[#d4d4d4]'
                    }`}
                  >
                    <span>{nav.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Guía Semanal */}
          <div className="mb-8">
            <span className="font-mono-tabular text-[10.5px] uppercase tracking-[0.1em] text-[#8c8c8c] block mb-3">
              Guía Semanal
            </span>
            <div className="text-[12px] leading-relaxed space-y-1 text-[#a3a3a3]">
              <div
                className="font-bold text-white"
                style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 700 }}
              >
                {dbState.fixedTexts.validityText}
              </div>
              <div className="font-bold tabular-nums text-[#a3a3a3]">
                {activeCount} Centros Activos
              </div>
            </div>
          </div>

          {/* Acciones */}
          <div className="mb-6">
            <span className="font-mono-tabular text-[10.5px] uppercase tracking-[0.1em] text-[#8c8c8c] block mb-3">
              Acciones
            </span>
            <div className="flex flex-col items-start gap-2.5 text-[12px] font-semibold text-[#a3a3a3]">
              <button
                type="button"
                onClick={() => {
                  setEditingRow(null);
                  setDrawerOpen(true);
                }}
                className="inline-flex items-center gap-2 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar Centro
              </button>
              <button
                type="button"
                onClick={() => exportMasterWorkbookXlsx(dbState.items, dbState.fixedTexts)}
                className="inline-flex items-center gap-2 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Exportar .xlsx
              </button>
              <button
                type="button"
                onClick={() => entertainmentInputRef.current?.click()}
                disabled={uploadingEntertainment}
                className="inline-flex items-center gap-2 hover:text-white disabled:opacity-45 transition-colors cursor-pointer text-left leading-snug"
              >
                <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {uploadingEntertainment
                    ? 'Subiendo programa...'
                    : 'Adjuntar Programa de Entretenimiento'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => mapInputRef.current?.click()}
                disabled={uploadingMap}
                className="inline-flex items-center gap-2 hover:text-white disabled:opacity-45 transition-colors cursor-pointer text-left leading-snug"
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {uploadingMap ? 'Subiendo mapa...' : 'Adjuntar Mapa Nuevo'}
                </span>
              </button>
              <button
                type="button"
                onClick={handlePrintGuide}
                title="Conectar con la impresora del equipo e imprimir ambas hojas"
                className="inline-flex items-center gap-2 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Guía
              </button>
            </div>
          </div>
        </div>

        {/* Cuenta Google + Instalar App + Primary Export CTA */}
        <div className="pt-4 border-t border-[#262626] space-y-3">
          {/* Free Multi-User Google Account Access */}
          <div className="bg-[#1d1d1d] border border-[#2b2b2b] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tabular text-[9.5px] uppercase tracking-[0.1em] text-[#8c8c8c]">
                Cuenta Google
              </span>
              {googleUser && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#52fd00]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#52fd00]" />
                  Activa
                </span>
              )}
            </div>

            {googleUser ? (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-white truncate" title={googleUser.email || ''}>
                  {googleUser.displayName || googleUser.email}
                </div>
                {googleUser.email && (
                  <div className="text-[10px] font-mono-tabular text-[#9ca3af] truncate" title={googleUser.email}>
                    {googleUser.email}
                  </div>
                )}
                <div className="flex items-center gap-3 pt-0.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={googleLoggingIn}
                    className="text-[#d4d4d4] hover:text-white underline underline-offset-2 cursor-pointer"
                  >
                    Cambiar cuenta
                  </button>
                  <button
                    type="button"
                    onClick={handleGoogleLogout}
                    className="text-[#8c8c8c] hover:text-red-400 cursor-pointer"
                  >
                    Salir
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <GoogleSignInButton
                  onClick={handleGoogleLogin}
                  loading={googleLoggingIn}
                  label="Acceder con Google"
                  fullWidth
                />
                <p className="text-[10px] text-[#8c8c8c] leading-snug">
                  Gratis con tu correo Google para guardar en Drive y Sheets.
                </p>
              </div>
            )}
          </div>

          <PWAInstallButton />

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="w-full bg-[#52fd00] hover:bg-[#47db00] disabled:opacity-50 text-[#000000] py-3.5 px-4 font-bold text-[12px] uppercase tracking-[0.1em] transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingPdf ? 'Generando PDF...' : 'Exportar PDF'}
          </button>
        </div>
      </aside>

      <OfflineIndicator />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#1a1a1a] text-white text-xs font-medium shadow-lg no-print"
        >
          {toastMessage}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {loading ? (
          <div className="flex-1 drafting-grid-bg p-10 flex items-center justify-center">
            <div className="w-full max-w-4xl h-[540px] bg-white border border-[#e0e0e0] animate-pulse" />
          </div>
        ) : activeTab === 'preview' ? (
          <div className="flex-1 drafting-grid-bg relative flex flex-col overflow-hidden oasis-preview-shell">
            {/* Compact Desktop Canvas Bar */}
            <div className="px-6 pt-4 pb-2 flex items-center justify-between gap-3 no-print">
              <div
                className="text-[11px] font-medium tracking-[0.04em] text-[#666666] flex items-center"
                style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 500 }}
              >
                <span>PARA EDITAR, HAZ CLIC EN CUALQUIER RENGLÓN</span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isOnPage2) {
                      page1AnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    } else {
                      page2AnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }}
                  className="bg-white border border-[#e0e0e0] hover:border-[#1a1a1a] px-3 py-1.5 text-[11px] font-mono-tabular font-medium text-[#1a1a1a] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isOnPage2 ? 'Ir a Hoja 1 ↑' : 'Ir a Hoja 2 ↓'}
                </button>

                <div className="inline-flex items-center bg-white border border-[#e0e0e0]">
                  <button
                    type="button"
                    aria-label="Reducir zoom"
                    onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
                    className="p-1.5 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Ajustar al ancho visible"
                    onClick={handleFitZoom}
                    className="px-2.5 py-1 text-[11px] font-mono-tabular font-medium text-[#1a1a1a] border-x border-[#e0e0e0] whitespace-nowrap cursor-pointer"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    aria-label="Aumentar zoom"
                    onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))))}
                    className="p-1.5 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* 2-Page Full-Overflow Safe Scrollable Stage */}
            <div
              ref={scrollContainerRef}
              onScroll={handlePreviewScroll}
              className="flex-1 overflow-auto oasis-print-document"
            >
              <div className="min-w-full w-max px-6 pt-2 pb-12 flex flex-col items-center gap-8 oasis-print-pages-stack">
                {/* PAGE 1: CONSUMPTION GUIDE */}
                <div
                  ref={page1AnchorRef}
                  className="flex flex-col items-center gap-2 shrink-0 oasis-print-page"
                >
                  <div
                    className="flex items-center justify-between text-[10.5px] font-mono-tabular uppercase tracking-[0.08em] text-[#666666] no-print"
                    style={{ width: `${Math.round(1056 * zoom)}px` }}
                  >
                    <span>Hoja 1 / 2 · Guía de Consumo</span>
                    <span>
                      {new Intl.DateTimeFormat('es-MX', {
                        weekday: 'long',
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                      }).format(new Date())}
                    </span>
                  </div>
                  <div
                    id="oasis-print-sheet-wrapper"
                    style={{
                      width: `${Math.round(1056 * zoom)}px`,
                      height: `${Math.round(816 * zoom)}px`,
                      position: 'relative',
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                        width: '1056px',
                        height: '816px',
                        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.08)',
                      }}
                      className="bg-white oasis-sheet-scale-box"
                    >
                      <GuideCanvas
                        items={dbState.items}
                        fixedTexts={dbState.fixedTexts}
                        interactive={true}
                        selectedRowId={drawerOpen ? editingRow?.id : null}
                        onSelectRow={(row) => {
                          setEditingRow(row);
                          setDrawerOpen(true);
                        }}
                        onEditFixedTexts={() => setActiveTab('fixed_texts')}
                      />
                    </div>
                  </div>
                </div>

                {/* PAGE 2: ENTERTAINMENT PROGRAM (LEFT) + MAP & SYMBOLOGY (RIGHT) */}
                <div
                  ref={page2AnchorRef}
                  className="flex flex-col items-center gap-2 shrink-0 oasis-print-page"
                >
                  <div
                    className="flex items-center justify-between gap-3 text-[10.5px] font-mono-tabular uppercase tracking-[0.08em] text-[#666666] no-print"
                    style={{ width: `${Math.round(1056 * zoom)}px` }}
                  >
                    <span>Hoja 2 / 2 · Entretenimiento y Mapa</span>
                    <div className="flex items-center gap-4">
                      {dbState.entertainmentProgramUrl &&
                        dbState.entertainmentProgramUrl !== DEFAULT_ENTERTAINMENT_PROGRAM_URL && (
                          <button
                            type="button"
                            onClick={handleRestoreDefaultEntertainment}
                            className="inline-flex items-center gap-1 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restaurar programa
                          </button>
                        )}
                      {dbState.resortMapUrl &&
                        dbState.resortMapUrl !== DEFAULT_RESORT_MAP_URL && (
                          <button
                            type="button"
                            onClick={handleRestoreDefaultMap}
                            className="inline-flex items-center gap-1 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restaurar mapa
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={openDisclaimerEditor}
                        className="inline-flex items-center gap-1 text-[#1a1a1a] hover:opacity-70 font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar leyendas
                      </button>
                      <button
                        type="button"
                        onClick={() => entertainmentInputRef.current?.click()}
                        disabled={uploadingEntertainment}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#1a1a1a] underline underline-offset-4 decoration-[#52fd00] decoration-2 cursor-pointer disabled:opacity-50"
                      >
                        <ImagePlus className="w-3 h-3" />
                        {uploadingEntertainment
                          ? 'Subiendo...'
                          : 'Adjuntar Programa de Entretenimiento'}
                      </button>
                      <button
                        type="button"
                        onClick={() => mapInputRef.current?.click()}
                        disabled={uploadingMap}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#1a1a1a] underline underline-offset-4 decoration-[#52fd00] decoration-2 cursor-pointer disabled:opacity-50"
                      >
                        <MapPin className="w-3 h-3" />
                        {uploadingMap ? 'Subiendo mapa...' : 'Adjuntar Mapa Nuevo'}
                      </button>
                    </div>
                  </div>
                  <div
                    id="oasis-print-sheet-wrapper-page2"
                    style={{
                      width: `${Math.round(1056 * zoom)}px`,
                      height: `${Math.round(816 * zoom)}px`,
                      position: 'relative',
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                        width: '1056px',
                        height: '816px',
                        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.08)',
                      }}
                      className="bg-white oasis-sheet-scale-box"
                    >
                      <GuideBackSheet
                        fixedTexts={dbState.fixedTexts}
                        entertainmentProgramUrl={dbState.entertainmentProgramUrl}
                        resortMapUrl={dbState.resortMapUrl}
                        interactive={true}
                        onUploadEntertainment={() => entertainmentInputRef.current?.click()}
                        onUploadMap={() => mapInputRef.current?.click()}
                        onEditDisclaimer={openDisclaimerEditor}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto bg-[#f2f2f2]">
            {activeTab === 'database' ? (
              <MasterDatabaseView
                items={dbState.items}
                validityText={dbState.fixedTexts.validityText}
                onQuickPatch={handleQuickPatch}
                onBatchPatch={handleBatchPatch}
                onSaveMultiService={handleSaveMultiService}
                onOpenEditor={(row) => {
                  setEditingRow(row);
                  setDrawerOpen(true);
                }}
                onPushToSheets={() => setActiveTab('sync')}
                onResetBaseline={handleResetBaseline}
              />
            ) : activeTab === 'fixed_texts' ? (
              <FixedTextsView
                fixedTexts={dbState.fixedTexts}
                onSaveFixedTexts={handleSaveFixedTexts}
              />
            ) : (
              <GoogleSheetsSyncView
                items={dbState.items}
                fixedTexts={dbState.fixedTexts}
                syncConfig={dbState.syncConfig}
                syncHistory={dbState.syncHistory}
                updatedAt={dbState.updatedAt}
                googleUser={googleUser}
                googleToken={googleToken}
                googleLoggingIn={googleLoggingIn}
                onGoogleLogin={handleGoogleLogin}
                onGoogleLogout={handleGoogleLogout}
                onImportBulkData={handleImportBulkData}
                onRecordWorkspaceLog={handleRecordWorkspaceLog}
              />
            )}
          </div>
        )}
      </main>

      {/* Hidden Weekly Entertainment Program File Input */}
      <input
        ref={entertainmentInputRef}
        data-testid="entertainment-file-input"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={handleEntertainmentFileChange}
      />

      {/* Hidden Resort Map File Input */}
      <input
        ref={mapInputRef}
        data-testid="map-file-input"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={handleMapFileChange}
      />

      {/* Inline Editor Modal for Page 2 Entertainment Legend */}
      {disclaimerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 no-print">
          <div className="w-full max-w-xl bg-white border border-[#1a1a1a] shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e0e0e0] pb-3">
              <div>
                <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#666666] block">
                  Hoja 2 · Leyendas del Programa de Entretenimiento
                </span>
                <h2 className="text-base font-bold text-[#1a1a1a]">
                  Editar leyendas bilingües
                </h2>
              </div>
              <button
                type="button"
                aria-label="Cerrar editor de leyendas"
                onClick={() => setDisclaimerModalOpen(false)}
                className="p-1 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBackDisclaimer} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1a1a1a] mb-1">
                  Aviso horarios (Español · negritas)
                </label>
                <input
                  type="text"
                  value={disclaimerDraft.scheduleDisclaimerEs}
                  onChange={(e) =>
                    setDisclaimerDraft((d) => ({ ...d, scheduleDisclaimerEs: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs border border-[#d4d4d4] focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1a1a1a] mb-1">
                  Aviso horarios (Inglés)
                </label>
                <input
                  type="text"
                  value={disclaimerDraft.scheduleDisclaimerEn}
                  onChange={(e) =>
                    setDisclaimerDraft((d) => ({ ...d, scheduleDisclaimerEn: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs border border-[#d4d4d4] focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1a1a1a] mb-1">
                  Aviso pantallas informativas (Español · negritas)
                </label>
                <input
                  type="text"
                  value={disclaimerDraft.screensDisclaimerEs}
                  onChange={(e) =>
                    setDisclaimerDraft((d) => ({ ...d, screensDisclaimerEs: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs border border-[#d4d4d4] focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1a1a1a] mb-1">
                  Aviso pantallas informativas (Inglés)
                </label>
                <input
                  type="text"
                  value={disclaimerDraft.screensDisclaimerEn}
                  onChange={(e) =>
                    setDisclaimerDraft((d) => ({ ...d, screensDisclaimerEn: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs border border-[#d4d4d4] focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e0e0e0]">
                <button
                  type="button"
                  onClick={() => setDisclaimerModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingDisclaimer}
                  className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-white bg-[#000000] hover:bg-[#262626] cursor-pointer"
                >
                  {savingDisclaimer ? 'Guardando...' : 'Guardar leyendas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Google Drive PDF Archival Confirmation Modal */}
      {pendingDrivePdf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 no-print">
          <div className="w-full max-w-lg bg-white border border-[#1a1a1a] shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e0e0e0] pb-3">
              <div>
                <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#666666] block">
                  Exportar PDF · Google Drive
                </span>
                <h2 className="text-base font-bold text-[#1a1a1a]">
                  {drivePdfResult
                    ? 'PDF guardado en Google Drive'
                    : 'Guardar PDF en carpeta de Google Drive'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Cerrar modal de Google Drive"
                onClick={() => {
                  setPendingDrivePdf(null);
                  setDrivePdfResult(null);
                  setDrivePdfError(null);
                }}
                className="p-1 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#333333]">
              <div className="bg-[#f5f5f5] border border-[#e0e0e0] p-3.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-[#666666]">
                  Archivo generado y descargado en tu equipo:
                </div>
                <div className="font-mono-tabular font-bold text-[#1a1a1a] break-all">
                  {pendingDrivePdf.filename}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#555555]">
                  <span>
                    Carpeta destino: <strong>{pendingDrivePdf.yearFolder}</strong>
                  </span>
                  <a
                    href={TARGET_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#1a1a1a] underline underline-offset-4 decoration-[#52fd00] decoration-2"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Ver carpeta principal ↗
                  </a>
                </div>
              </div>

              {drivePdfResult ? (
                <div className="bg-emerald-50 border border-emerald-200 p-3.5 space-y-2 text-emerald-900">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      Guardado en {drivePdfResult.yearFolder}/{drivePdfResult.filename}
                      {drivePdfResult.folderCreated
                        ? ` (se creó la carpeta ${drivePdfResult.yearFolder})`
                        : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href={drivePdfResult.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold bg-white border border-emerald-700 text-emerald-900 hover:bg-emerald-700 hover:text-white transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Abrir PDF en Drive
                    </a>
                    <a
                      href={drivePdfResult.yearFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold underline"
                    >
                      Abrir carpeta {drivePdfResult.yearFolder} ↗
                    </a>
                  </div>
                </div>
              ) : !googleToken ? (
                <div className="border border-[#e0e0e0] p-4 space-y-3 bg-[#fafafa]">
                  <p className="text-xs text-[#444444] leading-relaxed">
                    Inicia sesión con tu cuenta de Google para guardar{' '}
                    <strong>{pendingDrivePdf.filename}</strong> dentro de la carpeta{' '}
                    <strong>{pendingDrivePdf.yearFolder}</strong> en Google Drive.
                  </p>
                  <GoogleSignInButton
                    onClick={handleGoogleLogin}
                    loading={googleLoggingIn}
                    label="Sign in with Google"
                  />
                </div>
              ) : (
                <div className="space-y-2 leading-relaxed text-[#444444]">
                  <p>
                    ¿Confirmas guardar este PDF dentro de la carpeta{' '}
                    <strong>{pendingDrivePdf.yearFolder}</strong> en tu Google Drive (cuenta{' '}
                    <strong>{googleUser?.email}</strong>)?
                  </p>
                  <p className="text-[11px] text-[#666666]">
                    Si la carpeta <strong>{pendingDrivePdf.yearFolder}</strong> no existe aún, se creará automáticamente; si el archivo ya existe con este nombre, se actualizará.
                  </p>
                </div>
              )}

              {drivePdfError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs">
                  {drivePdfError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e0e0e0]">
              <button
                type="button"
                onClick={() => {
                  setPendingDrivePdf(null);
                  setDrivePdfResult(null);
                  setDrivePdfError(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
              >
                {drivePdfResult ? 'Cerrar' : 'Solo descargar local'}
              </button>
              {!drivePdfResult && googleToken && (
                <button
                  type="button"
                  disabled={uploadingDrivePdf}
                  onClick={handleConfirmUploadPdfToDrive}
                  className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#000000] bg-[#52fd00] hover:bg-[#47db00] cursor-pointer disabled:opacity-50"
                >
                  {uploadingDrivePdf
                    ? 'Subiendo a Drive...'
                    : 'Confirmar y guardar en Drive'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Editor Drawer */}
      <VenueEditorDrawer
        isOpen={drawerOpen}
        initialRow={editingRow}
        allItems={dbState.items}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveVenue}
        onSaveMultiService={handleSaveMultiService}
        onDelete={handleDeleteVenue}
      />
    </div>
  );
}
