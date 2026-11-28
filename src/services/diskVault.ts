import type {
  CustomTag,
  FileVersion,
  FolderItem,
  FolderReminder,
  LibraryFile,
  LibrarySettings,
} from '../types/library';
import { getFolderPathChain } from '../utils/fileHelpers';
import { extractTextPreview, getMetaItem, removeMetaItem, setMetaItem } from './localDb';

const DISK_HANDLE_META_KEY = 'disk_vault_handle_v1';
const DISK_LAST_SYNC_META_KEY = 'disk_vault_last_sync_v1';
const META_FILENAME = '_nubeteca_meta.json';
const LEGACY_MANIFEST_FILENAME = '_nubeteca_manifest.json';

type PermissionMode = 'read' | 'readwrite';

interface DirectoryHandleWithPermissions extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor?: { mode?: PermissionMode }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: PermissionMode }) => Promise<PermissionState>;
}

interface StoredFileVersionMeta {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  contentHash?: string;
  savedAt: string;
  versionPath?: string;
}

interface StoredFileMeta extends Omit<LibraryFile, 'blob' | 'versions'> {
  diskPath?: string;
  versions?: StoredFileVersionMeta[];
}

interface DiskVaultManifest {
  app: string;
  version: number;
  exportedAt: string;
  folders: FolderItem[];
  files: StoredFileMeta[];
  reminders: FolderReminder[];
  tags: CustomTag[];
  settings?: LibrarySettings;
}

export interface DiskVaultData {
  folders: FolderItem[];
  files: LibraryFile[];
  reminders: FolderReminder[];
  tags: CustomTag[];
  hadManifest: boolean;
}

function sanitizeSegment(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return cleaned || 'sin_nombre';
}

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export async function getSavedDiskDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const record = await getMetaItem<{ id: string; handle: FileSystemDirectoryHandle }>(
      DISK_HANDLE_META_KEY
    );
    return record?.handle || null;
  } catch {
    return null;
  }
}

export async function saveDiskDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  await setMetaItem(DISK_HANDLE_META_KEY, { id: DISK_HANDLE_META_KEY, handle });
}

export async function clearSavedDiskDirectoryHandle(): Promise<void> {
  await removeMetaItem(DISK_HANDLE_META_KEY);
  await removeMetaItem(DISK_LAST_SYNC_META_KEY);
}

export async function getSavedLastDiskSync(): Promise<string | null> {
  const rec = await getMetaItem<{ id: string; syncedAt: string }>(DISK_LAST_SYNC_META_KEY);
  return rec?.syncedAt || null;
}

export async function queryDiskPermission(
  handle: FileSystemDirectoryHandle
): Promise<PermissionState> {
  const ext = handle as DirectoryHandleWithPermissions;
  if (typeof ext.queryPermission === 'function') {
    try {
      return await ext.queryPermission({ mode: 'readwrite' });
    } catch {
      return 'prompt';
    }
  }
  return 'granted';
}

export async function requestDiskPermission(
  handle: FileSystemDirectoryHandle
): Promise<PermissionState> {
  const ext = handle as DirectoryHandleWithPermissions;
  if (typeof ext.requestPermission === 'function') {
    try {
      return await ext.requestPermission({ mode: 'readwrite' });
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}

export async function pickDiskDirectory(): Promise<FileSystemDirectoryHandle> {
  const win = window as Window & {
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: PermissionMode;
      startIn?: string;
    }) => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof win.showDirectoryPicker !== 'function') {
    throw new Error(
      'Este navegador no permite vincular carpetas directamente. Usa Chrome o Edge en escritorio, o restaura usando "Importar carpeta existente".'
    );
  }
  return win.showDirectoryPicker({
    id: 'nubeteca-local-vault',
    mode: 'readwrite',
    startIn: 'documents',
  });
}

async function ensureSubdir(
  root: FileSystemDirectoryHandle,
  segments: string[]
): Promise<FileSystemDirectoryHandle> {
  let current = root;
  for (const seg of segments) {
    current = await current.getDirectoryHandle(seg, { create: true });
  }
  return current;
}

async function writeBlobToRelativePath(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  blob: Blob
): Promise<void> {
  const parts = relativePath.split('/').filter(Boolean);
  if (parts.length === 0) return;
  const fileName = parts[parts.length - 1];
  const dirHandle = await ensureSubdir(root, parts.slice(0, -1));
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
}

