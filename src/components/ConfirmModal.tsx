import { AlertTriangle, X } from 'lucide-react';
import type { ConfirmDialogState } from '../types/library';

interface ConfirmModalProps {
  dialog: ConfirmDialogState;
  onClose: () => void;
  busy?: boolean;
}

export function ConfirmModal({ dialog, onClose, busy = false }: ConfirmModalProps) {
  if (!dialog.open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                dialog.destructive
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h2 id="confirm-modal-title" className="text-base font-semibold text-zinc-900">
              {dialog.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Cerrar diálogo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-zinc-600">{dialog.description}</p>

        {dialog.items && dialog.items.length > 0 && (
          <ul className="mt-3 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700">
            {dialog.items.map((item, idx) => (
              <li key={idx} className="truncate font-mono">
                {item}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => dialog.onConfirm()}
            disabled={busy}
            className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-50 ${
              dialog.destructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-zinc-900 hover:bg-zinc-800'
            }`}
          >
            {busy ? 'Procesando...' : dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
