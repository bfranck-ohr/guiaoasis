import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  LogOut,
  PlusCircle,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  ConsumptionRow,
  FixedTexts,
  SyncConfig,
  SyncLogEntry,
} from '../types/guide';
import {
  exportMasterCsv,
  exportMasterWorkbookXlsx,
  parseSpreadsheetFile,
} from '../utils/spreadsheetIO';
import {
  extractGoogleSheetInfo,
  toMasterSheetMatrix,
} from '../utils/sheetNormalizer';
import { parseGuideDateInfo } from '../utils/guideMetadata';
import {
  BASE_SPREADSHEET_TITLE,
  createBaseSpreadsheetInDrive,
  DriveFileSummary,
  findBaseSpreadsheetsInDrive,
  getSpreadsheetEditUrl,
  overwriteBaseSpreadsheet,
  readBaseSpreadsheet,
  TARGET_DRIVE_FOLDER_URL,
} from '../utils/googleWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleSheetsSyncViewProps {
  items: ConsumptionRow[];
  fixedTexts: FixedTexts;
  syncConfig: SyncConfig;
  syncHistory: SyncLogEntry[];
  updatedAt: string;
  googleUser: User | null;
  googleToken: string | null;
  googleLoggingIn: boolean;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onImportBulkData: (
    nextItems: ConsumptionRow[],
    nextFixed: FixedTexts,
    logMessage: string,
    extraSyncConfig?: Partial<SyncConfig>
  ) => Promise<void>;
  onRecordWorkspaceLog: (payload: {
    direction: SyncLogEntry['direction'];
    status: SyncLogEntry['status'];
    message: string;
    spreadsheetUrl?: string;
    driveSpreadsheetId?: string;
    driveSpreadsheetName?: string;
    clearPending?: boolean;
  }) => Promise<void>;
}

