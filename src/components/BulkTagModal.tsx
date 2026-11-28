import { useEffect, useState } from 'react';
import { Tag, X } from 'lucide-react';
import type { CustomTag } from '../types/library';
import { getTagAccentDotClass } from '../utils/formatters';

interface BulkTagModalProps {
  open: boolean;
  selectedCount: number;
  tags: CustomTag[];
  onClose: () => void;
  onApplyTags: (tagIds: string[], mode: 'add' | 'replace') => Promise<void>;
}

export function BulkTagModal({
  open,
  selectedCount,
  tags,
  onClose,
  onApplyTags,
}: BulkTagModalProps) {
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [mode, setMode] = useState<'add' | 'replace'>('add');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedTagIds([]);
      setMode('add');
    }
  }, [open]);

  if (!open) return null;

  const toggle = (id: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onApplyTags(selectedTagIds, mode);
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
      aria-labelledby="bulk-tag-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-blue-600" />
            <h2 id="bulk-tag-title" className="text-base font-semibold text-zinc-900">
              Etiquetar {selectedCount} archivo(s)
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
          {tags.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Aún no tienes etiquetas creadas. Ve a la pestaña <strong>Etiquetas</strong> para crear
              tu primera etiqueta.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggle(tag.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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

              <div className="space-y-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-zinc-800">
                  <input
                    type="radio"
                    name="bulk-tag-mode"
                    checked={mode === 'add'}
                    onChange={() => setMode('add')}
                    className="h-3.5 w-3.5 text-blue-600"
                  />
                  Añadir estas etiquetas manteniendo las actuales
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-zinc-800">
                  <input
                    type="radio"
                    name="bulk-tag-mode"
                    checked={mode === 'replace'}
                    onChange={() => setMode('replace')}
                    className="h-3.5 w-3.5 text-blue-600"
                  />
                  Reemplazar todas las etiquetas de los archivos seleccionados
                </label>
              </div>
            </>
          )}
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
            disabled={saving || tags.length === 0 || (mode === 'add' && selectedTagIds.length === 0)}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {saving ? 'Aplicando...' : 'Aplicar etiquetas'}
          </button>
        </div>
      </form>
    </div>
  );
}
