import { useState } from 'react';
import { Folder, RotateCcw, Trash2 } from 'lucide-react';
import type { FolderItem, LibraryFile } from '../types/library';
import { getDaysRemainingInTrash } from '../utils/fileHelpers';
import { formatBytes, formatExactDateTime } from '../utils/formatters';
import { FileTypeBadge } from './FileTypeBadge';

interface TrashViewProps {
  trashedFolders: FolderItem[];
  trashedFiles: LibraryFile[];
  allFolders: FolderItem[];
  onRestoreFolder: (folder: FolderItem) => Promise<void>;
  onRestoreFile: (file: LibraryFile) => Promise<void>;
  onPermanentDeleteFolder: (folder: FolderItem, alsoDeleteCloud: boolean) => Promise<void>;
  onPermanentDeleteFile: (file: LibraryFile, alsoDeleteCloud: boolean) => Promise<void>;
  onEmptyTrash: (alsoDeleteCloud: boolean) => Promise<void>;
}

export function TrashView({
  trashedFolders,
  trashedFiles,
  allFolders,
  onRestoreFolder,
  onRestoreFile,
  onPermanentDeleteFolder,
  onPermanentDeleteFile,
  onEmptyTrash,
}: TrashViewProps) {
  const [alsoDeleteCloud, setAlsoDeleteCloud] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const folderMap = new Map<string, FolderItem>();
  for (const f of allFolders) folderMap.set(f.id, f);

  // Only list root-level trashed folders (subfolders trashed with a parent restore with it)
  const topTrashedFolders = trashedFolders.filter(
    (f) => !f.deletedWithFolderId || f.deletedWithFolderId === f.id
  );
  // Files trashed directly (not hidden under a trashed folder)
  const standaloneTrashedFiles = trashedFiles.filter(
    (f) => !f.deletedWithFolderId && !f.parentFileId
  );

  const totalItems = topTrashedFolders.length + standaloneTrashedFiles.length;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
              Papelera de reciclaje
            </h1>
            <p className="mt-0.5 text-sm text-zinc-600">
              Los elementos eliminados se conservan 30 días en este equipo antes de borrarse
              automáticamente. Tus copias en la nube permanecen seguras salvo que marques eliminarlas.
            </p>
          </div>
          {totalItems > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              {confirmEmpty ? (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5">
                  <span className="text-xs font-medium text-rose-800">¿Confirmar vaciado?</span>
                  <button
                    type="button"
                    disabled={busyId === 'empty'}
                    onClick={async () => {
                      setBusyId('empty');
                      try {
                        await onEmptyTrash(alsoDeleteCloud);
                        setConfirmEmpty(false);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="rounded bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700"
                  >
                    Sí, vaciar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEmpty(false)}
                    className="rounded px-2 py-1 text-xs text-zinc-600 hover:bg-white"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmEmpty(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Vaciar papelera
                </button>
              )}
            </div>
          )}
        </div>

        {totalItems > 0 && (
          <label className="mt-4 flex cursor-pointer items-center gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={alsoDeleteCloud}
              onChange={(e) => setAlsoDeleteCloud(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-rose-600"
            />
            Al eliminar definitivamente, intentar borrar también las copias sincronizadas en Google
            Drive o Dropbox
          </label>
        )}
      </div>

      {totalItems === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
          <Trash2 className="mx-auto h-7 w-7 text-zinc-400" />
          <p className="mt-3 text-sm font-medium text-zinc-900">La papelera está vacía</p>
          <p className="mt-1 text-xs text-zinc-500">
            Cuando elimines archivos o carpetas, aparecerán aquí para poder recuperarlos si cambias de
            opinión.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {topTrashedFolders.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-white">
              <div className="border-b border-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-700">
                Carpetas en papelera ({topTrashedFolders.length})
              </div>
              <div className="divide-y divide-zinc-100">
                {topTrashedFolders.map((folder) => {
                  const insideFiles = trashedFiles.filter(
                    (f) => f.deletedWithFolderId === folder.id
                  ).length;
                  const daysLeft = getDaysRemainingInTrash(folder.deletedAt);
                  return (
                    <div
                      key={folder.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <Folder className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900">{folder.name}</p>
                          <p className="text-xs text-zinc-500">
                            <span className="font-mono tabular-nums">{insideFiles}</span> archivo(s)
                            · Se borra en{' '}
                            <span className="font-mono tabular-nums font-medium text-zinc-700">
                              {daysLeft}d
                            </span>
                            {folder.deletedAt && ` · Eliminada el ${formatExactDateTime(folder.deletedAt)}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === folder.id}
                          onClick={async () => {
                            setBusyId(folder.id);
                            try {
                              await onRestoreFolder(folder);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-blue-600" />
                          Restaurar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === folder.id}
                          onClick={async () => {
                            setBusyId(folder.id);
                            try {
                              await onPermanentDeleteFolder(folder, alsoDeleteCloud);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Borrar definitivo
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {standaloneTrashedFiles.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-white">
              <div className="border-b border-zinc-100 px-4 py-2.5 text-xs font-semibold text-zinc-700">
                Archivos en papelera ({standaloneTrashedFiles.length})
              </div>
              <div className="divide-y divide-zinc-100">
                {standaloneTrashedFiles.map((file) => {
                  const origFolder = folderMap.get(file.folderId);
                  const daysLeft = getDaysRemainingInTrash(file.deletedAt);
                  return (
                    <div
                      key={file.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileTypeBadge fileName={file.name} mimeType={file.mimeType} size="md" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900">{file.name}</p>
                          <p className="truncate text-xs text-zinc-500">
                            {origFolder ? origFolder.name : 'Biblioteca'} ·{' '}
                            <span className="font-mono tabular-nums">{formatBytes(file.size)}</span> ·
                            Quedan{' '}
                            <span className="font-mono tabular-nums font-medium text-zinc-700">
                              {daysLeft}d
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === file.id}
                          onClick={async () => {
                            setBusyId(file.id);
                            try {
                              await onRestoreFile(file);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-blue-600" />
                          Restaurar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === file.id}
                          onClick={async () => {
                            setBusyId(file.id);
                            try {
                              await onPermanentDeleteFile(file, alsoDeleteCloud);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Borrar definitivo
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
