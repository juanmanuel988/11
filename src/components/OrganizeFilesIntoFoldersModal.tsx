import { useEffect, useMemo, useState } from 'react';
import { Folder, FolderOutput, Search, X } from 'lucide-react';
import type { FolderItem, LibraryFile } from '../types/library';
import { FileTypeBadge } from './FileTypeBadge';

interface OrganizeFilesIntoFoldersModalProps {
  open: boolean;
  files: LibraryFile[];
  folders: FolderItem[];
  preselectedFileIds: string[];
  onClose: () => void;
  onOrganize: (data: {
    fileIds: string[];
    stripExtension: boolean;
    reuseExisting: boolean;
  }) => Promise<void>;
}

function getFolderNameFromFile(fileName: string, stripExtension: boolean): string {
  if (!stripExtension) return fileName.trim() || 'Archivo';
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx > 0) {
    return fileName.slice(0, dotIdx).trim() || fileName;
  }
  return fileName.trim() || 'Archivo';
}

export function OrganizeFilesIntoFoldersModal({
  open,
  files,
  folders,
  preselectedFileIds,
  onClose,
  onOrganize,
}: OrganizeFilesIntoFoldersModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [stripExtension, setStripExtension] = useState(true);
  const [reuseExisting, setReuseExisting] = useState(true);
  const [filterText, setFilterText] = useState('');
  const [saving, setSaving] = useState(false);

  const eligibleFiles = useMemo(() => files.filter((f) => !f.parentFileId), [files]);

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  useEffect(() => {
    if (!open) return;
    setFilterText('');
    setStripExtension(true);
    setReuseExisting(true);
    const eligibleSet = new Set(eligibleFiles.map((f) => f.id));
    const initial = preselectedFileIds.filter((id) => eligibleSet.has(id));
    setSelectedIds(initial.length > 0 ? initial : eligibleFiles.map((f) => f.id));
  }, [open, preselectedFileIds, eligibleFiles]);

  const visibleFiles = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return eligibleFiles;
    return eligibleFiles.filter((f) => f.name.toLowerCase().includes(q));
  }, [eligibleFiles, filterText]);

  if (!open) return null;

  const selectedSet = new Set(selectedIds);
  const allVisibleSelected =
    visibleFiles.length > 0 && visibleFiles.every((f) => selectedSet.has(f.id));

  const toggleFile = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(visibleFiles.map((f) => f.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...visibleFiles.map((f) => f.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setSaving(true);
    try {
      await onOrganize({
        fileIds: selectedIds,
        stripExtension,
        reuseExisting,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="organize-folders-title"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <FolderOutput className="h-4 w-4 text-blue-600" />
            <div>
              <h2 id="organize-folders-title" className="text-base font-semibold text-zinc-900">
                Guardar cada archivo en su propia carpeta
              </h2>
              <p className="text-xs text-zinc-500">
                Cada archivo seleccionado seguirá dentro de su carpeta actual, pero metido en una
                subcarpeta con su mismo nombre.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 overflow-y-auto pr-1">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filtrar archivos..."
                className="w-full rounded-lg border border-zinc-200 py-1.5 pl-8 pr-3 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleAllVisible}
                className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                {allVisibleSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}
              </button>
              <span className="font-mono text-xs tabular-nums text-zinc-500">
                {selectedIds.length}/{eligibleFiles.length}
              </span>
            </div>
          </div>

          <div className="max-h-60 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200">
            {visibleFiles.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-zinc-500">
                No hay archivos disponibles en esta vista.
              </p>
            ) : (
              visibleFiles.map((file) => {
                const checked = selectedSet.has(file.id);
                const targetName = getFolderNameFromFile(file.name, stripExtension);
                const parentFolderName = folderMap.get(file.folderId)?.name || 'Biblioteca';
                return (
                  <label
                    key={file.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs transition-colors ${
                      checked ? 'bg-blue-50/40' : 'hover:bg-zinc-50'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFile(file.id)}
                        className="h-4 w-4 shrink-0 rounded border-zinc-300 text-blue-600"
                      />
                      <FileTypeBadge fileName={file.name} mimeType={file.mimeType} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-zinc-900">{file.name}</p>
                        <p className="flex items-center gap-1 truncate text-[11px] text-zinc-500">
                          <span>{parentFolderName}</span>
                          <span aria-hidden="true">→</span>
                          <Folder className="h-3 w-3 shrink-0 text-blue-600" />
                          <span className="truncate font-medium text-zinc-700">{targetName}</span>
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={stripExtension}
                onChange={(e) => setStripExtension(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-blue-600"
              />
              <span>
                Quitar la extensión al nombre de la carpeta (ej.{' '}
                <span className="font-mono text-zinc-900">Contrato.pdf</span> → carpeta{' '}
                <strong className="text-zinc-900">Contrato</strong>)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={reuseExisting}
                onChange={(e) => setReuseExisting(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-blue-600"
              />
              <span>
                Si ya existe una subcarpeta con ese nombre, mover el archivo dentro de ella
              </span>
            </label>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || selectedIds.length === 0}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {saving
              ? 'Organizando...'
              : `Crear carpetas y mover (${selectedIds.length})`}
          </button>
        </div>
      </form>
    </div>
  );
}
