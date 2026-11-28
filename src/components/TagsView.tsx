import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import type { CustomTag, FolderItem, LibraryFile, TagColor } from '../types/library';
import { formatExactDateTime, getTagAccentDotClass } from '../utils/formatters';

interface TagsViewProps {
  tags: CustomTag[];
  folders: FolderItem[];
  files: LibraryFile[];
  onCreateTag: (name: string, color: TagColor) => Promise<void>;
  onUpdateTag: (tag: CustomTag) => Promise<void>;
  onRequestDeleteTag: (tag: CustomTag) => void;
  onFilterByTagInLibrary: (tagId: string) => void;
}

const COLORS: { id: TagColor; label: string }[] = [
  { id: 'cobalt', label: 'Azul' },
  { id: 'emerald', label: 'Verde' },
  { id: 'amber', label: 'Ámbar' },
  { id: 'rose', label: 'Carmesí' },
  { id: 'violet', label: 'Violeta' },
  { id: 'slate', label: 'Grafito' },
];

export function TagsView({
  tags,
  folders,
  files,
  onCreateTag,
  onUpdateTag,
  onRequestDeleteTag,
  onFilterByTagInLibrary,
}: TagsViewProps) {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<TagColor>('cobalt');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<TagColor>('cobalt');

  const counts = useMemo(() => {
    const map = new Map<string, { folders: number; files: number }>();
    for (const t of tags) {
      map.set(t.id, { folders: 0, files: 0 });
    }
    for (const f of folders) {
      for (const tid of f.tags) {
        const entry = map.get(tid);
        if (entry) entry.folders += 1;
      }
    }
    for (const file of files) {
      for (const tid of file.tags) {
        const entry = map.get(tid);
        if (entry) entry.files += 1;
      }
    }
    return map;
  }, [tags, folders, files]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await onCreateTag(newName.trim(), newColor);
      setNewName('');
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (tag: CustomTag) => {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
  };

  const saveEdit = async (tag: CustomTag) => {
    if (!editName.trim()) return;
    await onUpdateTag({
      ...tag,
      name: editName.trim(),
      color: editColor,
    });
    setEditingId(null);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 lg:p-8">
      <div className="border-b border-zinc-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Etiquetas Personalizadas
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Organiza archivos y carpetas con tus propias etiquetas para localizarlos al instante desde
          la búsqueda rápida.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label className="block text-xs font-medium text-zinc-700">Nueva etiqueta</label>
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Ej. Contabilidad, Proyectos, Garantías..."
            className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700">Indicador</label>
          <select
            value={newColor}
            onChange={(e) => setNewColor(e.target.value as TagColor)}
            className="mt-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
          >
            {COLORS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={creating || !newName.trim()}
          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
          Crear etiqueta
        </button>
      </form>

      {tags.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white px-6 py-12 text-center">
          <Tag className="mx-auto h-7 w-7 text-zinc-400" />
          <p className="mt-3 text-sm font-medium text-zinc-900">Aún no has creado etiquetas</p>
          <p className="mt-1 text-xs text-zinc-500">
            Crea tu primera etiqueta arriba para clasificar archivos y carpetas.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
              <tr>
                <th className="px-4 py-3">Etiqueta</th>
                <th className="px-4 py-3 text-right">Carpetas</th>
                <th className="px-4 py-3 text-right">Archivos</th>
                <th className="hidden px-4 py-3 sm:table-cell">Creada</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {tags.map((tag) => {
                const stat = counts.get(tag.id) || { folders: 0, files: 0 };
                const isEditing = editingId === tag.id;
                return (
                  <tr key={tag.id} className="hover:bg-zinc-50/70">
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-40 rounded-md border border-zinc-300 px-2 py-1 text-xs text-zinc-900"
                          />
                          <select
                            value={editColor}
                            onChange={(e) => setEditColor(e.target.value as TagColor)}
                            className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs"
                          >
                            {COLORS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`h-2 w-2 rounded-full ${getTagAccentDotClass(tag.color)}`}
                          />
                          <span className="font-medium text-zinc-900">{tag.name}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-zinc-600">
                      {stat.folders}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-zinc-600">
                      {stat.files}
                    </td>
                    <td className="hidden px-4 py-3 font-mono text-xs tabular-nums text-zinc-500 sm:table-cell">
                      {formatExactDateTime(tag.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEdit(tag)}
                              className="rounded-md border border-zinc-200 bg-white p-1.5 text-emerald-700 hover:bg-emerald-50"
                              title="Guardar"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-500 hover:bg-zinc-50"
                              title="Cancelar"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onFilterByTagInLibrary(tag.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                            >
                              <Search className="h-3 w-3" />
                              Filtrar
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(tag)}
                              className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50"
                              title="Renombrar"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDeleteTag(tag)}
                              className="rounded-md border border-zinc-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                              title="Eliminar"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
