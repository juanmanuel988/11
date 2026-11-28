import { useEffect, useMemo, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import type { CloudProvider, FolderItem, SyncMode } from '../types/library';
import { getFolderPathChain } from '../utils/fileHelpers';

interface BatchFolderModalProps {
  open: boolean;
  folders: FolderItem[];
  defaultParentId: string | null;
  defaultSyncMode: SyncMode;
  onClose: () => void;
  onCreateBatch: (data: {
    parentId: string | null;
    names: string[];
    syncMode: SyncMode;
    cloudTargets: CloudProvider[];
  }) => Promise<void>;
}

export function BatchFolderModal({
  open,
  folders,
  defaultParentId,
  defaultSyncMode,
  onClose,
  onCreateBatch,
}: BatchFolderModalProps) {
  const [parentId, setParentId] = useState<string | null>(defaultParentId);
  const [mode, setMode] = useState<'numbered' | 'list'>('numbered');
  const [prefix, setPrefix] = useState('Carpeta');
  const [count, setCount] = useState(5);
  const [startNum, setStartNum] = useState(1);
  const [padding, setPadding] = useState<1 | 2 | 3>(1);
  const [customLines, setCustomLines] = useState('');
  const [syncMode, setSyncMode] = useState<SyncMode>(defaultSyncMode);
  const [cloudTargets, setCloudTargets] = useState<CloudProvider[]>(['google-drive']);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setParentId(defaultParentId);
    setMode('numbered');
    setPrefix('Carpeta');
    setCount(5);
    setStartNum(1);
    setPadding(1);
    setCustomLines('');
    setSyncMode(defaultSyncMode);
    setCloudTargets(['google-drive']);
  }, [open, defaultParentId, defaultSyncMode]);

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const generatedNames = useMemo(() => {
    if (mode === 'list') {
      return customLines
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 100);
    }
    const safeCount = Math.min(100, Math.max(1, Number.isFinite(count) ? count : 1));
    const safePrefix = prefix.trim() || 'Carpeta';
    const safeStart = Number.isFinite(startNum) ? startNum : 1;
    const list: string[] = [];
    for (let i = 0; i < safeCount; i += 1) {
      const n = String(safeStart + i).padStart(padding, '0');
      list.push(`${safePrefix} ${n}`);
    }
    return list;
  }, [mode, customLines, count, prefix, startNum, padding]);

  if (!open) return null;

  const toggleTarget = (p: CloudProvider) => {
    setCloudTargets((prev) =>
      prev.includes(p) ? prev.filter((item) => item !== p) : [...prev, p]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generatedNames.length === 0) return;
    setSaving(true);
    try {
      await onCreateBatch({
        parentId,
        names: generatedNames,
        syncMode,
        cloudTargets: syncMode === 'auto-cloud' ? cloudTargets : [],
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
      aria-labelledby="batch-folder-title"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-blue-600" />
            <h2 id="batch-folder-title" className="text-base font-semibold text-zinc-900">
              Crear muchas carpetas a la vez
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
            <label className="block text-xs font-medium text-zinc-700">
              Dónde crear las carpetas
            </label>
            <select
              value={parentId || ''}
              onChange={(e) => setParentId(e.target.value || null)}
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="">Nivel principal (Raíz de biblioteca)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {getFolderPathChain(f.id, folderMap)
                    .map((p) => p.name)
                    .join(' / ')}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1">
            <button
              type="button"
              onClick={() => setMode('numbered')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'numbered' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
              }`}
            >
              Por cantidad y número
            </button>
            <button
              type="button"
              onClick={() => setMode('list')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === 'list' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
              }`}
            >
              Lista de nombres
            </button>
          </div>

          {mode === 'numbered' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700">
                    Número de carpetas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={count}
                    onChange={(e) => setCount(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                    className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {[5, 10, 12, 20, 30].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCount(preset)}
                        className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                          count === preset
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700">Nombre base</label>
                  <input
                    type="text"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    placeholder="Ej. Carpeta, Expediente, Mes"
                    className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700">Empezar desde</label>
                  <input
                    type="number"
                    min={0}
                    value={startNum}
                    onChange={(e) => setStartNum(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-1.5 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700">Formato numérico</label>
                  <select
                    value={padding}
                    onChange={(e) => setPadding(Number(e.target.value) as 1 | 2 | 3)}
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value={1}>Simple (1, 2, 3...)</option>
                    <option value={2}>2 dígitos (01, 02, 03...)</option>
                    <option value={3}>3 dígitos (001, 002, 003...)</option>
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Escribe o pega un nombre por línea (máx. 100)
              </label>
              <textarea
                rows={5}
                value={customLines}
                onChange={(e) => setCustomLines(e.target.value)}
                placeholder={'Enero\nFebrero\nMarzo\nAbril'}
                className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          {/* Live Preview */}
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-zinc-600">
              Vista previa (<span className="font-mono tabular-nums">{generatedNames.length}</span>{' '}
              {generatedNames.length === 1 ? 'carpeta' : 'carpetas'}):
            </p>
            {generatedNames.length === 0 ? (
              <p className="mt-1 text-xs text-zinc-400">Escribe al menos un nombre arriba.</p>
            ) : (
              <p className="mt-1 text-xs text-zinc-800">
                {generatedNames.slice(0, 5).join(' · ')}
                {generatedNames.length > 5 && ` · ... y ${generatedNames.length - 5} más`}
              </p>
            )}
          </div>

          <div className="space-y-2 border-t border-zinc-100 pt-3">
            <label className="block text-xs font-medium text-zinc-700">Almacenamiento</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSyncMode('local')}
                className={`rounded-lg border px-3 py-2 text-left text-xs ${
                  syncMode === 'local'
                    ? 'border-blue-600 bg-blue-50 font-medium text-blue-900'
                    : 'border-zinc-200 bg-white text-zinc-700'
                }`}
              >
                Solo en este equipo
              </button>
              <button
                type="button"
                onClick={() => setSyncMode('auto-cloud')}
                className={`rounded-lg border px-3 py-2 text-left text-xs ${
                  syncMode === 'auto-cloud'
                    ? 'border-blue-600 bg-blue-50 font-medium text-blue-900'
                    : 'border-zinc-200 bg-white text-zinc-700'
                }`}
              >
                Copia automática en nube
              </button>
            </div>
            {syncMode === 'auto-cloud' && (
              <div className="flex flex-wrap gap-3 pt-1 text-xs text-zinc-700">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={cloudTargets.includes('google-drive')}
                    onChange={() => toggleTarget('google-drive')}
                    className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600"
                  />
                  Google Drive
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={cloudTargets.includes('dropbox')}
                    onChange={() => toggleTarget('dropbox')}
                    className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600"
                  />
                  Dropbox
                </label>
              </div>
            )}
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
            disabled={saving || generatedNames.length === 0}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {saving
              ? 'Creando...'
              : `Crear ${generatedNames.length} ${generatedNames.length === 1 ? 'carpeta' : 'carpetas'}`}
          </button>
        </div>
      </form>
    </div>
  );
}
