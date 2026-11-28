import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Folder, Search, Tag, X } from 'lucide-react';
import { FileTypeBadge } from './FileTypeBadge';
import type { CustomTag, FolderItem, FolderReminder, LibraryFile } from '../types/library';
import { detectFileType } from '../utils/fileTypes';
import { formatBytes, formatShortDateTime, getReminderStatus, getTagAccentDotClass } from '../utils/formatters';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  folders: FolderItem[];
  files: LibraryFile[];
  reminders: FolderReminder[];
  tags: CustomTag[];
  initialTagIds?: string[];
  onSelectFolder: (folderId: string) => void;
  onSelectFile: (file: LibraryFile) => void;
}

type SearchScope = 'all' | 'files' | 'folders' | 'reminders';

export function QuickSearchModal({
  open,
  onClose,
  folders,
  files,
  reminders,
  tags,
  initialTagIds = [],
  onSelectFolder,
  onSelectFile,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(initialTagIds);
  const [scope, setScope] = useState<SearchScope>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setSelectedTagIds(initialTagIds);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [open, initialTagIds]);

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const tagMap = useMemo(() => {
    const map = new Map<string, CustomTag>();
    for (const t of tags) map.set(t.id, t);
    return map;
  }, [tags]);

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const normalizedQuery = query.trim().toLowerCase();

  const matchedFolders = useMemo(() => {
    if (scope !== 'all' && scope !== 'folders') return [];
    return folders.filter((folder) => {
      if (selectedTagIds.length > 0 && !selectedTagIds.every((id) => folder.tags.includes(id))) {
        return false;
      }
      if (!normalizedQuery) return true;
      const folderTagNames = folder.tags.map((id) => tagMap.get(id)?.name || '').join(' ');
      return (
        folder.name.toLowerCase().includes(normalizedQuery) ||
        folder.purposeNote.toLowerCase().includes(normalizedQuery) ||
        folderTagNames.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [folders, normalizedQuery, scope, selectedTagIds, tagMap]);

  const matchedFiles = useMemo(() => {
    if (scope !== 'all' && scope !== 'files') return [];
    return files.filter((file) => {
      if (selectedTagIds.length > 0 && !selectedTagIds.every((id) => file.tags.includes(id))) {
        return false;
      }
      if (!normalizedQuery) return true;
      const folderName = folderMap.get(file.folderId)?.name || '';
      const tagNames = file.tags.map((id) => tagMap.get(id)?.name || '').join(' ');
      return (
        file.name.toLowerCase().includes(normalizedQuery) ||
        file.notes.toLowerCase().includes(normalizedQuery) ||
        (file.textPreview || '').toLowerCase().includes(normalizedQuery) ||
        folderName.toLowerCase().includes(normalizedQuery) ||
        tagNames.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [files, folderMap, normalizedQuery, scope, selectedTagIds, tagMap]);

  const matchedReminders = useMemo(() => {
    if (scope !== 'all' && scope !== 'reminders') return [];
    return reminders.filter((rem) => {
      const parentFolder = folderMap.get(rem.folderId);
      if (
        selectedTagIds.length > 0 &&
        (!parentFolder || !selectedTagIds.every((id) => parentFolder.tags.includes(id)))
      ) {
        return false;
      }
      if (!normalizedQuery) return true;
      const folderName = parentFolder?.name || '';
      return (
        rem.title.toLowerCase().includes(normalizedQuery) ||
        rem.note.toLowerCase().includes(normalizedQuery) ||
        folderName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [reminders, folderMap, normalizedQuery, scope, selectedTagIds]);

  if (!open) return null;

  const totalResults = matchedFolders.length + matchedFiles.length + matchedReminders.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/40 px-4 pt-16 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Búsqueda rápida con etiquetas"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar archivos, carpetas, recordatorios o contenido..."
            className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
            >
              Limpiar
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Cerrar búsqueda"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-zinc-200 bg-zinc-50/70 px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-zinc-200/60 p-0.5">
              {(
                [
                  { id: 'all', label: 'Todo' },
                  { id: 'files', label: 'Archivos' },
                  { id: 'folders', label: 'Carpetas' },
                  { id: 'reminders', label: 'Recordatorios' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScope(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    scope === tab.id
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="font-mono text-xs tabular-nums text-zinc-500">
              {totalResults} {totalResults === 1 ? 'resultado' : 'resultados'}
            </span>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 flex items-center gap-1 text-xs text-zinc-500">
                <Tag className="h-3 w-3" />
                Etiquetas:
              </span>
              {tags.map((tag) => {
                const active = selectedTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${getTagAccentDotClass(tag.color)}`} />
                    {tag.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="max-h-[420px] divide-y divide-zinc-100 overflow-y-auto">
          {totalResults === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-zinc-700">No se encontraron coincidencias</p>
              <p className="mt-1 text-xs text-zinc-500">
                Prueba quitando alguna etiqueta seleccionada o buscando con otro término.
              </p>
            </div>
          ) : (
            <>
              {matchedFolders.map((folder) => {
                const tagNames = folder.tags.map((id) => tagMap.get(id)?.name).filter(Boolean);
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => {
                      onSelectFolder(folder.id);
                      onClose();
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50"
                  >
                    <Folder className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-zinc-900">
                          {folder.name}
                        </span>
                        <span className="shrink-0 text-xs text-zinc-500">
                          {folder.syncMode === 'auto-cloud' ? 'Nube automática' : 'Solo local'}
                        </span>
                      </div>
                      {folder.purposeNote && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500">
                          {folder.purposeNote}
                        </p>
                      )}
                      {tagNames.length > 0 && (
                        <p className="mt-1 text-xs text-zinc-500">{tagNames.join(' · ')}</p>
                      )}
                    </div>
                  </button>
                );
              })}

              {matchedFiles.map((file) => {
                const folderName = folderMap.get(file.folderId)?.name || 'Biblioteca';
                const parentFile = file.parentFileId
                  ? files.find((item) => item.id === file.parentFileId)
                  : undefined;
                const tagNames = file.tags.map((id) => tagMap.get(id)?.name).filter(Boolean);
                const detected = detectFileType(file.name, file.mimeType);
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => {
                      onSelectFile(file);
                      onClose();
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50"
                  >
                    <FileTypeBadge fileName={file.name} mimeType={file.mimeType} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm font-medium text-zinc-900">
                          {file.name}
                        </span>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500">
                          {formatBytes(file.size)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                        <span
                          className={`${detected.cssClass} font-medium`}
                          style={{ color: 'var(--ft-fg)' }}
                        >
                          {detected.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{folderName}</span>
                        {parentFile && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Adjunto en {parentFile.name}</span>
                          </>
                        )}
                        {tagNames.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{tagNames.join(' · ')}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatShortDateTime(file.updatedAt)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {matchedReminders.map((rem) => {
                const folderName = folderMap.get(rem.folderId)?.name || 'Carpeta';
                const statusInfo = getReminderStatus(rem);
                return (
                  <button
                    key={rem.id}
                    type="button"
                    onClick={() => {
                      onSelectFolder(rem.folderId);
                      onClose();
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50"
                  >
                    <Bell className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm font-medium text-zinc-900">
                          {rem.title}
                        </span>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500">
                          {formatShortDateTime(rem.dueAt)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
                        <span>{folderName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{statusInfo.label}</span>
                      </div>
                      {rem.note && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500">{rem.note}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