export const GoogleSheetsSyncView: React.FC<GoogleSheetsSyncViewProps> = ({
  items,
  fixedTexts,
  syncConfig,
  syncHistory,
  updatedAt,
  googleUser,
  googleToken,
  googleLoggingIn,
  onGoogleLogin,
  onGoogleLogout,
  onImportBulkData,
  onRecordWorkspaceLog,
}) => {
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<
    'file' | 'search' | 'create' | 'pull' | 'push' | null
  >(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [showDrivePicker, setShowDrivePicker] = useState<boolean>(false);
  const [manualSheetUrl, setManualSheetUrl] = useState<string>(
    syncConfig.spreadsheetUrl || ''
  );
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pdfMeta = parseGuideDateInfo(fixedTexts.validityText);
  const linkedSpreadsheetId =
    syncConfig.driveSpreadsheetId ||
    extractGoogleSheetInfo(syncConfig.spreadsheetUrl || '').spreadsheetId ||
    '';
  const linkedSpreadsheetUrl = linkedSpreadsheetId
    ? getSpreadsheetEditUrl(linkedSpreadsheetId)
    : syncConfig.spreadsheetUrl || '';
  const linkedTitle = syncConfig.driveSpreadsheetName || BASE_SPREADSHEET_TITLE;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyAction('file');
    setStatusBanner(null);
    try {
      const { items: parsedItems, fixedTexts: parsedFixed, sheetNames } =
        await parseSpreadsheetFile(file, fixedTexts);
      if (parsedItems.length === 0) {
        throw new Error(
          `El archivo "${file.name}" (${sheetNames.join(', ')}) no contiene renglones de centros de consumo en formato Maestra (Columnas A-P).`
        );
      }
      await onImportBulkData(
        parsedItems,
        parsedFixed,
        `Archivo "${file.name}" importado y guardado en la base (${parsedItems.length} centros)`
      );
      setStatusBanner({
        type: 'success',
        text: `Se importaron ${parsedItems.length} centros desde "${file.name}" y se sobreescribió el archivo base automáticamente.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error al procesar el archivo.',
      });
    } finally {
      setBusyAction(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSearchDriveSheets = async () => {
    if (!googleToken) {
      await onGoogleLogin();
      return;
    }
    setBusyAction('search');
    setStatusBanner(null);
    try {
      const files = await findBaseSpreadsheetsInDrive(googleToken);
      setDriveFiles(files);
      setShowDrivePicker(true);
      if (files.length === 0) {
        setStatusBanner({
          type: 'error',
          text: 'No se encontraron hojas de cálculo en tu Google Drive. Puedes crear el archivo base directamente.',
        });
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudieron consultar tus hojas en Google Drive.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectDriveSpreadsheet = async (file: DriveFileSummary) => {
    setShowDrivePicker(false);
    setManualSheetUrl(file.webViewLink);
    await onRecordWorkspaceLog({
      direction: 'import',
      status: 'success',
      message: `Archivo base de Google Sheets vinculado: "${file.name}"`,
      spreadsheetUrl: file.webViewLink,
      driveSpreadsheetId: file.id,
      driveSpreadsheetName: file.name,
    });
    setStatusBanner({
      type: 'success',
      text: `Archivo base "${file.name}" vinculado. Ahora puedes abrirlo, leerlo o sobreescribirlo con tus cambios.`,
    });
  };

  const handleLinkManualUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const { spreadsheetId } = extractGoogleSheetInfo(manualSheetUrl);
    if (!spreadsheetId) {
      setStatusBanner({
        type: 'error',
        text: 'Ingresa una URL válida de Google Sheets (https://docs.google.com/spreadsheets/d/...).',
      });
      return;
    }
    const cleanUrl = getSpreadsheetEditUrl(spreadsheetId);
    setManualSheetUrl(cleanUrl);
    await onRecordWorkspaceLog({
      direction: 'import',
      status: 'success',
      message: `Archivo base de Google Sheets vinculado por enlace (${spreadsheetId})`,
      spreadsheetUrl: cleanUrl,
      driveSpreadsheetId: spreadsheetId,
      driveSpreadsheetName: BASE_SPREADSHEET_TITLE,
    });
    setStatusBanner({
      type: 'success',
      text: 'Enlace al archivo base guardado correctamente.',
    });
  };

  const handleCreateBaseSheet = async () => {
    if (!googleToken) {
      await onGoogleLogin();
      return;
    }
    setBusyAction('create');
    setStatusBanner(null);
    try {
      const created = await createBaseSpreadsheetInDrive(googleToken, items, fixedTexts);
      setManualSheetUrl(created.spreadsheetUrl);
      await onRecordWorkspaceLog({
        direction: 'push',
        status: 'success',
        message: `Archivo base "${created.title}" creado en Google Drive/Sheets con ${items.length} centros`,
        spreadsheetUrl: created.spreadsheetUrl,
        driveSpreadsheetId: created.spreadsheetId,
        driveSpreadsheetName: created.title,
        clearPending: true,
      });
      setStatusBanner({
        type: 'success',
        text: `Archivo base "${created.title}" creado en Google Sheets y sincronizado con tus cambios actuales.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo crear el archivo base en Google Sheets.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePullFromGoogleSheet = async () => {
    if (!googleToken) {
      await onGoogleLogin();
      return;
    }
    if (!linkedSpreadsheetId) {
      setStatusBanner({
        type: 'error',
        text: 'Primero vincula o crea tu archivo base de Google Sheets.',
      });
      return;
    }
    setBusyAction('pull');
    setStatusBanner(null);
    try {
      const pulled = await readBaseSpreadsheet(
        googleToken,
        linkedSpreadsheetId,
        fixedTexts
      );
      await onImportBulkData(
        pulled.items,
        pulled.fixedTexts,
        `Cargados ${pulled.items.length} centros desde "${pulled.title}" (Google Sheets)`,
        {
          spreadsheetUrl: pulled.spreadsheetUrl,
          driveSpreadsheetId: pulled.spreadsheetId,
          driveSpreadsheetName: pulled.title,
          lastSyncedAt: new Date().toISOString(),
          pendingRemoteSync: false,
        }
      );
      setStatusBanner({
        type: 'success',
        text: `Se cargaron ${pulled.items.length} centros desde "${pulled.title}" y quedaron guardados al abrir la app.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo leer el archivo base en Google Sheets.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmOverwriteGoogleSheet = async () => {
    if (!googleToken || !linkedSpreadsheetId) return;
    setBusyAction('push');
    setStatusBanner(null);
    try {
      const res = await overwriteBaseSpreadsheet(
        googleToken,
        linkedSpreadsheetId,
        items,
        fixedTexts
      );
      setConfirmOverwriteOpen(false);
      await onRecordWorkspaceLog({
        direction: 'push',
        status: 'success',
        message: `Archivo base "${res.title}" sobreescrito en Google Sheets (${items.length} centros, vigencia ${fixedTexts.validityText})`,
        spreadsheetUrl: res.spreadsheetUrl,
        driveSpreadsheetId: res.spreadsheetId,
        driveSpreadsheetName: res.title,
        clearPending: true,
      });
      setStatusBanner({
        type: 'success',
        text: `Archivo base "${res.title}" sobreescrito en Google Sheets con éxito.`,
      });
    } catch (err) {
      setConfirmOverwriteOpen(false);
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Error al sobreescribir el archivo base en Google Sheets.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const formattedUpdatedAt = new Date(updatedAt).toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const matrixRowCount = toMasterSheetMatrix(items).length - 1;

  return (
    <div className="max-w-5xl mx-auto px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1a1a1a] pb-5">
        <div>
          <span className="font-mono-tabular text-[10px] uppercase tracking-[0.15em] text-[#666666] block mb-1">
            Módulo 04 · Google Sheets &amp; Archivo Base
          </span>
          <h1 className="text-2xl font-extrabold text-[#1a1a1a] tracking-tight">
            Google Sheets &amp; Archivo Base
          </h1>
          <p className="text-xs text-[#666666] mt-1">
            Accede al archivo base, conserva automáticamente cada cambio al reabrir la aplicación y sincroniza con Google Sheets y Google Drive.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportMasterCsv(items, fixedTexts.validityText)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1a1a1a] bg-white border border-[#e0e0e0] hover:border-[#1a1a1a] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar CSV
          </button>
          <a
            href="/api/base-file/download"
            download="BASE_MAESTRA_-_GUIA_DE_CONSUMO_GOC.xlsx"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white bg-[#000000] hover:bg-[#262626] transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Descargar Archivo Base (.xlsx)
          </a>
        </div>
      </div>

      {statusBanner && (
        <div
          role="status"
          className={`p-3.5 border text-xs font-medium flex items-center justify-between gap-3 ${
            statusBanner.type === 'success'
              ? 'bg-white border-[#1a1a1a] text-[#1a1a1a]'
              : 'bg-red-50 border-red-300 text-red-700'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            aria-label="Cerrar aviso"
            onClick={() => setStatusBanner(null)}
            className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 01. Persisted Base File + Google Account & Google Sheets Access */}
      <section className="bg-white border border-[#e0e0e0] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efefef] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#1a1a1a]" />
              <h2 className="text-sm font-bold text-[#1a1a1a]">
                Archivo Base Persistente (BASE_MAESTRA_-_GUIA_DE_CONSUMO_GOC)
              </h2>
            </div>
            <p className="text-xs text-[#666666]">
              Cada edición en la guía sobreescribe automáticamente el archivo base guardado ({matrixRowCount} centros · vigencia{' '}
              <span className="font-semibold text-[#1a1a1a]">{fixedTexts.validityText}</span> · última actualización{' '}
              <span className="font-mono-tabular">{formattedUpdatedAt}</span>). Al abrir la página siempre se cargan estos cambios.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {googleUser && googleToken ? (
              <div className="flex items-center gap-3 bg-[#f7f7f7] border border-[#e0e0e0] px-3 py-1.5">
                <div className="text-right">
                  <div className="text-[11px] font-bold text-[#1a1a1a]">
                    {googleUser.displayName || 'Cuenta Google Conectada'}
                  </div>
                  <div className="text-[10.5px] text-[#666666]">{googleUser.email}</div>
                </div>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  title="Desconectar cuenta de Google"
                  className="p-1.5 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <GoogleSignInButton
                onClick={onGoogleLogin}
                loading={googleLoggingIn}
                label="Sign in with Google"
              />
            )}
          </div>
        </div>

        {/* Linked Google Sheet Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="border border-[#e0e0e0] bg-[#fafafa] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#666666]">
                Google Sheets · Archivo Base en la Nube
              </span>
              {linkedSpreadsheetId && syncConfig.pendingRemoteSync && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5">
                  <AlertTriangle className="w-3 h-3" />
                  Cambios pendientes por sobreescribir
                </span>
              )}
              {linkedSpreadsheetId && !syncConfig.pendingRemoteSync && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5">
                  <CheckCircle2 className="w-3 h-3" />
                  Sincronizado
                </span>
              )}
            </div>

            {linkedSpreadsheetId ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 bg-white border border-[#e0e0e0] px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1a1a1a] truncate">
                      {linkedTitle}
                    </div>
                    <div className="text-[10.5px] font-mono-tabular text-[#666666] truncate">
                      ID: {linkedSpreadsheetId}
                    </div>
                  </div>
                  <a
                    href={linkedSpreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-[#1a1a1a] bg-white border border-[#1a1a1a] hover:bg-[#1a1a1a] hover:text-white transition-colors shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Abrir archivo base
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handlePullFromGoogleSheet}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1a1a1a] bg-white border border-[#d4d4d4] hover:border-[#1a1a1a] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${busyAction === 'pull' ? 'animate-spin' : ''}`}
                    />
                    {busyAction === 'pull'
                      ? 'Leyendo...'
                      : 'Leer desde Google Sheets'}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => {
                      if (!googleToken) {
                        onGoogleLogin();
                        return;
                      }
                      setConfirmOverwriteOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#000000] bg-[#52fd00] hover:bg-[#47db00] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Sobreescribir Google Sheet Base
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleSearchDriveSheets}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-medium text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
                  >
                    <Search className="w-3 h-3" />
                    Cambiar hoja
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#666666]">
                  Conecta tu cuenta de Google para abrir, leer o crear el archivo base{' '}
                  <span className="font-semibold text-[#1a1a1a]">
                    {BASE_SPREADSHEET_TITLE}
                  </span>{' '}
                  directamente en Google Sheets.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleSearchDriveSheets}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1a1a1a] bg-white border border-[#1a1a1a] hover:bg-[#1a1a1a] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Search className="w-3.5 h-3.5" />
                    {busyAction === 'search'
                      ? 'Buscando en Drive...'
                      : 'Buscar archivo base en Google Drive'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleCreateBaseSheet}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#000000] bg-[#52fd00] hover:bg-[#47db00] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    {busyAction === 'create'
                      ? 'Creando hoja...'
                      : 'Crear archivo base en Google Sheets'}
                  </button>
                </div>
              </div>
            )}

            {/* Manual link binder */}
            <form onSubmit={handleLinkManualUrl} className="pt-2 border-t border-[#e5e5e5] flex gap-2">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-[#888888] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={manualSheetUrl}
                  onChange={(e) => setManualSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full pl-8 pr-3 py-1.5 text-[11px] bg-white border border-[#d4d4d4] focus:outline-none focus:border-[#1a1a1a]"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 text-[11px] font-semibold bg-white border border-[#d4d4d4] hover:border-[#1a1a1a] text-[#1a1a1a] cursor-pointer whitespace-nowrap"
              >
                Vincular URL
              </button>
            </form>

            {showDrivePicker && driveFiles.length > 0 && (
              <div className="border border-[#1a1a1a] bg-white p-3 space-y-2 max-h-48 overflow-y-auto">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#1a1a1a]">
                  <span>Selecciona tu archivo base en Google Drive:</span>
                  <button
                    type="button"
                    onClick={() => setShowDrivePicker(false)}
                    className="text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="divide-y divide-[#efefef]">
                  {driveFiles.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => handleSelectDriveSpreadsheet(file)}
                      className="w-full text-left py-2 px-2 hover:bg-[#f5f5f5] flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="font-semibold text-[#1a1a1a] truncate">
                        {file.name}
                      </span>
                      <span className="text-[10.5px] font-mono-tabular text-[#666666] shrink-0">
                        Vincular →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* PDF Target Drive Folder Summary */}
          <div className="border border-[#e0e0e0] bg-[#fafafa] p-4 space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#666666] block">
                Google Drive · Carpeta de Exportación PDF
              </span>
              <div className="bg-white border border-[#e0e0e0] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1a1a1a]">
                    Subcarpeta automática del año: {pdfMeta.year}
                  </span>
                  <a
                    href={TARGET_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1a1a1a] underline underline-offset-4 decoration-[#52fd00] decoration-2"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Abrir carpeta Drive ↗
                  </a>
                </div>
                <div className="text-[11px] text-[#666666]">
                  Nombre generado al exportar PDF:
                </div>
                <div className="font-mono-tabular text-[11px] font-semibold text-[#1a1a1a] bg-[#f4f4f4] px-2.5 py-1.5 border border-[#e5e5e5] break-all">
                  {pdfMeta.year}/{pdfMeta.filename}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e5e5e5] text-[11px] text-[#666666]">
              <span>Respaldo Excel local siempre actualizado al instante</span>
              <button
                type="button"
                onClick={() => exportMasterWorkbookXlsx(items, fixedTexts)}
                className="font-semibold text-[#1a1a1a] underline underline-offset-4 hover:opacity-75 cursor-pointer shrink-0"
              >
                Copia semanal (.xlsx)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 02. Excel / CSV File Upload */}
      <section className="bg-white border border-[#e0e0e0] p-6 flex flex-col justify-between space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Subir Archivo Excel (.xlsx) o CSV
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Selecciona tu archivo Excel (.xlsx) o CSV para cargar la guía. Detecta automáticamente las pestañas &ldquo;Maestra&rdquo; y &ldquo;Textos fijos&rdquo; y actualiza el archivo base automáticamente.
          </p>
        </div>

        <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center bg-slate-50/60 space-y-3">
          <Upload className="w-6 h-6 text-slate-400 mx-auto" />
          <div className="text-xs text-slate-600">
            Formatos soportados: <span className="font-semibold">.xlsx, .xls, .csv, .tsv</span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.tsv"
            onChange={handleFileUpload}
            disabled={busyAction !== null}
            className="hidden"
            id="spreadsheet-file-upload"
          />
          <label
            htmlFor="spreadsheet-file-upload"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
          >
            {busyAction === 'file'
              ? 'Procesando archivo...'
              : 'Seleccionar archivo de hoja de cálculo'}
          </label>
        </div>
      </section>

      {/* 03. Sync / Import History Log */}
      <section className="bg-white border border-[#e0e0e0] p-6 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          Bitácora de Archivo Base y Sincronización
        </h2>
        <div className="divide-y divide-slate-100">
          {syncHistory.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">Sin eventos registrados todavía.</p>
          ) : (
            syncHistory.slice(0, 10).map((entry) => (
              <div
                key={entry.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 text-slate-800">
                  <span className="font-semibold">
                    {entry.direction === 'push'
                      ? 'Guardado → Google Workspace'
                      : entry.direction === 'pull'
                        ? 'Lectura ← Google Sheets'
                        : entry.direction === 'export'
                          ? 'PDF → Google Drive'
                          : 'Archivo Base Actualizado'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className={entry.status === 'error' ? 'text-red-600' : 'text-slate-600'}>
                    {entry.message}
                  </span>
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {new Date(entry.timestamp).toLocaleString('es-MX', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Mandatory User Confirmation Modal before overwriting Google Sheets */}
      {confirmOverwriteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 no-print">
          <div className="w-full max-w-md bg-white border border-[#1a1a1a] shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#e0e0e0] pb-3">
              <div>
                <span className="font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[#666666] block">
                  Confirmación requerida · Google Sheets
                </span>
                <h3 className="text-base font-bold text-[#1a1a1a]">
                  ¿Sobreescribir archivo base?
                </h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar confirmación"
                onClick={() => setConfirmOverwriteOpen(false)}
                className="p-1 text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-[#333333] space-y-2 leading-relaxed">
              <p>
                Se reemplazarán los datos actuales de las pestañas{' '}
                <strong>Instrucciones</strong>, <strong>Maestra</strong> y{' '}
                <strong>Textos fijos</strong> en el archivo de Google Sheets:
              </p>
              <div className="bg-[#f5f5f5] border border-[#e0e0e0] p-3 space-y-1">
                <div className="font-bold text-[#1a1a1a]">{linkedTitle}</div>
                <div className="text-[11px] text-[#666666]">
                  Registros: {items.length} centros · Vigencia: {fixedTexts.validityText}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e0e0e0]">
              <button
                type="button"
                disabled={busyAction === 'push'}
                onClick={() => setConfirmOverwriteOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#666666] hover:text-[#1a1a1a] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyAction === 'push'}
                onClick={handleConfirmOverwriteGoogleSheet}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#000000] bg-[#52fd00] hover:bg-[#47db00] cursor-pointer disabled:opacity-50"
              >
                {busyAction === 'push'
                  ? 'Sobreescribiendo...'
                  : 'Confirmar y sobreescribir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
