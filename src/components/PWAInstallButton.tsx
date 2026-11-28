import { useState } from 'react';
import { CheckCircle2, Download, ExternalLink, MonitorSmartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'topbar' | 'card';
  onAfterClick?: () => void;
}

export function PWAInstallButton({ variant = 'sidebar', onAfterClick }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          App instalada (lista sin internet)
        </span>
      );
    }
    return null;
  }

  const handleAction = async () => {
    onAfterClick?.();
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const buttonNode =
    variant === 'topbar' ? (
      <button
        type="button"
        onClick={handleAction}
        title="Instalar Nubeteca en tu dispositivo para usarla como app local y sin internet"
        className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-900"
      >
        <Download className="h-3.5 w-3.5 text-blue-600" />
        <span className="hidden sm:inline">{isInstallable ? 'Instalar app' : 'App local'}</span>
      </button>
    ) : variant === 'card' ? (
      <button
        type="button"
        onClick={handleAction}
        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
      >
        <Download className="h-3.5 w-3.5" />
        {isInstallable ? 'Instalar app en este dispositivo' : 'Cómo instalar como app local'}
      </button>
    ) : (
      <button
        type="button"
        onClick={handleAction}
        title="Instalar Nubeteca en tu computadora o celular para usarla incluso sin internet"
        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
      >
        <span className="flex items-center gap-2">
          <MonitorSmartphone className="h-3.5 w-3.5 text-blue-600" />
          <span>{isInstallable ? 'Instalar app (offline)' : 'Instalar como app'}</span>
        </span>
        {isInstallable && (
          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
            1 clic
          </span>
        )}
      </button>
    );

  return (
    <>
      {buttonNode}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <MonitorSmartphone className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-zinc-900">
                  Instalar Nubeteca para usarla sin internet
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5 text-xs leading-relaxed text-zinc-700">
              {isIOS ? (
                <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5">
                  <p className="font-semibold text-zinc-900">En iPhone o iPad (Safari):</p>
                  <ol className="list-inside list-decimal space-y-1 text-zinc-600">
                    <li>
                      Toca el botón <strong>Compartir</strong> en la barra de Safari.
                    </li>
                    <li>
                      Desplázate y elige <strong>Agregar a inicio</strong>.
                    </li>
                    <li>Ábrela desde tu pantalla de inicio incluso sin conexión.</li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5">
                  <p className="font-semibold text-zinc-900">
                    En computadora o Android (Chrome / Edge):
                  </p>
                  {isInIframe && (
                    <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-amber-900">
                      Estás viendo la página dentro de un marco embebido. Para que aparezca la
                      instalación directa como aplicación de escritorio, ábrela primero en su propia
                      pestaña.
                    </p>
                  )}
                  <ol className="list-inside list-decimal space-y-1 text-zinc-600">
                    <li>
                      Abre esta página en una pestaña normal de <strong>Chrome</strong> o{' '}
                      <strong>Edge</strong>.
                    </li>
                    <li>
                      Haz clic en el icono de <strong>Instalar</strong> en la barra de direcciones (o
                      en el menú <span className="font-mono">⋮</span> →{' '}
                      <strong>Instalar Nubeteca</strong>).
                    </li>
                    <li>
                      Se creará un acceso directo en tu escritorio o menú de aplicaciones y cargará
                      aun sin internet.
                    </li>
                  </ol>
                </div>
              )}

              <p className="text-[11px] text-zinc-500">
                Tus archivos, carpetas, notas, recordatorios y vistas previas de PDF/Word quedan
                almacenados localmente en tu equipo. Las copias en Google Drive o Dropbox solo se
                envían cuando vuelve la conexión.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                {isInIframe && typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Abrir en pestaña propia
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator({ pendingCloudCount = 0 }: { pendingCloudCount?: number }) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-950 shadow-md"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
      <span>
        Sin internet · Trabajando en modo local
        {pendingCloudCount > 0 ? ` (${pendingCloudCount} pendiente(s) para la nube)` : ''}
      </span>
    </div>
  );
}
