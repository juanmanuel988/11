import { Cloud, HardDrive } from 'lucide-react';
import type { DropboxStorageQuota } from '../services/dropbox';
import type { DriveStorageQuota } from '../services/googleDrive';
import { formatBytes } from '../utils/formatters';

export interface LocalStorageStats {
  libraryBytes: number;
  browserQuota: number | null;
  browserUsage: number | null;
}

interface StorageQuotaWidgetProps {
  localStats: LocalStorageStats;
  driveConnected: boolean;
  driveQuota: DriveStorageQuota | null;
  dropboxConnected: boolean;
  dropboxConfigured: boolean;
  dropboxQuota: DropboxStorageQuota | null;
  onConnectGoogle: () => void;
  onConnectDropbox: () => void;
  onOpenCloudTab: () => void;
}

function ProgressBar({
  used,
  total,
}: {
  used: number;
  total: number | null;
}) {
  if (!total || total <= 0) {
    return <div className="h-1 w-full rounded-full bg-zinc-200" />;
  }
  const pct = Math.min(100, Math.max(2, Math.round((used / total) * 100)));
  const barColor =
    pct >= 90 ? 'bg-rose-600' : pct >= 75 ? 'bg-amber-500' : 'bg-blue-600';

  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-200">
      <div
        className={`h-full rounded-full transition-all duration-200 ${barColor}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function StorageQuotaWidget({
  localStats,
  driveConnected,
  driveQuota,
  dropboxConnected,
  dropboxConfigured,
  dropboxQuota,
  onConnectGoogle,
  onConnectDropbox,
  onOpenCloudTab,
}: StorageQuotaWidgetProps) {
  const localRemaining =
    localStats.browserQuota !== null && localStats.browserUsage !== null
      ? Math.max(0, localStats.browserQuota - localStats.browserUsage)
      : null;

  return (
    <div className="space-y-3 border-t border-zinc-200 pt-4">
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-semibold text-zinc-500">Espacio disponible</p>
        <button
          type="button"
          onClick={onOpenCloudTab}
          className="text-[11px] font-medium text-blue-600 hover:underline"
        >
          Detalles
        </button>
      </div>

      {/* Local Storage */}
      <div className="space-y-1.5 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800">
            <HardDrive className="h-3.5 w-3.5 text-zinc-500" />
            En este equipo
          </span>
          <span className="font-mono text-[11px] tabular-nums text-zinc-600">
            {formatBytes(localStats.libraryBytes)}
          </span>
        </div>
        <ProgressBar
          used={localStats.browserUsage ?? localStats.libraryBytes}
          total={localStats.browserQuota}
        />
        <p className="font-mono text-[11px] tabular-nums text-zinc-500">
          {localRemaining !== null
            ? `${formatBytes(localRemaining)} libres en navegador`
            : 'Almacenado en este navegador'}
        </p>
      </div>

      {/* Google Drive */}
      <div className="space-y-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800">
            <Cloud className="h-3.5 w-3.5 text-blue-600" />
            Google Drive
          </span>
          {!driveConnected && (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="text-[11px] font-medium text-blue-600 hover:underline"
            >
              Conectar
            </button>
          )}
        </div>

        {driveConnected ? (
          driveQuota ? (
            <>
              <ProgressBar used={driveQuota.usage} total={driveQuota.limit} />
              <p className="font-mono text-[11px] tabular-nums text-zinc-600">
                {driveQuota.remaining !== null && driveQuota.limit !== null
                  ? `${formatBytes(driveQuota.remaining)} libres de ${formatBytes(driveQuota.limit)}`
                  : `${formatBytes(driveQuota.usage)} usados`}
              </p>
            </>
          ) : (
            <p className="text-[11px] text-zinc-500">Consultando espacio...</p>
          )
        ) : (
          <p className="text-[11px] text-zinc-500">
            Opcional · Conecta tu cuenta para ver tu espacio.
          </p>
        )}
      </div>

      {/* Dropbox */}
      <div className="space-y-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800">
            <Cloud className="h-3.5 w-3.5 text-zinc-500" />
            Dropbox
          </span>
          {!dropboxConnected && (
            <button
              type="button"
              onClick={dropboxConfigured ? onConnectDropbox : onOpenCloudTab}
              className="text-[11px] font-medium text-blue-600 hover:underline"
            >
              {dropboxConfigured ? 'Conectar' : 'Configurar'}
            </button>
          )}
        </div>

        {dropboxConnected ? (
          dropboxQuota ? (
            <>
              <ProgressBar used={dropboxQuota.used} total={dropboxQuota.allocated} />
              <p className="font-mono text-[11px] tabular-nums text-zinc-600">
                {`${formatBytes(dropboxQuota.remaining)} libres de ${formatBytes(dropboxQuota.allocated)}`}
              </p>
            </>
          ) : (
            <p className="text-[11px] text-zinc-500">Consultando espacio...</p>
          )
        ) : (
          <p className="text-[11px] text-zinc-500">
            Opcional · Tu propia cuenta de Dropbox.
          </p>
        )}
      </div>
    </div>
  );
}
