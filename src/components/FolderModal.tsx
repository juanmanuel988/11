import { useEffect, useMemo, useState } from 'react';
import { Pin, X } from 'lucide-react';
import type { CloudProvider, CustomTag, FolderItem, SyncMode } from '../types/library';
import { getDescendantFolderIds, getFolderPathChain } from '../utils/fileHelpers';
import { getTagAccentDotClass, toDatetimeLocalInput } from '../utils/formatters';

interface FolderModalProps {
  open: boolean;
  onClose: () => void;
  folders: FolderItem[];
  tags: CustomTag[];
  editingFolder?: FolderItem | null;
  defaultParentId?: string | null;
  defaultSyncMode: SyncMode;
  onSave: (data: {
    id?: string;
    name: string;
    parentId: string | null;
    purposeNote: string;
    syncMode: SyncMode;
    cloudTargets: CloudProvider[];
    tags: string[];
    isPinned?: boolean;
    initialReminder?: {
      title: string;
      note: string;
      dueAt: string;
    };
  }) => Promise<void>;
}

export function FolderModal({
  open,
  onClose,
  folders,
  tags,
  editingFolder,
  defaultParentId = null,
  defaultSyncMode,
  onSave,
}: FolderModalProps) {
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<string | null>(defaultParentId);
  const [purposeNote, setPurposeNote] = useState('');
  const [syncMode, setSyncMode] = useState<SyncMode>(defaultSyncMode);
  const [cloudTargets, setCloudTargets] = useState<CloudProvider[]>(['google-drive']);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isPinned, setIsPinned] = useState(false);
  const [addInitialReminder, setAddInitialReminder] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remNote, setRemNote] = useState('');
  const [remDate, setRemDate] = useState('');
  const [remTime, setRemTime] = useState('09:00');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingFolder) {
      setName(editingFolder.name);
      setParentId(editingFolder.parentId);
      setPurposeNote(editingFolder.purposeNote);
      setSyncMode(editingFolder.syncMode);
      setCloudTargets(
        editingFolder.cloudTargets.length > 0 ? editingFolder.cloudTargets : ['google-drive']
      );
      setSelectedTags(editingFolder.tags);
      setIsPinned(Boolean(editingFolder.isPinned));
      setAddInitialReminder(false);
    } else {
      setName('');
      setParentId(defaultParentId);
      setPurposeNote('');
      setSyncMode(defaultSyncMode);
      setCloudTargets(['google-drive']);
      setSelectedTags([]);
      setIsPinned(false);
      setAddInitialReminder(false);
      const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
      const isoLocal = toDatetimeLocalInput(tomorrow);
      setRemDate(isoLocal.slice(0, 10));
      setRemTime('09:30');
      setRemTitle('');
      setRemNote('');
    }
  }, [open, editingFolder, defaultParentId, defaultSyncMode]);

  if (!open) return null;

  const toggleProvider = (provider: CloudProvider) => {
    setCloudTargets((prev) =>
      prev.includes(provider) ? prev.filter((p) => p !== provider) : [...prev, provider]
    );
  };

  const toggleTag = (tagId: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        id: editingFolder?.id,
        name: name.trim(),
        parentId,
        purposeNote: purposeNote.trim(),
        syncMode,
        cloudTargets: syncMode === 'auto-cloud' ? cloudTargets : [],
        tags: selectedTags,
        isPinned,
        initialReminder:
          !editingFolder && addInitialReminder && remTitle.trim() && remDate
            ? {
                title: remTitle.trim(),
                note: remNote.trim() || purposeNote.trim(),
                dueAt: `${remDate}T${remTime || '09:00'}`,
              }
            : undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const forbiddenParentIds = useMemo(() => {
    if (!editingFolder) return new Set<string>();
    const set = getDescendantFolderIds(editingFolder.id, folders);
    set.add(editingFolder.id);
    return set;
  }, [editingFolder, folders]);

  const availableParents = useMemo(() => {
    return folders
      .filter((f) => !forbiddenParentIds.has(f.id))
      .map((f) => ({
        folder: f,
        pathLabel: getFolderPathChain(f.id, folderMap)
          .map((node) => node.name)
          .join(' / '),
      }))
      .sort((a, b) => a.pathLabel.localeCompare(b.pathLabel, 'es'));
  }, [folders, forbiddenParentIds, folderMap]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="folder-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <h2 id="folder-modal-title" className="text-base font-semibold text-zinc-900">
            {editingFolder ? 'Configurar carpeta' : 'Nueva carpeta en biblioteca'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700">Nombre de la carpeta</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Escrituras y Seguros 2026"
              className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700">
              Ubicación dentro de la biblioteca
            </label>
            <select
              value={parentId || ''}
              onChange={(e) => setParentId(e.target.value || null)}
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="">Raíz de la biblioteca</option>
              {availableParents.map(({ folder: f, pathLabel }) => (
                <option key={f.id} value={f.id}>
                  {pathLabel}
                </option>
              ))}
            </select>
            {editingFolder && (
              <p className="mt-1 text-[11px] text-zinc-500">
                Al cambiar la ubicación se moverá toda la carpeta junto con sus subcarpetas y
                archivos.
              </p>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs font-medium text-zinc-800">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-blue-600"
            />
            <Pin className="h-3.5 w-3.5 text-blue-600" />
            Fijar en Favoritas arriba del árbol lateral
          </label>

          <div>
            <label className="block text-xs font-medium text-zinc-700">
              Descripción personal (¿De qué tratan estos archivos?)
            </label>
            <textarea
              rows={3}
              value={purposeNote}
              onChange={(e) => setPurposeNote(e.target.value)}
              placeholder="Anota para no olvidar qué documentos personales guardas aquí..."
              className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-700">
              Administración de almacenamiento
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setSyncMode('local')}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                  syncMode === 'local'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Solo administrar en local
              </button>
              <button
                type="button"
                onClick={() => setSyncMode('auto-cloud')}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                  syncMode === 'auto-cloud'
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Subir automático a la nube
              </button>
            </div>

            {syncMode === 'auto-cloud' && (
              <div className="mt-2.5 flex flex-wrap gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-800">
                  <input
                    type="checkbox"
                    checked={cloudTargets.includes('google-drive')}
                    onChange={() => toggleProvider('google-drive')}
                    className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                  />
                  Google Drive
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-800">
                  <input
                    type="checkbox"
                    checked={cloudTargets.includes('dropbox')}
                    onChange={() => toggleProvider('dropbox')}
                    className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                  />
                  Dropbox
                </label>
              </div>
            )}
          </div>

          {tags.length > 0 && (
            <div>
              <span className="block text-xs font-medium text-zinc-700">
                Etiquetas personalizadas
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const active = selectedTags.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${getTagAccentDotClass(tag.color)}`} />
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!editingFolder && (
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-800">
                <input
                  type="checkbox"
                  checked={addInitialReminder}
                  onChange={(e) => setAddInitialReminder(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                />
                Anotar un recordatorio con fecha y hora al crear esta carpeta
              </label>

              {addInitialReminder && (
                <div className="mt-3 space-y-2.5">
                  <input
                    type="text"
                    required={addInitialReminder}
                    value={remTitle}
                    onChange={(e) => setRemTitle(e.target.value)}
                    placeholder="Título del recordatorio (ej. Revisar facturas antes del cierre)"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      required={addInitialReminder}
                      value={remDate}
                      onChange={(e) => setRemDate(e.target.value)}
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                    <input
                      type="time"
                      required={addInitialReminder}
                      value={remTime}
                      onChange={(e) => setRemTime(e.target.value)}
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={remNote}
                    onChange={(e) => setRemNote(e.target.value)}
                    placeholder="Nota adicional para recordar de qué tratan los archivos..."
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="whitespace-nowrap shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {saving ? 'Guardando...' : editingFolder ? 'Guardar cambios' : 'Crear carpeta'}
          </button>
        </div>
      </form>
    </div>
  );
}
