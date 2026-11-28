import { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Archive,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  FolderCheck,
  FolderInput,
  FolderSync,
  HardDrive,
  MonitorSmartphone,
  RefreshCw,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type {
  DropboxEntry,
  DropboxStatusResponse,
  DropboxStorageQuota,
} from '../services/dropbox';
import type { DriveFileSummary, DriveStorageQuota } from '../services/googleDrive';
import type { FolderItem, LibraryFile, LibrarySettings, SyncMode } from '../types/library';
import { formatBytes, formatExactDateTime } from '../utils/formatters';
import { PWAInstallButton } from './PWAInstallButton';
import type { LocalStorageStats } from './StorageQuotaWidget';

interface CloudConnectionsViewProps {
  settings: LibrarySettings;
  onUpdateSettings: (next: LibrarySettings) => Promise<void>;
  localStats: LocalStorageStats;
  googleUser: User | null;
  googleNeedsAuth: boolean;
  isLoggingInGoogle: boolean;
  driveQuota: DriveStorageQuota | null;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  driveFiles: DriveFileSummary[];
  loadingDriveFiles: boolean;
  onRefreshDriveFiles: () => Promise<void>;
  onImportDriveFile: (driveFile: DriveFileSummary, folderId: string) => Promise<void>;
  onRequestDeleteDriveFile: (driveFile: DriveFileSummary) => void;
  dropboxStatus: DropboxStatusResponse | null;
  dropboxQuota: DropboxStorageQuota | null;
  dropboxFiles: DropboxEntry[];
  loadingDropboxFiles: boolean;
  onConnectDropbox: () => Promise<void>;
  onDisconnectDropbox: () => Promise<void>;
  onRefreshDropboxFiles: () => Promise<void>;
  onRequestDeleteDropboxFile: (entry: DropboxEntry) => void;
  folders: FolderItem[];
  pendingSyncFiles: LibraryFile[];
  isSyncingBatch: boolean;
  onSyncPendingAll: () => Promise<void>;
  onExportBackupZip: () => Promise<void>;
  onImportBackupZip: (file: File) => Promise<void>;
  diskVaultSupported: boolean;
  diskFolderName: string | null;
  diskPermissionState: PermissionState | 'none';
  diskLastSyncedAt: string | null;
  isSyncingDisk: boolean;
  onConnectDiskFolder: () => Promise<void>;
  onReconnectDiskPermission: () => Promise<void>;
  onSyncDiskNow: () => Promise<void>;
  onDisconnectDiskFolder: () => Promise<void>;
  onRestoreFromLocalDirectoryFiles: (files: FileList) => Promise<void>;
}

function QuotaMeter({ used, total }: { used: number; total: number | null }) {
  if (!total || total <= 0) {
    return <div className="h-1.5 w-full rounded-full bg-zinc-200" />;
  }
  const pct = Math.min(100, Math.max(2, Math.round((used / total) * 100)));
  const colorClass =
    pct >= 90 ? 'bg-rose-600' : pct >= 75 ? 'bg-amber-500' : 'bg-blue-600';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
      <div className={`h-full rounded-full ${colorClass}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function CloudConnectionsView({
  settings,
  onUpdateSettings,
  localStats,
  googleUser,
  googleNeedsAuth,
  isLoggingInGoogle,
  driveQuota,
  onGoogleLogin,
  onGoogleLogout,
  driveFiles,
  loadingDriveFiles,
  onRefreshDriveFiles,
  onImportDriveFile,
  onRequestDeleteDriveFile,
  dropboxStatus,
  dropboxQuota,
  dropboxFiles,
  loadingDropboxFiles,
  onConnectDropbox,
  onDisconnectDropbox,
  onRefreshDropboxFiles,
  onRequestDeleteDropboxFile,
  folders,
  pendingSyncFiles,
  isSyncingBatch,
  onSyncPendingAll,
  onExportBackupZip,
  onImportBackupZip,
  diskVaultSupported,
  diskFolderName,
  diskPermissionState,
  diskLastSyncedAt,
  isSyncingDisk,
  onConnectDiskFolder,
  onReconnectDiskPermission,
  onSyncDiskNow,
  onDisconnectDiskFolder,
  onRestoreFromLocalDirectoryFiles,
}: CloudConnectionsViewProps) {
  const isOnline = useOnlineStatus();
  const [importTargetFolderId, setImportTargetFolderId] = useState(folders[0]?.id || '');
  const [importingId, setImportingId] = useState<string | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [importingBackup, setImportingBackup] = useState(false);
  const [restoringFolder, setRestoringFolder] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const localDirRestoreRef = useRef<HTMLInputElement>(null);

  const handleDefaultModeChange = async (mode: SyncMode) => {
    await onUpdateSettings({
      ...settings,
      defaultSyncMode: mode,
    });
  };

  const handleImport = async (df: DriveFileSummary) => {
    const target = importTargetFolderId || folders[0]?.id;
    if (!target) return;
    setImportingId(df.id);
    try {
      await onImportDriveFile(df, target);
    } finally {
      setImportingId(null);
    }
  };

  const localRemaining =
    localStats.browserQuota !== null && localStats.browserUsage !== null
      ? Math.max(0, localStats.browserQuota - localStats.browserUsage)
      : null;

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6 lg:p-8">
      <div className="flex flex-col gap-2 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Nube y Espacio de Almacenamiento
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Consulta cuánto espacio disponible tienes en tu dispositivo, en tu Google Drive y en tu
            Dropbox. Cada usuario utiliza únicamente su propia cuenta.
          </p>
        </div>

        <button
          type="button"
          onClick={onSyncPendingAll}
          disabled={isSyncingBatch || pendingSyncFiles.length === 0}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-40"
        >
          <FolderSync className="h-3.5 w-3.5" />
          {isSyncingBatch
            ? 'Sincronizando...'
            : `Sincronizar pendientes (${pendingSyncFiles.length})`}
        </button>
      </div>

      {/* 3-Column Storage Summary Strip */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-900">
              <HardDrive className="h-4 w-4 text-zinc-500" />
              Este equipo (Local)
            </span>
            <span className="font-mono tabular-nums text-zinc-500">
              {formatBytes(localStats.libraryBytes)} en biblioteca
            </span>
          </div>
          <QuotaMeter
            used={localStats.browserUsage ?? localStats.libraryBytes}
            total={localStats.browserQuota}
          />
          <p className="font-mono text-xs tabular-nums text-zinc-700">
            {localRemaining !== null && localStats.browserQuota !== null
              ? `${formatBytes(localRemaining)} libres de ${formatBytes(localStats.browserQuota)}`
              : 'Disponible sin conexión'}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-900">
              <Cloud className="h-4 w-4 text-blue-600" />
              Google Drive
            </span>
            <span className="text-zinc-500">
              {!googleNeedsAuth && googleUser ? 'Tu cuenta' : 'No conectado'}
            </span>
          </div>
          {!googleNeedsAuth && googleUser ? (
            driveQuota ? (
              <>
                <QuotaMeter used={driveQuota.usage} total={driveQuota.limit} />
                <p className="font-mono text-xs tabular-nums text-zinc-700">
                  {driveQuota.remaining !== null && driveQuota.limit !== null
                    ? `${formatBytes(driveQuota.remaining)} libres de ${formatBytes(driveQuota.limit)}`
                    : `${formatBytes(driveQuota.usage)} usados`}
                </p>
              </>
            ) : (
              <p className="text-xs text-zinc-500">Consultando cuota disponible...</p>
            )
          ) : (
            <p className="text-xs text-zinc-500">
              Conecta tu cuenta abajo cuando quieras usar copia automática.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-900">
              <Cloud className="h-4 w-4 text-zinc-600" />
              Dropbox
            </span>
            <span className="text-zinc-500">
              {dropboxStatus?.connected ? 'Tu cuenta' : 'No conectado'}
            </span>
          </div>
          {dropboxStatus?.connected ? (
            dropboxQuota ? (
              <>
                <QuotaMeter used={dropboxQuota.used} total={dropboxQuota.allocated} />
                <p className="font-mono text-xs tabular-nums text-zinc-700">
                  {`${formatBytes(dropboxQuota.remaining)} libres de ${formatBytes(dropboxQuota.allocated)}`}
                </p>
              </>
            ) : (
              <p className="text-xs text-zinc-500">Consultando cuota disponible...</p>
            )
          ) : (
            <p className="text-xs text-zinc-500">
              Conexión opcional para respaldo en tu Dropbox personal.
            </p>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900">
              Modo predeterminado al crear carpetas nuevas
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Elige si prefieres que todo se quede únicamente en tu dispositivo por defecto o que
              se respalde automáticamente en tu nube conectada.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => handleDefaultModeChange('local')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                settings.defaultSyncMode === 'local'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              Solo en este equipo
            </button>
            <button
              type="button"
              onClick={() => handleDefaultModeChange('auto-cloud')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                settings.defaultSyncMode === 'auto-cloud'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              Copia automática en nube
            </button>
          </div>
        </div>
      </section>

      {/* Offline App / PWA Installability Card */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                <MonitorSmartphone className="h-4 w-4 text-blue-600" />
                Aplicación local y uso sin internet
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                  isOnline
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {isOnline ? (
                  <>
                    <Wifi className="h-3 w-3" />
                    Conectado a internet
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3" />
                    Sin internet (modo local activo)
                  </>
                )}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-zinc-600">
              Nubeteca guarda la aplicación en caché local (Service Worker) para abrirse y
              funcionar sin conexión en computadora o celular. Tus archivos, carpetas, notas,
              recordatorios y vistas previas de PDF y Word funcionan 100% en local; las subidas a
              Drive o Dropbox quedan en cola hasta que vuelva el internet.
            </p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton variant="card" />
          </div>
        </div>
      </section>

      {/* Persistent Local Disk Folder (Survives Chrome Wipe) */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <input
          ref={localDirRestoreRef}
          type="file"
          webkitdirectory=""
          multiple
          className="hidden"
          onChange={async (e) => {
            const list = e.target.files;
            if (!list || list.length === 0) return;
            setRestoringFolder(true);
            try {
              await onRestoreFromLocalDirectoryFiles(list);
            } finally {
              setRestoringFolder(false);
              e.target.value = '';
            }
          }}
        />
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                <FolderCheck className="h-4 w-4 text-emerald-600" />
                Carpeta propia en tu computadora (persistente)
              </h2>
              {diskFolderName && (
                <span className="font-mono text-xs text-emerald-700">
                  · Vinculada: {diskFolderName}
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-zinc-600">
              Elige una carpeta fija en tu disco duro (por ejemplo <span className="font-mono">Documentos/Nubeteca</span>).
              Todos tus archivos, subcarpetas, notas, etiquetas y recordatorios se guardarán ahí
              automáticamente. Si borras los datos de Chrome o cambias de equipo, al volver solo
              seleccionas esa misma carpeta para reconectar y recuperar todo.
            </p>
            {diskLastSyncedAt && (
              <p className="font-mono text-[11px] tabular-nums text-zinc-500">
                Último guardado en disco: {formatExactDateTime(diskLastSyncedAt)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {diskFolderName && diskPermissionState === 'prompt' && (
              <button
                type="button"
                onClick={onReconnectDiskPermission}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconectar permiso
              </button>
            )}

            {diskFolderName && diskPermissionState === 'granted' && (
              <>
                <button
                  type="button"
                  disabled={isSyncingDisk}
                  onClick={onSyncDiskNow}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  <FolderSync className="h-3.5 w-3.5" />
                  {isSyncingDisk ? 'Guardando...' : 'Sincronizar ahora'}
                </button>
                <button
                  type="button"
                  onClick={onDisconnectDiskFolder}
                  className="whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Desvincular
                </button>
              </>
            )}

            {diskVaultSupported && (
              <button
                type="button"
                onClick={onConnectDiskFolder}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium ${
                  diskFolderName
                    ? 'border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                <HardDrive className="h-3.5 w-3.5" />
                {diskFolderName ? 'Cambiar carpeta' : 'Elegir o reconectar carpeta'}
              </button>
            )}

            <button
              type="button"
              disabled={restoringFolder}
              onClick={() => localDirRestoreRef.current?.click()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
              title="Compatible con todos los navegadores e iframes"
            >
              <FolderInput className="h-3.5 w-3.5" />
              {restoringFolder ? 'Restaurando...' : 'Restaurar desde carpeta'}
            </button>
          </div>
        </div>
      </section>

      {/* Portable .ZIP Library Backup & Restore */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5">
        <input
          ref={backupInputRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            setImportingBackup(true);
            try {
              await onImportBackupZip(file);
            } finally {
              setImportingBackup(false);
            }
          }}
        />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <Archive className="h-4 w-4 text-blue-600" />
              Respaldo portátil de toda la biblioteca (.zip)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Descarga un paquete único con todas tus carpetas reales, documentos, notas,
              etiquetas, recordatorios e historial de versiones para abrirlo en otro equipo o
              restaurarlo después sin depender de la nube.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingBackup}
              onClick={async () => {
                setExportingBackup(true);
                try {
                  await onExportBackupZip();
                } finally {
                  setExportingBackup(false);
                }
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exportingBackup ? 'Empaquetando .zip...' : 'Exportar respaldo .zip'}
            </button>
            <button
              type="button"
              disabled={importingBackup}
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {importingBackup ? 'Restaurando...' : 'Importar respaldo .zip'}
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">Google Drive</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Respaldo y carga automática de carpetas y documentos en tu cuenta de Google.
                </p>
              </div>
              {!googleNeedsAuth && googleUser ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Conectado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                  <CloudOff className="h-3.5 w-3.5" />
                  Desconectado
                </span>
              )}
            </div>

            {!googleNeedsAuth && googleUser ? (
              <div className="mt-4 flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-900">
                    {googleUser.displayName || 'Usuario de Google'}
                  </p>
                  <p className="truncate font-mono text-[11px] text-zinc-500">
                    {googleUser.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="whitespace-nowrap shrink-0 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  Desconectar
                </button>
              </div>
            ) : (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={onGoogleLogin}
                  disabled={isLoggingInGoogle}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isLoggingInGoogle ? 'Conectando...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            )}
          </div>

          {!googleNeedsAuth && googleUser && (
            <div className="mt-5 border-t border-zinc-100 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-zinc-900">
                  Archivos administrados en Drive
                </h3>
                <button
                  type="button"
                  onClick={onRefreshDriveFiles}
                  disabled={loadingDriveFiles}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingDriveFiles ? 'animate-spin' : ''}`} />
                  Actualizar
                </button>
              </div>

              {folders.length > 0 && driveFiles.length > 0 && (
                <div className="mt-2.5 flex items-center gap-2 text-xs text-zinc-600">
                  <span>Importar en:</span>
                  <select
                    value={importTargetFolderId}
                    onChange={(e) => setImportTargetFolderId(e.target.value)}
                    className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-800"
                  >
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="mt-3 max-h-56 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200">
                {driveFiles.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-zinc-500">
                    Aún no hay archivos de Nubeteca en tu Google Drive.
                  </p>
                ) : (
                  driveFiles
                    .filter((df) => df.mimeType !== 'application/vnd.google-apps.folder')
                    .map((df) => (
                      <div
                        key={df.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-zinc-800">{df.name}</p>
                          <p className="font-mono text-[11px] tabular-nums text-zinc-500">
                            {df.size ? formatBytes(Number(df.size)) : 'Archivo'} ·{' '}
                            {df.modifiedTime ? formatExactDateTime(df.modifiedTime) : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleImport(df)}
                            disabled={importingId === df.id}
                            title="Descargar a biblioteca local"
                            className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          {df.webViewLink && (
                            <a
                              href={df.webViewLink}
                              target="_blank"
                              rel="noreferrer"
                              title="Abrir en Google Drive"
                              className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-50"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onRequestDeleteDriveFile(df)}
                            title="Eliminar de Google Drive"
                            className="rounded-md border border-rose-200 bg-white p-1.5 text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          )}
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-900">Dropbox</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Sincronización automática de Nubeteca en la carpeta /BiblioArca de tu Dropbox.
                </p>
              </div>
              {dropboxStatus?.connected ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Conectado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                  <CloudOff className="h-3.5 w-3.5" />
                  {dropboxStatus?.configured ? 'Desconectado' : 'Opcional'}
                </span>
              )}
            </div>

            {dropboxStatus?.connected && dropboxStatus.account ? (
              <div className="mt-4 flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-900">
                    {dropboxStatus.account.name}
                  </p>
                  {dropboxStatus.account.email && (
                    <p className="truncate font-mono text-[11px] text-zinc-500">
                      {dropboxStatus.account.email}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onDisconnectDropbox}
                  className="whitespace-nowrap shrink-0 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  Desconectar
                </button>
              </div>
            ) : dropboxStatus?.configured ? (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={onConnectDropbox}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Cloud className="h-4 w-4" />
                  Conectar cuenta de Dropbox
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-600">
                <p className="font-medium text-zinc-800">
                  Activación de Dropbox (para administradores)
                </p>
                <p>
                  Para habilitar el botón de Dropbox en esta instancia, define{' '}
                  <code className="font-mono text-zinc-900">DROPBOX_CLIENT_ID</code> y{' '}
                  <code className="font-mono text-zinc-900">DROPBOX_CLIENT_SECRET</code> en
                  Secrets y agrega esta URL de redirección en Dropbox App Console:
                </p>
                <p className="break-all rounded border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-zinc-800">
                  {dropboxStatus?.callbackUrl || `${window.location.origin}/auth/dropbox/callback`}
                </p>
              </div>
            )}
          </div>

          {dropboxStatus?.connected && (
            <div className="mt-5 border-t border-zinc-100 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-zinc-900">Archivos en Dropbox</h3>
                <button
                  type="button"
                  onClick={onRefreshDropboxFiles}
                  disabled={loadingDropboxFiles}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingDropboxFiles ? 'animate-spin' : ''}`} />
                  Actualizar
                </button>
              </div>

              <div className="mt-3 max-h-56 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200">
                {dropboxFiles.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-zinc-500">
                    No hay archivos listados en Dropbox todavía.
                  </p>
                ) : (
                  dropboxFiles.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-800">{entry.name}</p>
                        <p className="truncate font-mono text-[11px] text-zinc-500">
                          {entry.path_display}
                          {entry.size ? ` · ${formatBytes(entry.size)}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteDropboxFile(entry)}
                        title="Eliminar de Dropbox"
                        className="shrink-0 rounded-md border border-rose-200 bg-white p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
