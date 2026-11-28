import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CloudUpload,
  Download,
  ExternalLink,
  FolderInput,
  HardDrive,
  History,
  Maximize2,
  Paperclip,
  Pencil,
  RotateCcw,
  Tag,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { FileTypeBadge } from './FileTypeBadge';
import { DocxPreview, MarkdownPreview, PdfCanvasPreview, SpreadsheetPreview } from './RichPreview';
import type { CloudProvider, CustomTag, FileVersion, FolderItem, LibraryFile } from '../types/library';
import { detectFileType } from '../utils/fileTypes';
import { formatBytes, formatExactDateTime, getTagAccentDotClass } from '../utils/formatters';

interface FileInspectorDrawerProps {
  file: LibraryFile | null;
  parentFile?: LibraryFile | null;
  attachments: LibraryFile[];
  folder?: FolderItem;
  folders: FolderItem[];
  tags: CustomTag[];
  driveConnected: boolean;
  dropboxConnected: boolean;
  onClose: () => void;
  onSelectFile: (fileId: string) => void;
  onUpdateFile: (updated: LibraryFile) => Promise<void>;
  onRestoreVersion?: (file: LibraryFile, version: FileVersion) => Promise<void>;
  onAttachFiles: (targetFile: LibraryFile, incoming: FileList | File[]) => Promise<void>;
  onUploadToProvider: (file: LibraryFile, provider: CloudProvider) => Promise<void>;
  onRequestDelete: (file: LibraryFile) => void;
}

