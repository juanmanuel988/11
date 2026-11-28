import { useEffect, useState } from 'react';
import { CalendarClock, X } from 'lucide-react';
import type { FolderItem, FolderReminder } from '../types/library';
import { formatExactDateTime, toDatetimeLocalInput } from '../utils/formatters';

interface ReminderModalProps {
  open: boolean;
  onClose: () => void;
  folders: FolderItem[];
  defaultFolderId: string;
  editingReminder?: FolderReminder | null;
  onSave: (data: {
    id?: string;
    folderId: string;
    title: string;
    note: string;
    dueAt: string;
  }) => Promise<void>;
}

export function ReminderModal({
  open,
  onClose,
  folders,
  defaultFolderId,
  editingReminder,
  onSave,
}: ReminderModalProps) {
  const [folderId, setFolderId] = useState(defaultFolderId);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [datePart, setDatePart] = useState('');
  const [timePart, setTimePart] = useState('09:00');
  const [saving, setSaving] = useState(false);
  const [nowPreview, setNowPreview] = useState(() => new Date().toISOString());

  useEffect(() => {
    if (!open) return;
    setNowPreview(new Date().toISOString());
    if (editingReminder) {
      setFolderId(editingReminder.folderId);
      setTitle(editingReminder.title);
      setNote(editingReminder.note);
      const [d, t] = editingReminder.dueAt.split('T');
      setDatePart(d || toDatetimeLocalInput().slice(0, 10));
      setTimePart((t || '09:00').slice(0, 5));
    } else {
      setFolderId(defaultFolderId || folders[0]?.id || '');
      setTitle('');
      setNote('');
      const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
      const local = toDatetimeLocalInput(tomorrow);
      setDatePart(local.slice(0, 10));
      setTimePart(local.slice(11, 16));
    }
  }, [open, editingReminder, defaultFolderId, folders]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !folderId || !datePart) return;
    setSaving(true);
    try {
      await onSave({
        id: editingReminder?.id,
        folderId,
        title: title.trim(),
        note: note.trim(),
        dueAt: `${datePart}T${timePart || '09:00'}`,
      });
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
      aria-labelledby="reminder-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-blue-600" />
            <h2 id="reminder-modal-title" className="text-base font-semibold text-zinc-900">
              {editingReminder ? 'Editar recordatorio' : 'Anotar recordatorio en carpeta'}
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
            <label className="block text-xs font-medium text-zinc-700">Carpeta</label>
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
              Asunto del recordatorio
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Recordar entregar recibos médicos al contador"
              className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700">
              ¿De qué tratan los archivos de esta carpeta?
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Explica el contexto personal para que no olvides qué contiene esta carpeta..."
              className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">Fecha programada</label>
              <input
                type="date"
                required
                value={datePart}
                onChange={(e) => setDatePart(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-sm tabular-nums text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">Hora programada</label>
              <input
                type="time"
                required
                value={timePart}
                onChange={(e) => setTimePart(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-sm tabular-nums text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
            Registro automático:{' '}
            <span className="font-mono tabular-nums text-zinc-900">
              {formatExactDateTime(editingReminder ? editingReminder.createdAt : nowPreview)}
            </span>
          </p>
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
            disabled={saving || !title.trim() || !folderId}
            className="whitespace-nowrap shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar recordatorio'}
          </button>
        </div>
      </form>
    </div>
  );
}