async function readBlobAtRelativePath(
  root: FileSystemDirectoryHandle,
  relativePath: string
): Promise<Blob | null> {
  const parts = relativePath.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  try {
    let dir = root;
    for (const seg of parts.slice(0, -1)) {
      dir = await dir.getDirectoryHandle(seg);
    }
    const fileHandle = await dir.getFileHandle(parts[parts.length - 1]);
    return await fileHandle.getFile();
  } catch {
    return null;
  }
}

export async function syncLibraryToDiskFolder(
  rootHandle: FileSystemDirectoryHandle,
  payload: {
    folders: FolderItem[];
    files: LibraryFile[];
    reminders: FolderReminder[];
    tags: CustomTag[];
    settings: LibrarySettings;
  }
): Promise<string> {
  const folderMap = new Map<string, FolderItem>();
  for (const f of payload.folders) folderMap.set(f.id, f);

  const usedPaths = new Set<string>();
  const reserveUniquePath = (segments: string[], fileName: string): string => {
    const cleanDir = segments.map(sanitizeSegment);
    const cleanName = sanitizeSegment(fileName);
    const prefix = cleanDir.length > 0 ? `${cleanDir.join('/')}/` : '';
    let candidate = `${prefix}${cleanName}`;
    if (!usedPaths.has(candidate.toLowerCase())) {
      usedPaths.add(candidate.toLowerCase());
      return candidate;
    }
    const dot = cleanName.lastIndexOf('.');
    const base = dot > 0 ? cleanName.slice(0, dot) : cleanName;
    const ext = dot > 0 ? cleanName.slice(dot) : '';
    let idx = 2;
    while (usedPaths.has(`${prefix}${base} (${idx})${ext}`.toLowerCase())) {
      idx += 1;
    }
    candidate = `${prefix}${base} (${idx})${ext}`;
    usedPaths.add(candidate.toLowerCase());
    return candidate;
  };

  // Ensure every active folder exists on disk even if empty
  for (const folder of payload.folders) {
    if (folder.deletedAt) continue;
    const chain = getFolderPathChain(folder.id, folderMap).map((c) => sanitizeSegment(c.name));
    await ensureSubdir(rootHandle, ['biblioteca', ...chain]);
  }

  const storedFiles: StoredFileMeta[] = [];

  for (const file of payload.files) {
    const chain = getFolderPathChain(file.folderId, folderMap).map((c) => c.name);
    const baseSegments = file.deletedAt
      ? ['_Papelera', ...(chain.length > 0 ? chain : ['Sin_carpeta'])]
      : ['biblioteca', ...(chain.length > 0 ? chain : ['Sin_carpeta'])];

    let diskPath: string | undefined;
    if (file.blob) {
      diskPath = reserveUniquePath(baseSegments, file.name);
      await writeBlobToRelativePath(rootHandle, diskPath, file.blob);
    }

    const storedVersions: StoredFileVersionMeta[] = [];
    for (const ver of file.versions || []) {
      let versionPath: string | undefined;
      if (ver.blob) {
        versionPath = `_versiones/${sanitizeSegment(file.id)}/${sanitizeSegment(ver.id)}_${sanitizeSegment(ver.fileName)}`;
        await writeBlobToRelativePath(rootHandle, versionPath, ver.blob);
      }
      storedVersions.push({
        id: ver.id,
        fileName: ver.fileName,
        mimeType: ver.mimeType,
        size: ver.size,
        contentHash: ver.contentHash,
        savedAt: ver.savedAt,
        versionPath,
      });
    }

    const { blob: _omitBlob, versions: _omitVersions, ...rest } = file;
    storedFiles.push({
      ...rest,
      diskPath,
      versions: storedVersions.length > 0 ? storedVersions : undefined,
    });
  }

  const syncedAt = new Date().toISOString();
  const manifest: DiskVaultManifest = {
    app: 'Nubeteca',
    version: 1,
    exportedAt: syncedAt,
    folders: payload.folders,
    files: storedFiles,
    reminders: payload.reminders,
    tags: payload.tags,
    settings: payload.settings,
  };

  const manifestBlob = new Blob([JSON.stringify(manifest, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  await writeBlobToRelativePath(rootHandle, META_FILENAME, manifestBlob);
  await setMetaItem(DISK_LAST_SYNC_META_KEY, { id: DISK_LAST_SYNC_META_KEY, syncedAt });
  return syncedAt;
}

async function collectAllEntriesFromDirectoryHandle(
  root: FileSystemDirectoryHandle,
  prefix = ''
): Promise<Map<string, File>> {
  const map = new Map<string, File>();
  const ext = root as DirectoryHandleWithPermissions;
  if (typeof ext.entries !== 'function') return map;

  for await (const [name, handle] of ext.entries()) {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'file') {
      const file = await (handle as FileSystemFileHandle).getFile();
      map.set(rel, file);
    } else if (handle.kind === 'directory') {
      const nested = await collectAllEntriesFromDirectoryHandle(
        handle as FileSystemDirectoryHandle,
        rel
      );
      for (const [k, v] of nested.entries()) {
        map.set(k, v);
      }
    }
  }
  return map;
}

async function parseDiskFileMap(fileMapByRelPath: Map<string, File>): Promise<DiskVaultData> {
  const metaFile =
    fileMapByRelPath.get(META_FILENAME) || fileMapByRelPath.get(LEGACY_MANIFEST_FILENAME);

  if (metaFile) {
    const raw = JSON.parse(await metaFile.text()) as DiskVaultManifest;
    const restoredFiles: LibraryFile[] = [];

    for (const meta of raw.files || []) {
      const candidatePath =
        meta.diskPath || (meta as StoredFileMeta & { zipPath?: string }).zipPath;
      const fileObj = candidatePath ? fileMapByRelPath.get(candidatePath) : undefined;
      const blob = fileObj
        ? new Blob([await fileObj.arrayBuffer()], {
            type: meta.mimeType || fileObj.type || 'application/octet-stream',
          })
        : undefined;

      const restoredVersions: FileVersion[] = [];
      for (const ver of meta.versions || []) {
        const verPath =
          ver.versionPath || (ver as StoredFileVersionMeta & { zipPath?: string }).zipPath;
        const verFile = verPath ? fileMapByRelPath.get(verPath) : undefined;
        const verBlob = verFile
          ? new Blob([await verFile.arrayBuffer()], {
              type: ver.mimeType || verFile.type || 'application/octet-stream',
            })
          : undefined;
        restoredVersions.push({
          id: ver.id,
          fileName: ver.fileName,
          mimeType: ver.mimeType,
          size: ver.size,
          blob: verBlob,
          contentHash: ver.contentHash,
          savedAt: ver.savedAt,
        });
      }

      const { diskPath: _d, versions: _v, ...cleanMeta } = meta as StoredFileMeta & {
        zipPath?: string;
      };
      delete (cleanMeta as { zipPath?: string }).zipPath;

      restoredFiles.push({
        ...cleanMeta,
        blob,
        versions: restoredVersions.length > 0 ? restoredVersions : undefined,
      });
    }

    return {
      folders: raw.folders || [],
      files: restoredFiles,
      reminders: raw.reminders || [],
      tags: raw.tags || [],
      hadManifest: true,
    };
  }

  // No Nubeteca manifest yet: import regular directories/files found on disk
  const nowIso = new Date().toISOString();
  const folderByPath = new Map<string, FolderItem>();
  const folders: FolderItem[] = [];
  const files: LibraryFile[] = [];
  let seq = 0;

  const ensureFolder = (segments: string[]): FolderItem => {
    const cleanSegs = segments.length > 0 ? segments : ['Carpeta local'];
    let parentId: string | null = null;
    let built = '';
    let lastFolder: FolderItem | null = null;

    for (const seg of cleanSegs) {
      built = built ? `${built}/${seg}` : seg;
      const existing = folderByPath.get(built);
      if (existing) {
        parentId = existing.id;
        lastFolder = existing;
      } else {
        seq += 1;
        const created: FolderItem = {
          id: `fld_disk_${Date.now().toString(36)}_${seq}`,
          name: seg,
          parentId,
          purposeNote: 'Carpeta conectada desde tu almacenamiento local en disco.',
          syncMode: 'local',
          cloudTargets: [],
          tags: [],
          sortOrder: folders.filter((f) => f.parentId === parentId).length,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        folderByPath.set(built, created);
        folders.push(created);
        parentId = created.id;
        lastFolder = created;
      }
    }
    return lastFolder!;
  };

  for (const [relPath, fileObj] of fileMapByRelPath.entries()) {
    if (relPath.startsWith('_') || fileObj.name.startsWith('.')) continue;
    const parts = relPath.split('/').filter(Boolean);
    const dirSegments = parts.slice(0, -1);
    const folder = ensureFolder(dirSegments);
    const textPreview = await extractTextPreview(fileObj, fileObj.type, fileObj.name);
    seq += 1;
    files.push({
      id: `file_disk_${Date.now().toString(36)}_${seq}`,
      folderId: folder.id,
      name: fileObj.name,
      mimeType: fileObj.type || 'application/octet-stream',
      size: fileObj.size,
      blob: fileObj,
      textPreview,
      tags: [],
      notes: '',
      storageLocation: 'local',
      syncStatus: {},
      sortOrder: files.length,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return {
    folders,
    files,
    reminders: [],
    tags: [],
    hadManifest: false,
  };
}

export async function readLibraryFromDiskHandle(
  rootHandle: FileSystemDirectoryHandle
): Promise<DiskVaultData> {
  // Fast check for manifest directly before full traversal if present
  const manifestBlob =
    (await readBlobAtRelativePath(rootHandle, META_FILENAME)) ||
    (await readBlobAtRelativePath(rootHandle, LEGACY_MANIFEST_FILENAME));

  if (manifestBlob) {
    const raw = JSON.parse(await manifestBlob.text()) as DiskVaultManifest;
    const restoredFiles: LibraryFile[] = [];

    for (const meta of raw.files || []) {
      const candidatePath =
        meta.diskPath || (meta as StoredFileMeta & { zipPath?: string }).zipPath;
      const diskBlob = candidatePath
        ? await readBlobAtRelativePath(rootHandle, candidatePath)
        : null;
      const blob = diskBlob
        ? new Blob([await diskBlob.arrayBuffer()], {
            type: meta.mimeType || diskBlob.type || 'application/octet-stream',
          })
        : undefined;

      const restoredVersions: FileVersion[] = [];
      for (const ver of meta.versions || []) {
        const verPath =
          ver.versionPath || (ver as StoredFileVersionMeta & { zipPath?: string }).zipPath;
        const verDiskBlob = verPath ? await readBlobAtRelativePath(rootHandle, verPath) : null;
        const verBlob = verDiskBlob
          ? new Blob([await verDiskBlob.arrayBuffer()], {
              type: ver.mimeType || verDiskBlob.type || 'application/octet-stream',
            })
          : undefined;
        restoredVersions.push({
          id: ver.id,
          fileName: ver.fileName,
          mimeType: ver.mimeType,
          size: ver.size,
          blob: verBlob,
          contentHash: ver.contentHash,
          savedAt: ver.savedAt,
        });
      }

      const { diskPath: _d, versions: _v, ...cleanMeta } = meta as StoredFileMeta & {
        zipPath?: string;
      };
      delete (cleanMeta as { zipPath?: string }).zipPath;
      restoredFiles.push({
        ...cleanMeta,
        blob,
        versions: restoredVersions.length > 0 ? restoredVersions : undefined,
      });
    }

    return {
      folders: raw.folders || [],
      files: restoredFiles,
      reminders: raw.reminders || [],
      tags: raw.tags || [],
      hadManifest: true,
    };
  }

  const allEntries = await collectAllEntriesFromDirectoryHandle(rootHandle);
  return parseDiskFileMap(allEntries);
}

export async function readLibraryFromWebkitFileList(fileList: FileList): Promise<DiskVaultData> {
  const fileMapByRelPath = new Map<string, File>();
  const rawList = Array.from(fileList);
  for (const file of rawList) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    // Strip the outermost selected folder name so paths match disk root (_nubeteca_meta.json, biblioteca/...)
    const firstSlash = rel.indexOf('/');
    const normalized = firstSlash >= 0 ? rel.slice(firstSlash + 1) : rel;
    if (normalized) {
      fileMapByRelPath.set(normalized, file);
    }
  }
  return parseDiskFileMap(fileMapByRelPath);
}
