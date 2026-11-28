import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  FolderOpen,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { FolderItem, FolderReminder } from '../types/library';
import { formatExactDateTime, getReminderStatus } from '../utils/formatters';

interface RemindersViewProps {
  reminders: FolderReminder[];
  folders: FolderItem[];
  onToggleComplete: (reminder: FolderReminder) => Promise<void>;
  onCreateReminder: () => void;
  onEditReminder: (reminder: FolderReminder) => void;
  onRequestDeleteReminder: (reminder: FolderReminder) => void;
  onOpenFolder: (folderId: string) => void;
}

type ReminderFilter = 'pending' | 'overdue' | 'soon' | 'completed' | 'all';

export function RemindersView({
  reminders,
  folders,
  onToggleComplete,
  onCreateReminder,
  onEditReminder,
  onRequestDeleteReminder,
  onOpenFolder,
}: RemindersViewProps) {
  const [filter, setFilter] = useState<ReminderFilter>('pending');

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const sortedReminders = useMemo(() => {
    return [...reminders].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
    });
  }, [reminders]);

  const filtered = useMemo(() => {
    return sortedReminders.filter((rem) => {
      const st = getReminderStatus(rem).status;
      if (filter === 'all') return true;
      if (filter === 'pending') return !rem.completed;
      if (filter === 'overdue') return st === 'overdue';
      if (filter === 'soon') return st === 'soon';
      if (filter === 'completed') return rem.completed;
      return true;
    });
  }, [sortedReminders, filter]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 lg:p-8">
      <div className="flex flex-col gap-3 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Recordatorios de Carpetas
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Anotaciones con fecha y hora exacta para recordar de qué tratan tus archivos personales.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateReminder}
          disabled={folders.length === 0}
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          Nuevo recordatorio
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-100 p-1 w-fit">
        {(
          [
            { id: 'pending', label: 'Pendientes' },
            { id: 'overdue', label: 'Vencidos' },
            { id: 'soon', label: 'Próximos 24h' },
            { id: 'completed', label: 'Completados' },
            { id: 'all', label: 'Todos' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === tab.id
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white px-6 py-14 text-center">
          <Bell className="mx-auto h-7 w-7 text-zinc-400" />
          <p className="mt-3 text-sm font-medium text-zinc-900">
            No hay recordatorios en esta vista
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Anota un recordatorio con hora y fecha en cualquier carpeta para no olvidar su contenido.
          </p>
          {folders.length > 0 && (
            <button
              type="button"
              onClick={onCreateReminder}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Anotar primer recordatorio
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {filtered.map((rem) => {
            const folder = folderMap.get(rem.folderId);
            const st = getReminderStatus(rem);

            return (
              <div
                key={rem.id}
                className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-zinc-50/70 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={rem.completed}
                    onChange={() => onToggleComplete(rem)}
                    aria-label={`Marcar "${rem.title}" como completado`}
                    className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-zinc-300 text-blue-600"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        className={`text-sm font-semibold ${
                          rem.completed ? 'line-through text-zinc-400' : 'text-zinc-900'
                        }`}
                      >
                        {rem.title}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          st.status === 'overdue'
                            ? 'text-rose-700'
                            : st.status === 'soon'
                              ? 'text-amber-700'
                              : st.status === 'completed'
                                ? 'text-emerald-700'
                                : 'text-zinc-600'
                        }`}
                      >
                        {st.status === 'overdue' && <AlertCircle className="h-3.5 w-3.5" />}
                        {st.status === 'soon' && <Clock className="h-3.5 w-3.5" />}
                        {st.status === 'completed' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {st.label}
                      </span>
                    </div>

                    {rem.note && (
                      <p className="text-xs leading-relaxed text-zinc-600">{rem.note}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-xs text-zinc-500">
                      <button
                        type="button"
                        onClick={() => onOpenFolder(rem.folderId)}
                        className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        {folder ? folder.name : 'Carpeta eliminada'}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>
                        Programado:{' '}
                        <span className="font-mono tabular-nums text-zinc-800">
                          {formatExactDateTime(rem.dueAt)}
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Anotado:{' '}
                        <span className="font-mono tabular-nums">
                          {formatExactDateTime(rem.createdAt)}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 pl-7 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onEditReminder(rem)}
                    className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                    title="Editar recordatorio"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteReminder(rem)}
                    className="rounded-md border border-zinc-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                    title="Eliminar recordatorio"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
