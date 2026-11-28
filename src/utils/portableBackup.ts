import JSZip from 'jszip';
import type {
  CustomTag,
  FileVersion,
  FolderItem,
  FolderReminder,
  LibraryFile,
  LibrarySettings,
} from '../types/library';
import { getFolderPathChain, makeUniqueFileName } from './fileHelpers';

interface PortableVersionRecord extends Omit<FileVersion, 'blob'> {
  blobPath?: string;
}

interface PortableFileRecord extends Omit<LibraryFile, 'blob' | 'versions'> {
  blobPath?: string;
  versions?: PortableVersionRecord[];
}

interface PortableManifest {
  format: 'nubeteca-backup-v1';
  exportedAt: string;
  folders: FolderItem[];
  files: PortableFileRecord[];
  reminders: FolderReminder[];
  tags: CustomTag[];
  settings: LibrarySettings;
}

function sanitizeZipSegment(name: string): string {
  return name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').trim() || 'sin_nombre';
}

export async function exportLibraryToZip(params: {
  folders: FolderItem[];
  files: LibraryFile[];
  reminders: FolderReminder[];
  tags: CustomTag[];
  settings: LibrarySettings;
}): Promise<Blob> {
  const zip = new JSZip();
  const folderMap = new Map<string, FolderItem>();
  for (const f of params.folders) {
    folderMap.set(f.id, f);
  }

  const usedReadablePaths = new Set<string>();
  const portableFiles: PortableFileRecord[] = [];

  for (const file of params.files) {
    const chain = getFolderPathChain(file.folderId, folderMap);
    const dirSegments =
      chain.length > 0 ? chain.map((c) => sanitizeZipSegment(c.name)) : ['Biblioteca'];
    const baseDir = file.deletedAt
      ? ['_Papelera', ...dirSegments].join('/')
      : ['biblioteca', ...dirSegments].join('/');

    let blobPath: string | undefined;
    if (file.blob) {
      const safeName = sanitizeZipSegment(file.name);
      const existingInDir = new Set<string>();
      for (const p of usedReadablePaths) {
        if (p.startsWith(`${baseDir}/`)) {
          existingInDir.add(p.slice(baseDir.length + 1).toLowerCase());
        }
      }
      const uniqueName = makeUniqueFileName(safeName, existingInDir);
      blobPath = `${baseDir}/${uniqueName}`;
      usedReadablePaths.add(blobPath);
      zip.file(blobPath, file.blob);
    }

    const portableVersions: PortableVersionRecord[] = [];
    if (file.versions && file.versions.length > 0) {
      for (const ver of file.versions) {
        let verBlobPath: string | undefined;
        if (ver.blob) {
          verBlobPath = `_versiones/${file.id}/${ver.id}_${sanitizeZipSegment(ver.fileName)}`;
          zip.file(verBlobPath, ver.blob);
        }
        const { blob: _ignoredVerBlob, ...verRest } = ver;
        portableVersions.push({ ...verRest, blobPath: verBlobPath });
      }
    }

    const { blob: _ignoredBlob, versions: _ignoredVersions, ...fileRest } = file;
    portableFiles.push({
      ...fileRest,
      blobPath,
      versions: portableVersions.length > 0 ? portableVersions : undefined,
    });
  }

  const manifest: PortableManifest = {
    format: 'nubeteca-backup-v1',
    exportedAt: new Date().toISOString(),
    folders: params.folders,
    files: portableFiles,
    reminders: params.reminders,
    tags: params.tags,
    settings: params.settings,
  };

  zip.file('_nubeteca_manifest.json', JSON.stringify(manifest, null, 2));
  zip.file(
    'LEEME.txt',
    [
      'Respaldo portátil de Nubeteca',
      `Exportado el: ${new Date().toLocaleString('es-MX')}`,
      '',
      '- La carpeta "biblioteca/" contiene todos tus documentos organizados por carpetas reales para abrirlos directo en cualquier equipo.',
      '- El archivo "_nubeteca_manifest.json" conserva tus notas, etiquetas, recordatorios, adjuntos, orden personalizado e historial de versiones para restaurar el paquete completo dentro de Nubeteca.',
    ].join('\n')
  );

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function exportSelectedFilesToZip(files: LibraryFile[], folderMap: Map<string, FolderItem>): Promise<Blob> {
  const zip = new JSZip();
  const usedNamesByDir = new Map<string, Set<string>>();

  for (const file of files) {
    if (!file.blob) continue;
    const chain = getFolderPathChain(file.folderId, folderMap);
    const dirPath =
      chain.length > 0 ? chain.map((c) => sanitizeZipSegment(c.name)).join('/') : 'Biblioteca';
    let dirSet = usedNamesByDir.get(dirPath);
    if (!dirSet) {
      dirSet = new Set<string>();
      usedNamesByDir.set(dirPath, dirSet);
    }
    const safeName = sanitizeZipSegment(file.name);
    const uniqueName = makeUniqueFileName(safeName, dirSet);
    dirSet.add(uniqueName.toLowerCase());
    zip.file(`${dirPath}/${uniqueName}`, file.blob);
  }

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function importLibraryFromZip(zipFile: File): Promise<{
  folders: FolderItem[];
  files: LibraryFile[];
  reminders: FolderReminder[];
  tags: CustomTag[];
  settings?: LibrarySettings;
}> {
  const zip = await JSZip.loadAsync(zipFile);
  const manifestEntry = zip.file('_nubeteca_manifest.json');
  if (!manifestEntry) {
    throw new Error(
      'Este archivo .zip no contiene un respaldo completo de Nubeteca (_nubeteca_manifest.json). Si deseas importar archivos sueltos, usa "Importar carpeta".'
    );
  }

  const rawText = await manifestEntry.async('string');
  const manifest = JSON.parse(rawText) as PortableManifest;
  if (manifest.format !== 'nubeteca-backup-v1') {
    throw new Error('Formato de respaldo no compatible.');
  }

  const restoredFiles: LibraryFile[] = [];
  for (const pf of manifest.files) {
    let blob: Blob | undefined;
    if (pf.blobPath) {
      const entry = zip.file(pf.blobPath);
      if (entry) {
        const ab = await entry.async('arraybuffer');
        blob = new Blob([ab], { type: pf.mimeType || 'application/octet-stream' });
      }
    }

    const restoredVersions: FileVersion[] = [];
    if (pf.versions && pf.versions.length > 0) {
      for (const pv of pf.versions) {
        let verBlob: Blob | undefined;
        if (pv.blobPath) {
          const verEntry = zip.file(pv.blobPath);
          if (verEntry) {
            const ab = await verEntry.async('arraybuffer');
            verBlob = new Blob([ab], { type: pv.mimeType || 'application/octet-stream' });
          }
        }
        const { blobPath: _bp, ...verRest } = pv;
        restoredVersions.push({ ...verRest, blob: verBlob });
      }
    }

    const { blobPath: _fp, versions: _fv, ...fileRest } = pf;
    restoredFiles.push({
      ...fileRest,
      blob,
      versions: restoredVersions.length > 0 ? restoredVersions : undefined,
    });
  }

  return {
    folders: manifest.folders || [],
    files: restoredFiles,
    reminders: manifest.reminders || [],
    tags: manifest.tags || [],
    settings: manifest.settings,
  };
}
