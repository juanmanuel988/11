import { useEffect, useState } from 'react';
import { FolderPlus, Layers, Plus, Trash2, X } from 'lucide-react';
import type { CloudProvider, FolderItem, SyncMode } from '../types/library';
import { FOLDER_TEMPLATES } from '../utils/fileHelpers';

interface FolderTemplateModalProps {
  open: boolean;
  folders: FolderItem[];
  defaultParentId: string | null;
  defaultSyncMode: SyncMode;
  onClose: () => void;
  onCreateFromTemplate: (data: {
    rootName: string;
    parentId: string | null;
    purposeNote: string;
    syncMode: SyncMode;
    cloudTargets: CloudProvider[];
    subfolders: string[];
  }) => Promise<void>;
}

export function FolderTemplateModal({
  open,
  folders,
  defaultParentId,
  defaultSyncMode,
  onClose,
  onCreateFromTemplate,
}: FolderTemplateModalProps) {
  const [selectedTemplateId, setSelectedTemplateId] = useState(FOLDER_TEMPLATES[0].id);
  const [rootName, setRootName] = useState('');
  const [parentId, setParentId] = useState<string | null>(defaultParentId);
  const [purposeNote, setPurposeNote] = useState(FOLDER_TEMPLATES[0].purposeNote);
  const [syncMode, setSyncMode] = useState<SyncMode>(defaultSyncMode);
  const [cloudTargets, setCloudTargets] = useState<CloudProvider[]>(['google-drive']);
  const [subfolders, setSubfolders] = useState<string[]>(FOLDER_TEMPLATES[0].subfolders);
  const [newSubName, setNewSubName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const tpl = FOLDER_TEMPLATES[0];
    setSelectedTemplateId(tpl.id);
    setRootName('');
    setParentId(defaultParentId);
    setPurposeNote(tpl.purposeNote);
    setSyncMode(defaultSyncMode);
    setCloudTargets(['google-drive']);
    setSubfolders([...tpl.subfolders]);
    setNewSubName('');
  }, [open, defaultParentId, defaultSyncMode]);

  if (!open) return null;

  const handleSelectTemplate = (id: string) => {
    setSelectedTemplateId(id);
    const tpl = FOLDER_TEMPLATES.find((t) => t.id === id);
    if (tpl) {
      setPurposeNote(tpl.purposeNote);
      setSubfolders([...tpl.subfolders]);
    }
  };

  const handleAddSubfolder = () => {
    const clean = newSubName.trim();
    if (!clean) return;
    if (!subfolders.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSubfolders((prev) => [...prev, clean]);
    }
    setNewSubName('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rootName.trim()) return;
    setSaving(true);
    try {
      await onCreateFromTemplate({
        rootName: rootName.trim(),
        parentId,
        purposeNote: purposeNote.trim(),
        syncMode,
        cloudTargets: syncMode === 'auto-cloud' ? cloudTargets : [],
        subfolders: subfolders.map((s) => s.trim()).filter(Boolean),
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
      aria-labelledby="template-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-600" />
            <h2 id="template-modal-title" className="text-base font-semibold text-zinc-900">
              Crear estructura desde plantilla
            </h2>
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

        <div className="mt-4 space-y-4">
          <div>
            <span className="block text-xs font-medium text-zinc-700">1. Elige una plantilla</span>
            <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FOLDER_TEMPLATES.map((tpl) => {
                const active = selectedTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl.id)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/70'
                        : 'border-zinc-200 bg-white hover:bg-zinc-50'
                    }`}
                  >
                    <p className="text-xs font-semibold text-zinc-900">{tpl.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-500">
                      {tpl.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                2. Nombre de la carpeta principal
              </label>
              <input
                type="text"
                required
                value={rootName}
                onChange={(e) => setRootName(e.target.value)}
                placeholder="Ej. Cliente Acme 2026"
                className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">Ubicación</label>
              <select
                value={parentId || ''}
                onChange={(e) => setParentId(e.target.value || null)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">Raíz de la biblioteca</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-700">
              3. Subcarpetas que se crearán automáticamente ({subfolders.length})
            </span>
            <div className="mt-1.5 divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-zinc-50/60">
              {subfolders.map((sub, idx) => (
                <div key={`${sub}-${idx}`} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <input
                    type="text"
                    value={sub}
                    onChange={(e) =>
                      setSubfolders((prev) =>
                        prev.map((item, i) => (i === idx ? e.target.value : item))
                      )
                    }
                    className="min-w-0 flex-1 bg-transparent text-xs font-medium text-zinc-800 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSubfolders((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Quitar subcarpeta"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={newSubName}
                onChange={(e) => setNewSubName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubfolder();
                  }
                }}
                placeholder="Añadir otra subcarpeta..."
                className="flex-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddSubfolder}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </button>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-700">Almacenamiento inicial</span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => setSyncMode('local')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  syncMode === 'local' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                Solo local
              </button>
              <button
                type="button"
                onClick={() => setSyncMode('auto-cloud')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  syncMode === 'auto-cloud' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                }`}
              >
                Subida automática a la nube
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || !rootName.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            {saving ? 'Creando...' : `Crear carpeta y ${subfolders.length} subcarpetas`}
          </button>
        </div>
      </form>
    </div>
  );
}
