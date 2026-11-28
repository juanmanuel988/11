import { useEffect, useState } from 'react';
import { FilePlus2, X } from 'lucide-react';
import type { FolderItem } from '../types/library';

interface NewNoteModalProps {
  open: boolean;
  onClose: () => void;
  folders: FolderItem[];
  defaultFolderId: string;
  onCreateNote: (folderId: string, fileName: string, content: string) => Promise<void>;
}

export function NewNoteModal({
  open,
  onClose,
  folders,
  defaultFolderId,
  onCreateNote,
}: NewNoteModalProps) {
  const [folderId, setFolderId] = useState(defaultFolderId);
  const [fileName, setFileName] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFolderId(defaultFolderId || folders[0]?.id || '');
    setFileName('');
    setContent('');
  }, [open, defaultFolderId, folders]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileName.trim() || !folderId) return;
    setSaving(true);
    try {
      const finalName = /\.(txt|md)$/i.test(fileName.trim())
        ? fileName.trim()
        : `${fileName.trim()}.md`;
      await onCreateNote(folderId, finalName, content);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-note-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <FilePlus2 className="h-4 w-4 text-blue-600" />
            <h2 id="new-note-modal-title" className="text-base font-semibold text-zinc-900">
              Crear documento de texto en biblioteca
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
            <label className="block text-xs font-medium text-zinc-700">Carpeta destino</label>
            <select
              required
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700">
              Nombre del archivo (.md o .txt)
            </label>
            <input
              type="text"
              required
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="Ej. Checklist_Documentos_Viaje.md"
              className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700">Contenido</label>
            <textarea
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Escribe aquí tus notas, claves de referencia o resumen..."
              className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-xs leading-relaxed text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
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
            disabled={saving || !fileName.trim() || !folderId}
            className="whitespace-nowrap shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar archivo'}
          </button>
        </div>
      </form>
    </div>
  );
}
