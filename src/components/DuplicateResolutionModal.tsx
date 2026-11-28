import { useState } from 'react';
import { Copy, History, RefreshCw, SkipForward, X } from 'lucide-react';
import type { LibraryFile } from '../types/library';
import { formatBytes, formatExactDateTime } from '../utils/formatters';
import { FileTypeBadge } from './FileTypeBadge';

export type DuplicateResolutionAction = 'replace-version' | 'keep-both' | 'skip';

export interface DuplicateCandidate {
  incomingFile: File;
  existingFile: LibraryFile;
  matchReason: 'same-name' | 'same-hash';
}

interface DuplicateResolutionModalProps {
  open: boolean;
  candidates: DuplicateCandidate[];
  currentIndex: number;
  folderName: string;
  onResolve: (action: DuplicateResolutionAction, applyToAll: boolean) => void;
  onCancelAll: () => void;
}

export function DuplicateResolutionModal({
  open,
  candidates,
  currentIndex,
  folderName,
  onResolve,
  onCancelAll,
}: DuplicateResolutionModalProps) {
  const [applyToAll, setApplyToAll] = useState(false);

  if (!open || currentIndex >= candidates.length) return null;

  const current = candidates[currentIndex];
  const remaining = candidates.length - currentIndex - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="duplicate-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <Copy className="h-4 w-4 text-amber-600" />
            <div>
              <h2 id="duplicate-modal-title" className="text-base font-semibold text-zinc-900">
                Archivo existente o duplicado detectado
              </h2>
              <p className="text-xs text-zinc-500">
                Carpeta: <strong className="text-zinc-700">{folderName}</strong>
                {candidates.length > 1 && ` · ${currentIndex + 1} de ${candidates.length}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelAll}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Cancelar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
            {current.matchReason === 'same-hash'
              ? `El contenido de "${current.incomingFile.name}" es idéntico (mismo hash SHA-256) al archivo "${current.existingFile.name}" que ya existe en esta carpeta.`
              : `Ya existe un archivo llamado "${current.existingFile.name}" en esta carpeta. Puedes conservar la versión anterior en el historial sin perderla.`}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <p className="text-[11px] font-semibold text-zinc-500">Archivo actual en biblioteca</p>
              <div className="mt-2 flex items-center gap-2">
                <FileTypeBadge
                  fileName={current.existingFile.name}
                  mimeType={current.existingFile.mimeType}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-900">
                    {current.existingFile.name}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-zinc-500">
                    {formatBytes(current.existingFile.size)}
                  </p>
                </div>
              </div>
              <p className="mt-2 font-mono text-[10px] tabular-nums text-zinc-500">
                Actualizado: {formatExactDateTime(current.existingFile.updatedAt)}
              </p>
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3">
              <p className="text-[11px] font-semibold text-blue-700">Archivo nuevo que estás subiendo</p>
              <div className="mt-2 flex items-center gap-2">
                <FileTypeBadge
                  fileName={current.incomingFile.name}
                  mimeType={current.incomingFile.type}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-900">
                    {current.incomingFile.name}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-zinc-500">
                    {formatBytes(current.incomingFile.size)}
                  </p>
                </div>
              </div>
              <p className="mt-2 font-mono text-[10px] tabular-nums text-zinc-500">
                Modificado: {formatExactDateTime(new Date(current.incomingFile.lastModified).toISOString())}
              </p>
            </div>
          </div>

          {remaining > 0 && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-800">
              <input
                type="checkbox"
                checked={applyToAll}
                onChange={(e) => setApplyToAll(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-blue-600"
              />
              Aplicar esta misma decisión a los {remaining} duplicado(s) restantes de esta carga
            </label>
          )}
        </div>

        <div className="mt-5 space-y-2 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={() => onResolve('replace-version', applyToAll)}
            className="flex w-full items-center justify-between gap-3 rounded-lg bg-zinc-900 px-3.5 py-2.5 text-left text-xs text-white hover:bg-zinc-800"
          >
            <span className="flex items-center gap-2 font-medium">
              <History className="h-4 w-4 shrink-0" />
              Reemplazar guardando la versión anterior
            </span>
            <span className="text-[11px] opacity-80">Conserva historial</span>
          </button>

          <button
            type="button"
            onClick={() => onResolve('keep-both', applyToAll)}
            className="flex w-full items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-left text-xs text-zinc-800 hover:bg-zinc-50"
          >
            <span className="flex items-center gap-2 font-medium">
              <RefreshCw className="h-4 w-4 shrink-0 text-blue-600" />
              Mantener ambos archivos
            </span>
            <span className="text-[11px] text-zinc-500">Renombra el nuevo</span>
          </button>

          <button
            type="button"
            onClick={() => onResolve('skip', applyToAll)}
            className="flex w-full items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-left text-xs text-zinc-600 hover:bg-zinc-50"
          >
            <span className="flex items-center gap-2 font-medium">
              <SkipForward className="h-4 w-4 shrink-0" />
              Omitir este archivo
            </span>
            <span className="text-[11px] text-zinc-400">No subir</span>
          </button>
        </div>
      </div>
    </div>
  );
}