export function FileInspectorDrawer({
  file,
  parentFile,
  attachments,
  folder,
  folders,
  tags,
  driveConnected,
  dropboxConnected,
  onClose,
  onSelectFile,
  onUpdateFile,
  onRestoreVersion,
  onAttachFiles,
  onUploadToProvider,
  onRequestDelete,
}: FileInspectorDrawerProps) {
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [editingContent, setEditingContent] = useState(false);
  const [draftContent, setDraftContent] = useState('');
  const [savingContent, setSavingContent] = useState(false);
  const [rawTextMode, setRawTextMode] = useState(false);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [restoringVerId, setRestoringVerId] = useState<string | null>(null);
  const [syncingProvider, setSyncingProvider] = useState<CloudProvider | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isDraggingAttachment, setIsDraggingAttachment] = useState(false);
  const attachInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNotes(file?.notes || '');
    setDraftName(file?.name || '');
    setDraftContent(file?.textPreview || '');
    setRenaming(false);
    setEditingContent(false);
    setRawTextMode(false);
    setPreviewExpanded(false);
  }, [file?.id, file?.notes, file?.name, file?.textPreview]);

  useEffect(() => {
    if (!file?.blob) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(file.blob);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file?.id, file?.blob]);

  if (!file) return null;

  const detectedType = detectFileType(file.name, file.mimeType);
  const isImage = file.mimeType.startsWith('image/');
  const isPdf = file.mimeType === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isWordDoc =
    /\.docx?$/i.test(file.name) ||
    file.mimeType.includes('wordprocessingml') ||
    file.mimeType === 'application/msword';
  const isAudio = file.mimeType.startsWith('audio/');
  const isVideo = file.mimeType.startsWith('video/');
  const isMarkdown = /\.(md|markdown)$/i.test(file.name) || file.mimeType === 'text/markdown';
  const isSpreadsheet =
    /\.(xlsx|xls|ods|csv|tsv)$/i.test(file.name) ||
    file.mimeType === 'text/csv' ||
    file.mimeType.includes('spreadsheet') ||
    file.mimeType.includes('excel');
  const isEditableText =
    file.mimeType.startsWith('text/') ||
    file.mimeType === 'application/json' ||
    /\.(md|markdown|txt|csv|tsv|json|log|xml|yaml|yml)$/i.test(file.name);

  const handleSaveNotes = async () => {
    if (notes === file.notes) return;
    setSavingNotes(true);
    try {
      await onUpdateFile({
        ...file,
        notes,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSaveTextContent = async () => {
    setSavingContent(true);
    try {
      const mime = file.mimeType || 'text/plain';
      const nextBlob = new Blob([draftContent], { type: `${mime};charset=utf-8` });
      await onUpdateFile({
        ...file,
        blob: nextBlob,
        size: nextBlob.size,
        textPreview: draftContent,
        updatedAt: new Date().toISOString(),
      });
      setEditingContent(false);
    } finally {
      setSavingContent(false);
    }
  };

  const handleSaveRename = async () => {
    const cleaned = draftName.trim();
    if (!cleaned || cleaned === file.name) {
      setRenaming(false);
      setDraftName(file.name);
      return;
    }
    await onUpdateFile({
      ...file,
      name: cleaned,
      updatedAt: new Date().toISOString(),
    });
    setRenaming(false);
  };

  const handleMoveFolder = async (nextFolderId: string) => {
    if (!nextFolderId || nextFolderId === file.folderId) return;
    await onUpdateFile({
      ...file,
      folderId: nextFolderId,
      parentFileId: null,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleTag = async (tagId: string) => {
    const exists = file.tags.includes(tagId);
    const nextTags = exists ? file.tags.filter((id) => id !== tagId) : [...file.tags, tagId];
    await onUpdateFile({
      ...file,
      tags: nextTags,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDownload = () => {
    if (!objectUrl) return;
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownloadVersion = (ver: FileVersion) => {
    if (!ver.blob) return;
    const url = URL.createObjectURL(ver.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = ver.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleManualSync = async (provider: CloudProvider) => {
    setSyncingProvider(provider);
    try {
      await onUploadToProvider(file, provider);
    } finally {
      setSyncingProvider(null);
    }
  };

  const driveState = file.syncStatus.googleDrive;
  const dropboxState = file.syncStatus.dropbox;

  return (
    <aside
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-zinc-200 bg-white shadow-xl"
      aria-label="Detalles del archivo"
    >
      <input
        ref={attachInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAttachFiles(file, e.target.files);
            e.target.value = '';
          }
        }}
      />

      <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-5 py-4">
        <div className="min-w-0 flex-1">
          {parentFile && (
            <button
              type="button"
              onClick={() => onSelectFile(parentFile.id)}
              className="mb-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
            >
              <ArrowLeft className="h-3 w-3" />
              Volver a {parentFile.name}
            </button>
          )}
          <div className="flex items-start gap-2.5">
            <FileTypeBadge fileName={file.name} mimeType={file.mimeType} size="md" />
            <div className="min-w-0 flex-1">
              {renaming ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveRename();
                      if (e.key === 'Escape') {
                        setRenaming(false);
                        setDraftName(file.name);
                      }
                    }}
                    autoFocus
                    className="w-full rounded-md border border-blue-600 px-2 py-1 text-sm font-medium text-zinc-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveRename}
                    className="whitespace-nowrap rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white"
                  >
                    Guardar
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-sm font-semibold text-zinc-900">{file.name}</h2>
                  <button
                    type="button"
                    onClick={() => setRenaming(true)}
                    className="shrink-0 rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                    title="Cambiar nombre"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                </div>
              )}
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                <span
                  className={`${detectedType.cssClass} font-medium`}
                  style={{ color: 'var(--ft-fg)' }}
                >
                  {detectedType.label}
                </span>{' '}
                · {folder ? folder.name : 'Biblioteca'}
                {parentFile ? ` · Adjunto en ${parentFile.name}` : ''} ·{' '}
                <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          aria-label="Cerrar panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
          {isImage && objectUrl ? (
            <div className="bg-white">
              <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-1.5">
                <span className="text-[11px] font-medium text-zinc-500">Vista previa de imagen</span>
                <button
                  type="button"
                  onClick={() => setPreviewExpanded(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                >
                  <Maximize2 className="h-3 w-3" />
                  Ampliar
                </button>
              </div>
              <img
                src={objectUrl}
                alt={file.name}
                referrerPolicy="no-referrer"
                className="max-h-60 w-full bg-white object-contain"
              />
            </div>
          ) : isPdf && file.blob ? (
            <div className="bg-white">
              <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-3 py-1.5">
                <span className="text-[11px] font-medium text-zinc-500">Vista previa PDF</span>
                <div className="flex items-center gap-3">
                  <a
                    href="https://www.ilovepdf.com/es"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:underline"
                    title="Abrir herramientas para editar, unir o convertir PDFs en iLovePDF"
                  >
                    <Wrench className="h-3 w-3" />
                    Herramientas PDF
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewExpanded(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    <Maximize2 className="h-3 w-3" />
                    Ampliar
                  </button>
                </div>
              </div>
              <PdfCanvasPreview blob={file.blob} fileName={file.name} />
            </div>
          ) : isWordDoc && file.blob ? (
            <div className="bg-white">
              <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-1.5">
                <span className="text-[11px] font-medium text-zinc-500">Vista previa Word</span>
                <button
                  type="button"
                  onClick={() => setPreviewExpanded(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                >
                  <Maximize2 className="h-3 w-3" />
                  Ampliar
                </button>
              </div>
              <DocxPreview blob={file.blob} fileName={file.name} />
            </div>
          ) : isVideo && objectUrl ? (
            <video src={objectUrl} controls className="max-h-60 w-full bg-black" />
          ) : isAudio && objectUrl ? (
            <div className="p-4">
              <audio src={objectUrl} controls className="w-full" />
            </div>
          ) : isSpreadsheet && file.blob && !rawTextMode ? (
            <div className="bg-white">
              <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2">
                <span className="text-[11px] font-medium text-zinc-500">
                  Vista previa de hoja de cálculo
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewExpanded(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    <Maximize2 className="h-3 w-3" />
                    Ampliar
                  </button>
                  {isEditableText && (
                    <button
                      type="button"
                      onClick={() => setRawTextMode(true)}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Ver texto / editar
                    </button>
                  )}
                </div>
              </div>
              <SpreadsheetPreview blob={file.blob} fileName={file.name} />
            </div>
          ) : isEditableText ? (
            <div className="bg-white">
              <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-zinc-500">
                    {isMarkdown && !editingContent && !rawTextMode
                      ? 'Vista previa Markdown'
                      : 'Contenido del documento'}
                  </span>
                  {isSpreadsheet && (
                    <button
                      type="button"
                      onClick={() => setRawTextMode(false)}
                      className="text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      Volver a tabla
                    </button>
                  )}
                </div>
                {editingContent ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingContent(false);
                        setDraftContent(file.textPreview || '');
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveTextContent}
                      disabled={savingContent}
                      className="rounded bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                    >
                      {savingContent ? 'Guardando...' : 'Guardar texto'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    {isMarkdown && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreviewExpanded(true)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                        >
                          <Maximize2 className="h-3 w-3" />
                          Ampliar
                        </button>
                        <button
                          type="button"
                          onClick={() => setRawTextMode((v) => !v)}
                          className="text-xs text-zinc-600 hover:text-zinc-900"
                        >
                          {rawTextMode ? 'Vista previa' : 'Ver código'}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingContent(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                    >
                      <Pencil className="h-3 w-3" />
                      Editar
                    </button>
                  </div>
                )}
              </div>
              {editingContent ? (
                <textarea
                  rows={8}
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  className="w-full p-3.5 font-mono text-xs leading-relaxed text-zinc-800 focus:outline-none"
                />
              ) : isMarkdown && !rawTextMode ? (
                <MarkdownPreview content={file.textPreview || ''} />
              ) : (
                <pre className="max-h-56 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-700 whitespace-pre-wrap">
                  {file.textPreview || 'Documento vacío. Haz clic en "Editar" para escribir.'}
                </pre>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
              <FileTypeBadge fileName={file.name} mimeType={file.mimeType} size="md" />
              <p className="mt-2.5 text-xs font-medium text-zinc-700">
                {detectedType.label} (.{detectedType.extension.toLowerCase()})
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Descárgalo en local para abrirlo con su programa correspondiente.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={!objectUrl}
            className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar copia local
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(file)}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            A papelera
          </button>
        </div>

        {/* Archivos adjuntos dentro de esta nota o archivo */}
        {!parentFile && (
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingAttachment(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setIsDraggingAttachment(false);
              }
            }}
            onDrop={(e) => {
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingAttachment(false);
                onAttachFiles(file, e.dataTransfer.files);
              }
            }}
            className={`space-y-2.5 rounded-lg border p-3.5 transition-colors ${
              isDraggingAttachment
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-zinc-200 bg-zinc-50/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                <Paperclip className="h-3.5 w-3.5 text-zinc-500" />
                Archivos adjuntos aquí ({attachments.length})
              </h3>
              <button
                type="button"
                onClick={() => attachInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
              >
                <Upload className="h-3 w-3" />
                Adjuntar archivo
              </button>
            </div>

            {attachments.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Arrastra un archivo aquí o pulsa <strong>Adjuntar archivo</strong> para guardarlo
                directamente ligado a este documento o nota.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200 rounded-md border border-zinc-200 bg-white">
                {attachments.map((att) => {
                  const attType = detectFileType(att.name, att.mimeType);
                  return (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2 hover:bg-zinc-50"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectFile(att.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <FileTypeBadge fileName={att.name} mimeType={att.mimeType} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-zinc-900">{att.name}</p>
                          <p className="truncate text-[11px] text-zinc-500">
                            <span
                              className={`${attType.cssClass} font-medium`}
                              style={{ color: 'var(--ft-fg)' }}
                            >
                              {attType.label}
                            </span>{' '}
                            · <span className="font-mono tabular-nums">{formatBytes(att.size)}</span>
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(att)}
                        title="Eliminar adjunto"
                        className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="space-y-2 border-t border-zinc-100 pt-4">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
            <FolderInput className="h-3.5 w-3.5 text-zinc-500" />
            Carpeta donde se guarda
          </label>
          <select
            value={file.folderId}
            onChange={(e) => handleMoveFolder(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 focus:border-blue-600 focus:outline-none"
          >
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.syncMode === 'auto-cloud' ? 'Copia en nube' : 'Solo en equipo'})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2 border-t border-zinc-100 pt-4">
          <h3 className="text-xs font-semibold text-zinc-900">Registro en biblioteca</h3>
          <dl className="grid grid-cols-2 gap-y-2 text-xs">
            <dt className="text-zinc-500">Agregado</dt>
            <dd className="text-right font-mono tabular-nums text-zinc-800">
              {formatExactDateTime(file.createdAt)}
            </dd>
            <dt className="text-zinc-500">Última edición</dt>
            <dd className="text-right font-mono tabular-nums text-zinc-800">
              {formatExactDateTime(file.updatedAt)}
            </dd>
            <dt className="text-zinc-500">Tipo detectado</dt>
            <dd
              className="truncate text-right font-mono text-zinc-700"
              title={file.mimeType || undefined}
            >
              <span className={`${detectedType.cssClass} font-semibold`} style={{ color: 'var(--ft-fg)' }}>
                {detectedType.label}
              </span>{' '}
              (.{detectedType.extension.toLowerCase()})
            </dd>
            {file.contentHash && (
              <>
                <dt className="text-zinc-500">Huella SHA-256</dt>
                <dd className="truncate text-right font-mono text-[11px] text-zinc-600" title={file.contentHash}>
                  {file.contentHash.slice(0, 12)}…
                </dd>
              </>
            )}
          </dl>
        </div>

        {file.versions && file.versions.length > 0 && (
          <div className="space-y-2.5 border-t border-zinc-100 pt-4">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <History className="h-3.5 w-3.5 text-zinc-500" />
              Historial de versiones ({file.versions.length})
            </h3>
            <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-zinc-50/60">
              {file.versions.map((ver, idx) => (
                <div key={ver.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-900">
                      v{file.versions!.length - idx} · {ver.fileName}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-zinc-500">
                      {formatBytes(ver.size)} · {formatExactDateTime(ver.savedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {ver.blob && (
                      <button
                        type="button"
                        onClick={() => handleDownloadVersion(ver)}
                        title="Descargar esta versión"
                        className="rounded border border-zinc-200 bg-white p-1 text-zinc-700 hover:bg-zinc-50"
                      >
                        <Download className="h-3 w-3" />
                      </button>
                    )}
                    {onRestoreVersion && (
                      <button
                        type="button"
                        disabled={restoringVerId === ver.id}
                        onClick={async () => {
                          setRestoringVerId(ver.id);
                          try {
                            await onRestoreVersion(file, ver);
                          } finally {
                            setRestoringVerId(null);
                          }
                        }}
                        title="Restaurar como versión actual"
                        className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restaurar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5 border-t border-zinc-100 pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-zinc-900">Notas del archivo</h3>
            {notes !== file.notes && (
              <button
                type="button"
                onClick={handleSaveNotes}
                disabled={savingNotes}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                {savingNotes ? 'Guardando...' : 'Guardar nota'}
              </button>
            )}
          </div>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={handleSaveNotes}
            placeholder="Añade una nota para recordar detalles de este archivo..."
            className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs leading-relaxed text-zinc-800 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="space-y-2.5 border-t border-zinc-100 pt-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
            <Tag className="h-3.5 w-3.5 text-zinc-500" />
            Etiquetas personalizadas
          </h3>
          {tags.length === 0 ? (
            <p className="text-xs text-zinc-500">No hay etiquetas creadas todavía.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => {
                const active = file.tags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => handleToggleTag(tag.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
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

        <div className="space-y-3 border-t border-zinc-100 pt-4">
          <h3 className="text-xs font-semibold text-zinc-900">Almacenamiento local y en la nube</h3>

          <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-zinc-50/60">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-zinc-600" />
                <div>
                  <p className="text-xs font-medium text-zinc-900">En este equipo</p>
                  <p className="text-[11px] text-zinc-500">
                    {file.blob ? 'Disponible sin conexión en este dispositivo' : 'Solo referencia en nube'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-emerald-700">Guardado</span>
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-900">Google Drive</p>
                <p className="truncate text-[11px] text-zinc-500">
                  {driveState?.status === 'synced' && driveState.syncedAt
                    ? `Subido el ${formatExactDateTime(driveState.syncedAt)}`
                    : driveState?.status === 'error'
                      ? driveState.error || 'Error al sincronizar'
                      : driveConnected
                        ? 'Listo para subir'
                        : 'Conecta Google Drive en Nube'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {driveState?.webViewLink && (
                  <a
                    href={driveState.webViewLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Abrir
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {file.blob && (
                  <button
                    type="button"
                    disabled={!driveConnected || syncingProvider === 'google-drive'}
                    onClick={() => handleManualSync('google-drive')}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
                  >
                    <CloudUpload className="h-3 w-3" />
                    {syncingProvider === 'google-drive'
                      ? 'Subiendo...'
                      : driveState?.status === 'synced'
                        ? 'Resubir'
                        : 'Subir'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-900">Dropbox</p>
                <p className="truncate text-[11px] text-zinc-500">
                  {dropboxState?.status === 'synced' && dropboxState.syncedAt
                    ? `Subido el ${formatExactDateTime(dropboxState.syncedAt)}`
                    : dropboxState?.status === 'error'
                      ? dropboxState.error || 'Error al sincronizar'
                      : dropboxConnected
                        ? 'Listo para subir'
                        : 'Conecta Dropbox en Nube'}
                </p>
              </div>
              {file.blob && (
                <button
                  type="button"
                  disabled={!dropboxConnected || syncingProvider === 'dropbox'}
                  onClick={() => handleManualSync('dropbox')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-40"
                >
                  <CloudUpload className="h-3 w-3" />
                  {syncingProvider === 'dropbox'
                    ? 'Subiendo...'
                    : dropboxState?.status === 'synced'
                      ? 'Resubir'
                      : 'Subir'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {previewExpanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Vista ampliada de ${file.name}`}
        >
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileTypeBadge fileName={file.name} mimeType={file.mimeType} size="sm" />
                <span className="truncate text-sm font-semibold text-zinc-900">{file.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!objectUrl}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewExpanded(false)}
                  className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                  aria-label="Cerrar vista ampliada"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-zinc-50">
              {isImage && objectUrl ? (
                <div className="flex h-full items-center justify-center p-4">
                  <img
                    src={objectUrl}
                    alt={file.name}
                    referrerPolicy="no-referrer"
                    className="max-h-[78vh] max-w-full rounded bg-white object-contain shadow-xs"
                  />
                </div>
              ) : isPdf && file.blob ? (
                <PdfCanvasPreview blob={file.blob} fileName={file.name} expanded />
              ) : isWordDoc && file.blob ? (
                <DocxPreview blob={file.blob} fileName={file.name} expanded />
              ) : isSpreadsheet && file.blob ? (
                <SpreadsheetPreview blob={file.blob} fileName={file.name} expanded />
              ) : isMarkdown ? (
                <div className="bg-white">
                  <MarkdownPreview content={file.textPreview || ''} expanded />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
