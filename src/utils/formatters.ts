import type { FolderReminder, TagColor } from '../types/library';

const dateTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const shortDateFormatter = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatExactDateTime(isoOrLocal: string): string {
  const date = new Date(isoOrLocal);
  if (Number.isNaN(date.getTime())) return isoOrLocal;
  return dateTimeFormatter.format(date);
}

export function formatShortDateTime(isoOrLocal: string): string {
  const date = new Date(isoOrLocal);
  if (Number.isNaN(date.getTime())) return isoOrLocal;
  return shortDateFormatter.format(date);
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 10 || exp === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}

export type ReminderStatus = 'completed' | 'overdue' | 'soon' | 'scheduled';

export function getReminderStatus(reminder: FolderReminder): {
  status: ReminderStatus;
  label: string;
} {
  if (reminder.completed) {
    return { status: 'completed', label: 'Completado' };
  }
  const now = Date.now();
  const due = new Date(reminder.dueAt).getTime();
  if (Number.isNaN(due)) {
    return { status: 'scheduled', label: 'Programado' };
  }
  if (due < now) {
    return { status: 'overdue', label: 'Vencido' };
  }
  if (due - now <= 24 * 3600 * 1000) {
    return { status: 'soon', label: 'Próximo (24h)' };
  }
  return { status: 'scheduled', label: 'Programado' };
}

export function getTagAccentDotClass(color: TagColor): string {
  switch (color) {
    case 'cobalt':
      return 'bg-blue-600';
    case 'emerald':
      return 'bg-emerald-600';
    case 'amber':
      return 'bg-amber-600';
    case 'rose':
      return 'bg-rose-600';
    case 'violet':
      return 'bg-violet-600';
    default:
      return 'bg-zinc-500';
  }
}

export function getTagTextClass(color: TagColor): string {
  switch (color) {
    case 'cobalt':
      return 'text-blue-700';
    case 'emerald':
      return 'text-emerald-700';
    case 'amber':
      return 'text-amber-700';
    case 'rose':
      return 'text-rose-700';
    case 'violet':
      return 'text-violet-700';
    default:
      return 'text-zinc-700';
  }
}

export function toDatetimeLocalInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
