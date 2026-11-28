export type FileCategory =
  | 'excel'
  | 'word'
  | 'pdf'
  | 'powerpoint'
  | 'executable'
  | 'image'
  | 'video'
  | 'audio'
  | 'archive'
  | 'code'
  | 'text'
  | 'other';

export interface DetectedFileType {
  category: FileCategory;
  label: string;
  extension: string;
  cssClass: string;
}

const EXCEL_EXTS = new Set(['xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv', 'numbers']);
const WORD_EXTS = new Set(['docx', 'doc', 'docm', 'dotx', 'odt', 'rtf', 'pages']);
const PDF_EXTS = new Set(['pdf']);
const PPT_EXTS = new Set(['pptx', 'ppt', 'pptm', 'ppsx', 'odp', 'key']);
const EXE_EXTS = new Set([
  'exe',
  'msi',
  'bat',
  'cmd',
  'sh',
  'ps1',
  'app',
  'dmg',
  'pkg',
  'apk',
  'aab',
  'deb',
  'rpm',
  'appimage',
  'bin',
  'dll',
]);
const IMAGE_EXTS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'svg',
  'bmp',
  'ico',
  'tif',
  'tiff',
  'heic',
  'avif',
  'psd',
  'ai',
  'fig',
]);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'avi', 'mkv', 'webm', 'wmv', 'flv', 'm4v', '3gp']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'wma', 'opus']);
const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'iso']);
const CODE_EXTS = new Set([
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'java',
  'c',
  'cpp',
  'h',
  'cs',
  'php',
  'rb',
  'go',
  'rs',
  'swift',
  'kt',
  'html',
  'htm',
  'css',
  'scss',
  'json',
  'xml',
  'yaml',
  'yml',
  'sql',
  'env',
]);
const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'log', 'ini', 'conf', 'cfg']);

export function extractFileExtension(fileName: string): string {
  const clean = fileName.trim();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) return '';
  return clean.slice(lastDot + 1).toLowerCase();
}

export function detectFileType(fileName: string, mimeType = ''): DetectedFileType {
  const ext = extractFileExtension(fileName);
  const mime = mimeType.toLowerCase();

  if (
    EXCEL_EXTS.has(ext) ||
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv'
  ) {
    return {
      category: 'excel',
      label: ext === 'csv' ? 'Hoja CSV' : 'Excel',
      extension: ext ? ext.toUpperCase() : 'XLS',
      cssClass: 'ftype-excel',
    };
  }

  if (
    WORD_EXTS.has(ext) ||
    mime.includes('wordprocessingml') ||
    mime === 'application/msword' ||
    mime === 'application/rtf'
  ) {
    return {
      category: 'word',
      label: 'Word',
      extension: ext ? ext.toUpperCase() : 'DOC',
      cssClass: 'ftype-word',
    };
  }

  if (PDF_EXTS.has(ext) || mime === 'application/pdf') {
    return {
      category: 'pdf',
      label: 'PDF',
      extension: 'PDF',
      cssClass: 'ftype-pdf',
    };
  }

  if (
    PPT_EXTS.has(ext) ||
    mime.includes('presentationml') ||
    mime === 'application/vnd.ms-powerpoint'
  ) {
    return {
      category: 'powerpoint',
      label: 'Presentación',
      extension: ext ? ext.toUpperCase() : 'PPT',
      cssClass: 'ftype-ppt',
    };
  }

  if (
    EXE_EXTS.has(ext) ||
    mime === 'application/x-msdownload' ||
    mime === 'application/x-executable' ||
    mime === 'application/vnd.android.package-archive'
  ) {
    return {
      category: 'executable',
      label: 'Ejecutable',
      extension: ext ? ext.toUpperCase() : 'EXE',
      cssClass: 'ftype-exe',
    };
  }

  if (IMAGE_EXTS.has(ext) || mime.startsWith('image/')) {
    return {
      category: 'image',
      label: 'Imagen',
      extension: ext ? ext.toUpperCase() : 'IMG',
      cssClass: 'ftype-image',
    };
  }

  if (VIDEO_EXTS.has(ext) || mime.startsWith('video/')) {
    return {
      category: 'video',
      label: 'Video',
      extension: ext ? ext.toUpperCase() : 'VID',
      cssClass: 'ftype-video',
    };
  }

  if (AUDIO_EXTS.has(ext) || mime.startsWith('audio/')) {
    return {
      category: 'audio',
      label: 'Audio',
      extension: ext ? ext.toUpperCase() : 'AUD',
      cssClass: 'ftype-audio',
    };
  }

  if (
    ARCHIVE_EXTS.has(ext) ||
    mime === 'application/zip' ||
    mime.includes('compressed') ||
    mime.includes('tar') ||
    mime.includes('rar')
  ) {
    return {
      category: 'archive',
      label: 'Comprimido',
      extension: ext ? ext.toUpperCase() : 'ZIP',
      cssClass: 'ftype-archive',
    };
  }

  if (CODE_EXTS.has(ext) || mime === 'application/json' || mime.includes('javascript')) {
    return {
      category: 'code',
      label: 'Código / Datos',
      extension: ext ? ext.toUpperCase() : 'DAT',
      cssClass: 'ftype-code',
    };
  }

  if (TEXT_EXTS.has(ext) || mime.startsWith('text/')) {
    return {
      category: 'text',
      label: ext === 'md' || ext === 'markdown' ? 'Nota Markdown' : 'Texto',
      extension: ext ? ext.toUpperCase() : 'TXT',
      cssClass: 'ftype-text',
    };
  }

  return {
    category: 'other',
    label: 'Archivo',
    extension: ext ? ext.slice(0, 5).toUpperCase() : 'FILE',
    cssClass: 'ftype-other',
  };
}

export const FILE_CATEGORY_FILTERS: { id: FileCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'Todos los tipos' },
  { id: 'pdf', label: 'PDF (Rojo)' },
  { id: 'word', label: 'Word (Azul)' },
  { id: 'excel', label: 'Excel / CSV (Verde)' },
  { id: 'powerpoint', label: 'Presentaciones (Naranja)' },
  { id: 'image', label: 'Imágenes (Cian)' },
  { id: 'video', label: 'Videos (Morado)' },
  { id: 'audio', label: 'Audio (Rosa)' },
  { id: 'archive', label: 'Comprimidos (Ámbar)' },
  { id: 'executable', label: 'Ejecutables .exe (Índigo)' },
  { id: 'code', label: 'Código / Datos (Turquesa)' },
  { id: 'text', label: 'Notas / Texto' },
];
