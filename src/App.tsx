import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  CloudUpload,
  Download,
  ExternalLink,
  FilePlus2,
  Folder,
  FolderCheck,
  FolderInput,
  FolderOutput,
  FolderPlus,
  FolderSync,
  GripVertical,
  HardDrive,
  HelpCircle,
  Layers,
  LayoutGrid,
  List,
  Menu,
  Palette,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Tag,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { BatchFolderModal } from './components/BatchFolderModal';
import { BrandLogo } from './components/BrandLogo';
import { BulkTagModal } from './components/BulkTagModal';
import { CloudConnectionsView } from './components/CloudConnectionsView';
import { ConfirmModal } from './components/ConfirmModal';
import {
  DuplicateResolutionModal,
  type DuplicateCandidate,
  type DuplicateResolutionAction,
} from './components/DuplicateResolutionModal';
import { FileInspectorDrawer } from './components/FileInspectorDrawer';
import { FileTypeBadge } from './components/FileTypeBadge';
import { FolderModal } from './components/FolderModal';
import { FolderTemplateModal } from './components/FolderTemplateModal';
import { NewNoteModal } from './components/NewNoteModal';
import { OrganizeFilesIntoFoldersModal } from './components/OrganizeFilesIntoFoldersModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { QuickSearchModal } from './components/QuickSearchModal';
import { ReminderModal } from './components/ReminderModal';
import { RemindersView } from './components/RemindersView';
import { StorageQuotaWidget, type LocalStorageStats } from './components/StorageQuotaWidget';
import { TagsView } from './components/TagsView';
import { ThemeModal } from './components/ThemeModal';
import { TrashView } from './components/TrashView';
import {
  clearSavedDiskDirectoryHandle,
  getSavedDiskDirectoryHandle,
  getSavedLastDiskSync,
  isFileSystemAccessSupported,
  pickDiskDirectory,
  queryDiskPermission,
  readLibraryFromDiskHandle,
  readLibraryFromWebkitFileList,
  requestDiskPermission,
  saveDiskDirectoryHandle,
  syncLibraryToDiskFolder,
  type DiskVaultData,
} from './services/diskVault';
import {
  deleteDropboxFile,
  disconnectDropbox,
  fetchDropboxSpaceUsage,
  fetchDropboxStatus,
  listDropboxFiles,
  startDropboxOAuth,
  uploadFileToDropbox,
  type DropboxEntry,
  type DropboxStatusResponse,
  type DropboxStorageQuota,
} from './services/dropbox';
import {
  deleteGoogleDriveFile,
  downloadGoogleDriveFileBlob,
  ensureDriveFolder,
  fetchGoogleDriveQuota,
  getGoogleAccessToken,
  initGoogleAuth,
  listGoogleDriveFiles,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  uploadFileToGoogleDrive,
  type DriveFileSummary,
  type DriveStorageQuota,
} from './services/googleDrive';
import {
  extractTextPreview,
  loadFullLibrary,
  removeFolder,
  removeLibraryFile,
  removeReminder,
  removeTag,
  saveFolder,
  saveLibraryFile,
  saveReminder,
  saveSettings,
  saveTag,
} from './services/localDb';
import type {
  CloudProvider,
  ConfirmDialogState,
  CustomTag,
  FileVersion,
  FolderItem,
  FolderReminder,
  LibraryFile,
  LibrarySettings,
  NavSection,
  SyncMode,
  TagColor,
} from './types/library';
import {
  computeBlobSha256,
  getDescendantFolderIds,
  getFolderPathChain,
  makeUniqueFileName,
} from './utils/fileHelpers';
import {
  formatBytes,
  formatExactDateTime,
  formatShortDateTime,
  getReminderStatus,
  getTagAccentDotClass,
} from './utils/formatters';
import {
  detectFileType,
  FILE_CATEGORY_FILTERS,
  type FileCategory,
} from './utils/fileTypes';
import {
  exportLibraryToZip,
  exportSelectedFilesToZip,
  importLibraryFromZip,
} from './utils/portableBackup';
import {
  applyUserTheme,
  loadUserTheme,
  resolveAccentHex,
  saveUserTheme,
  type UserThemePrefs,
} from './utils/theme';

type LibraryScope = 'all' | 'local-only' | 'cloud-synced' | 'with-reminders' | 'trash';
type ViewMode = 'list' | 'grid';
type SortOrder = 'manual' | 'recent' | 'name' | 'size';

interface ToastBanner {
  id: string;
  tone: 'info' | 'success' | 'error';
  message: string;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function readAllDirectoryEntries(
  dirReader: FileSystemDirectoryReader
): Promise<FileSystemEntry[]> {
  const entries: FileSystemEntry[] = [];
  while (true) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      dirReader.readEntries(resolve, reject);
    });
    if (batch.length === 0) break;
    entries.push(...batch);
  }
  return entries;
}

async function traverseEntry(
  entry: FileSystemEntry,
  prefix = ''
): Promise<{ file: File; relativePath: string }[]> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) => {
      fileEntry.file(resolve, reject);
    });
    return [{ file, relativePath: prefix ? `${prefix}/${file.name}` : file.name }];
  }
  if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const nextPrefix = prefix ? `${prefix}/${dirEntry.name}` : dirEntry.name;
    const children = await readAllDirectoryEntries(dirEntry.createReader());
    const nested: { file: File; relativePath: string }[] = [];
    for (const child of children) {
      const items = await traverseEntry(child, nextPrefix);
      nested.push(...items);
    }
    return nested;
  }
  return [];
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [navSection, setNavSection] = useState<NavSection>('library');
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [reminders, setReminders] = useState<FolderReminder[]>([]);
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [tags, setTags] = useState<CustomTag[]>([]);
  const [settings, setSettings] = useState<LibrarySettings>({
    id: 'default',
    defaultSyncMode: 'local',
    autoUploadDrive: true,
    autoUploadDropbox: false,
  });

  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [libraryScope, setLibraryScope] = useState<LibraryScope>('all');
  const [selectedTagFilters, setSelectedTagFilters] = useState<string[]>([]);
  const [inlineQuery, setInlineQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [sortOrder, setSortOrder] = useState<SortOrder>('manual');
  const [fileTypeFilter, setFileTypeFilter] = useState<FileCategory | 'all'>('all');
  const [checkedFileIds, setCheckedFileIds] = useState<string[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameFileDraft, setRenameFileDraft] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');
  const [draggedFileId, setDraggedFileId] = useState<string | null>(null);
  const [draggedFolderId, setDraggedFolderId] = useState<string | null>(null);
  const [dropTargetFolderId, setDropTargetFolderId] = useState<string | null>(null);
  const [dropTargetFileId, setDropTargetFileId] = useState<string | null>(null);
  const [uploadTargetFolderId, setUploadTargetFolderId] = useState<string | null>(null);
  const [attachTargetFileId, setAttachTargetFileId] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [guideVisible, setGuideVisible] = useState<boolean>(() => {
    try {
      return localStorage.getItem('biblioarca_guide_hidden') !== '1';
    } catch {
      return true;
    }
  });

  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<FolderItem | null>(null);
  const [folderModalParentId, setFolderModalParentId] = useState<string | null>(null);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<FolderReminder | null>(null);
  const [newNoteModalOpen, setNewNoteModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [batchFolderModalOpen, setBatchFolderModalOpen] = useState(false);
  const [organizeModalOpen, setOrganizeModalOpen] = useState(false);
  const [organizePreselectedIds, setOrganizePreselectedIds] = useState<string[]>([]);
  const [bulkTagModalOpen, setBulkTagModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [userTheme, setUserTheme] = useState<UserThemePrefs>(() => loadUserTheme());
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem('nubeteca_collapsed_folders_v1');
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });
  const [duplicateQueue, setDuplicateQueue] = useState<{
    candidates: DuplicateCandidate[];
    index: number;
    targetFolderId: string;
  } | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirmar',
    onConfirm: () => {},
  });
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  // Storage Quotas
  const [browserQuota, setBrowserQuota] = useState<{ quota: number | null; usage: number | null }>({
    quota: null,
    usage: null,
  });
  const [driveQuota, setDriveQuota] = useState<DriveStorageQuota | null>(null);
  const [dropboxQuota, setDropboxQuota] = useState<DropboxStorageQuota | null>(null);

  // Google Drive Auth State
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleNeedsAuth, setGoogleNeedsAuth] = useState(true);
  const [isLoggingInGoogle, setIsLoggingInGoogle] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [loadingDriveFiles, setLoadingDriveFiles] = useState(false);

  // Dropbox Auth State
  const [dropboxStatus, setDropboxStatus] = useState<DropboxStatusResponse | null>(null);
  const [dropboxFiles, setDropboxFiles] = useState<DropboxEntry[]>([]);
  const [loadingDropboxFiles, setLoadingDropboxFiles] = useState(false);
  const [isSyncingBatch, setIsSyncingBatch] = useState(false);

  // Persistent Local Disk Vault
  const diskVaultSupported = useMemo(() => isFileSystemAccessSupported(), []);
  const [diskHandle, setDiskHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [diskPermissionState, setDiskPermissionState] = useState<PermissionState | 'none'>('none');
  const [diskLastSyncedAt, setDiskLastSyncedAt] = useState<string | null>(null);
  const [isSyncingDisk, setIsSyncingDisk] = useState(false);
  const skipNextDiskSyncRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const attachFileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string, tone: ToastBanner['tone'] = 'info') => {
    const id = makeId('toast');
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  // Load IndexedDB library on mount & auto-purge expired >30d trash
  useEffect(() => {
    loadFullLibrary()
      .then(async (data) => {
        const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
        const expiredFolderIds = new Set(
          data.folders
            .filter((f) => f.deletedAt && new Date(f.deletedAt).getTime() < cutoff)
            .map((f) => f.id)
        );
        const expiredFileIds = new Set(
          data.files
            .filter(
              (file) =>
                (file.deletedAt && new Date(file.deletedAt).getTime() < cutoff) ||
                (file.deletedWithFolderId && expiredFolderIds.has(file.deletedWithFolderId))
            )
            .map((file) => file.id)
        );

        for (const fid of expiredFolderIds) {
          await removeFolder(fid).catch(() => {});
        }
        for (const fileId of expiredFileIds) {
          await removeLibraryFile(fileId).catch(() => {});
        }

        const cleanFolders = data.folders.filter((f) => !expiredFolderIds.has(f.id));
        const cleanFiles = data.files.filter((f) => !expiredFileIds.has(f.id));

        skipNextDiskSyncRef.current = true;
        setFolders(cleanFolders);
        setReminders(data.reminders);
        setFiles(cleanFiles);
        setTags(data.tags);
        setSettings(data.settings);
        const firstActive = cleanFolders.find((f) => !f.deletedAt);
        if (firstActive) {
          setSelectedFolderId(firstActive.id);
        }

        const savedHandle = await getSavedDiskDirectoryHandle();
        const savedSyncTime = await getSavedLastDiskSync();
        if (savedSyncTime) setDiskLastSyncedAt(savedSyncTime);
        if (savedHandle) {
          const perm = await queryDiskPermission(savedHandle);
          setDiskHandle(savedHandle);
          setDiskPermissionState(perm);
        }
      })
      .catch((err) => {
        console.error('Error loading local library:', err);
        showToast('No se pudo cargar la biblioteca local.', 'error');
      })
      .finally(() => setLoading(false));
  }, [showToast]);

  // Auto-mirror library changes to linked local disk folder when permission is granted
  useEffect(() => {
    if (loading || !diskHandle || diskPermissionState !== 'granted') return;
    if (skipNextDiskSyncRef.current) {
      skipNextDiskSyncRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      setIsSyncingDisk(true);
      syncLibraryToDiskFolder(diskHandle, { folders, files, reminders, tags, settings })
        .then((syncedAt) => {
          setDiskLastSyncedAt(syncedAt);
        })
        .catch(() => {
          // Permission may have been revoked externally
          queryDiskPermission(diskHandle).then((perm) => setDiskPermissionState(perm));
        })
        .finally(() => setIsSyncingDisk(false));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [loading, diskHandle, diskPermissionState, folders, files, reminders, tags, settings]);

  // Estimate local browser storage capacity whenever files change
  useEffect(() => {
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          setBrowserQuota({
            quota: typeof est.quota === 'number' ? est.quota : null,
            usage: typeof est.usage === 'number' ? est.usage : null,
          });
        })
        .catch(() => {});
    }
  }, [files.length]);

  // Refresh Google Drive files & quota
  const refreshDriveFiles = useCallback(async () => {
    const token = getGoogleAccessToken();
    if (!token) {
      setGoogleNeedsAuth(true);
      setDriveQuota(null);
      return;
    }
    setLoadingDriveFiles(true);
    try {
      const [list, quota] = await Promise.all([
        listGoogleDriveFiles(token),
        fetchGoogleDriveQuota(token).catch(() => null),
      ]);
      setDriveFiles(list);
      if (quota) setDriveQuota(quota);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoadingDriveFiles(false);
    }
  }, [showToast]);

  // Initialize Google Firebase Auth listener
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setGoogleNeedsAuth(false);
        refreshDriveFiles();
      },
      (user) => {
        setGoogleUser(user);
        setGoogleNeedsAuth(true);
        setDriveQuota(null);
      }
    );
    return () => unsubscribe();
  }, [refreshDriveFiles]);

  // Refresh Dropbox status, quota & files
  const refreshDropboxFiles = useCallback(async () => {
    setLoadingDropboxFiles(true);
    try {
      const [entries, quota] = await Promise.all([
        listDropboxFiles('/BiblioArca').catch(() => listDropboxFiles('')),
        fetchDropboxSpaceUsage().catch(() => null),
      ]);
      setDropboxFiles(entries);
      if (quota) setDropboxQuota(quota);
    } catch {
      setDropboxFiles([]);
    } finally {
      setLoadingDropboxFiles(false);
    }
  }, []);

  const refreshDropboxStatus = useCallback(async () => {
    try {
      const status = await fetchDropboxStatus();
      setDropboxStatus(status);
      if (status.connected) {
        refreshDropboxFiles();
      } else {
        setDropboxFiles([]);
        setDropboxQuota(null);
      }
    } catch {
      setDropboxStatus(null);
    }
  }, [refreshDropboxFiles]);

  useEffect(() => {
    refreshDropboxStatus();
  }, [refreshDropboxStatus]);

  // Listen for Dropbox OAuth popup completion
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost') &&
        origin !== window.location.origin
      ) {
        return;
      }
      if (event.data?.type === 'DROPBOX_OAUTH_SUCCESS') {
        showToast('Cuenta de Dropbox conectada correctamente.', 'success');
        refreshDropboxStatus();
      } else if (event.data?.type === 'DROPBOX_OAUTH_ERROR') {
        showToast('No se pudo completar la conexión con Dropbox.', 'error');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [refreshDropboxStatus, showToast]);

  const handleGoogleLogin = async () => {
    setIsLoggingInGoogle(true);
    try {
      const res = await signInWithGoogleDrive();
      setGoogleUser(res.user);
      setGoogleNeedsAuth(false);
      showToast('Google Drive conectado. Ya puedes subir archivos automáticamente.', 'success');
      await refreshDriveFiles();
    } catch (err) {
      showToast((err as Error).message || 'No se pudo iniciar sesión con Google.', 'error');
    } finally {
      setIsLoggingInGoogle(false);
    }
  };

  const handleGoogleLogout = async () => {
    await signOutGoogleDrive();
    setGoogleUser(null);
    setGoogleNeedsAuth(true);
    setDriveFiles([]);
    showToast('Sesión de Google Drive desconectada.', 'info');
  };

  const handleConnectDropbox = async () => {
    try {
      await startDropboxOAuth();
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDisconnectDropbox = async () => {
    await disconnectDropbox();
    await refreshDropboxStatus();
    showToast('Sesión de Dropbox desconectada.', 'info');
  };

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

  // Upload a single LibraryFile to Google Drive or Dropbox
  const syncFileToProvider = useCallback(
    async (
      file: LibraryFile,
      provider: CloudProvider,
      targetFolder?: FolderItem
    ): Promise<LibraryFile> => {
      if (!file.blob) return file;
      const folder = targetFolder || folderMap.get(file.folderId);
      const nowIso = new Date().toISOString();

      if (provider === 'google-drive') {
        const token = getGoogleAccessToken();
        if (!token) {
          throw new Error('Inicia sesión en Google Drive para subir este archivo.');
        }

        const syncingFile: LibraryFile = {
          ...file,
          syncStatus: {
            ...file.syncStatus,
            googleDrive: { ...file.syncStatus.googleDrive, status: 'syncing' },
          },
        };
        setFiles((prev) => prev.map((f) => (f.id === file.id ? syncingFile : f)));

        try {
          const rootDriveId = await ensureDriveFolder(token, 'BiblioArca');
          let driveFolderId = folder?.driveFolderId;
          if (!driveFolderId && folder) {
            const chain: FolderItem[] = [];
            let cur: FolderItem | undefined = folder;
            while (cur) {
              chain.unshift(cur);
              cur = cur.parentId ? folderMap.get(cur.parentId) : undefined;
            }
            let parentDriveId = rootDriveId;
            for (const node of chain) {
              parentDriveId = node.driveFolderId || (await ensureDriveFolder(token, node.name, parentDriveId));
            }
            driveFolderId = parentDriveId;
            const updatedFolder: FolderItem = {
              ...folder,
              driveFolderId,
              updatedAt: nowIso,
            };
            await saveFolder(updatedFolder);
            setFolders((prev) => prev.map((fl) => (fl.id === folder.id ? updatedFolder : fl)));
          }

          const uploaded = await uploadFileToGoogleDrive(
            token,
            file.blob,
            file.name,
            file.mimeType,
            driveFolderId || rootDriveId
          );

          const doneFile: LibraryFile = {
            ...file,
            storageLocation: 'synced',
            updatedAt: nowIso,
            syncStatus: {
              ...file.syncStatus,
              googleDrive: {
                status: 'synced',
                remoteId: uploaded.id,
                webViewLink: uploaded.webViewLink,
                syncedAt: nowIso,
              },
            },
          };
          await saveLibraryFile(doneFile);
          setFiles((prev) => prev.map((f) => (f.id === file.id ? doneFile : f)));
          refreshDriveFiles();
          return doneFile;
        } catch (err) {
          const errFile: LibraryFile = {
            ...file,
            syncStatus: {
              ...file.syncStatus,
              googleDrive: {
                status: 'error',
                error: (err as Error).message,
              },
            },
          };
          await saveLibraryFile(errFile);
          setFiles((prev) => prev.map((f) => (f.id === file.id ? errFile : f)));
          throw err;
        }
      } else {
        if (!dropboxStatus?.connected) {
          throw new Error('Conecta Dropbox en la pestaña Nube para subir este archivo.');
        }

        const syncingFile: LibraryFile = {
          ...file,
          syncStatus: {
            ...file.syncStatus,
            dropbox: { ...file.syncStatus.dropbox, status: 'syncing' },
          },
        };
        setFiles((prev) => prev.map((f) => (f.id === file.id ? syncingFile : f)));

        try {
          const folderChain = folder ? getFolderPathChain(folder.id, folderMap) : [];
          const folderPath =
            folderChain.length > 0
              ? folderChain.map((node) => node.name.replace(/[\\/]/g, '-')).join('/')
              : 'General';
          const dropboxPath = `/BiblioArca/${folderPath}/${file.name}`;
          const uploaded = await uploadFileToDropbox(file.blob, dropboxPath);

          const doneFile: LibraryFile = {
            ...file,
            storageLocation: 'synced',
            updatedAt: nowIso,
            syncStatus: {
              ...file.syncStatus,
              dropbox: {
                status: 'synced',
                remoteId: uploaded.id,
                remotePath: uploaded.path_lower,
                syncedAt: nowIso,
              },
            },
          };
          await saveLibraryFile(doneFile);
          setFiles((prev) => prev.map((f) => (f.id === file.id ? doneFile : f)));
          refreshDropboxFiles();
          return doneFile;
        } catch (err) {
          const errFile: LibraryFile = {
            ...file,
            syncStatus: {
              ...file.syncStatus,
              dropbox: {
                status: 'error',
                error: (err as Error).message,
              },
            },
          };
          await saveLibraryFile(errFile);
          setFiles((prev) => prev.map((f) => (f.id === file.id ? errFile : f)));
          throw err;
        }
      }
    },
    [dropboxStatus?.connected, folderMap, refreshDriveFiles, refreshDropboxFiles]
  );

  // Auto-sync helper when files are added to a folder configured as 'auto-cloud'
  const autoSyncIfEnabled = useCallback(
    async (newFile: LibraryFile, folder: FolderItem) => {
      if (folder.syncMode !== 'auto-cloud') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      let current = newFile;
      const targets =
        folder.cloudTargets.length > 0 ? folder.cloudTargets : (['google-drive'] as CloudProvider[]);

      for (const target of targets) {
        if (target === 'google-drive' && getGoogleAccessToken()) {
          try {
            current = await syncFileToProvider(current, 'google-drive', folder);
          } catch (err) {
            showToast(`No se pudo auto-subir ${current.name} a Drive: ${(err as Error).message}`, 'error');
          }
        }
        if (target === 'dropbox' && dropboxStatus?.connected) {
          try {
            current = await syncFileToProvider(current, 'dropbox', folder);
          } catch (err) {
            showToast(
              `No se pudo auto-subir ${current.name} a Dropbox: ${(err as Error).message}`,
              'error'
            );
          }
        }
      }
    },
    [dropboxStatus?.connected, showToast, syncFileToProvider]
  );

  // Handle uploading files into active folder with SHA-256 duplicate & version check
  const handleAddLocalFiles = async (fileList: FileList | File[], explicitFolderId?: string) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    let targetFolder =
      (explicitFolderId ? folderMap.get(explicitFolderId) : undefined) ||
      (selectedFolderId ? folderMap.get(selectedFolderId) : undefined) ||
      activeFolders[0];

    if (!targetFolder || targetFolder.deletedAt) {
      const nowIso = new Date().toISOString();
      targetFolder = {
        id: makeId('fld'),
        name: 'Archivos Generales',
        parentId: null,
        purposeNote: 'Carpeta general creada automáticamente al subir archivos.',
        syncMode: settings.defaultSyncMode,
        cloudTargets: settings.defaultSyncMode === 'auto-cloud' ? ['google-drive'] : [],
        tags: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveFolder(targetFolder);
      setFolders((prev) => [...prev, targetFolder!]);
      setSelectedFolderId(targetFolder.id);
    }

    const existingInFolder = files.filter(
      (f) => f.folderId === targetFolder!.id && !f.parentFileId && !f.deletedAt
    );
    const addedFiles: LibraryFile[] = [];
    const duplicates: DuplicateCandidate[] = [];
    const existingCount = existingInFolder.length;

    for (let i = 0; i < incoming.length; i += 1) {
      const rawFile = incoming[i];
      const contentHash = await computeBlobSha256(rawFile);

      const sameNameMatch = existingInFolder.find(
        (f) => f.name.toLowerCase() === rawFile.name.toLowerCase()
      );
      const sameHashMatch =
        !sameNameMatch && contentHash
          ? existingInFolder.find((f) => f.contentHash === contentHash)
          : undefined;

      const matched = sameNameMatch || sameHashMatch;
      if (matched) {
        duplicates.push({
          incomingFile: rawFile,
          existingFile: matched,
          matchReason: sameNameMatch ? 'same-name' : 'same-hash',
        });
        continue;
      }

      const nowIso = new Date().toISOString();
      const textPreview = await extractTextPreview(rawFile, rawFile.type, rawFile.name);
      const item: LibraryFile = {
        id: makeId('file'),
        folderId: targetFolder.id,
        name: rawFile.name,
        mimeType: rawFile.type || 'application/octet-stream',
        size: rawFile.size,
        blob: rawFile,
        textPreview,
        contentHash,
        tags: [...targetFolder.tags],
        notes: '',
        storageLocation: 'local',
        syncStatus: {},
        sortOrder: existingCount + addedFiles.length,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveLibraryFile(item);
      existingInFolder.push(item);
      addedFiles.push(item);
    }

    if (addedFiles.length > 0) {
      setFiles((prev) => [...addedFiles, ...prev]);
      const isOnlineNow = typeof navigator === 'undefined' || navigator.onLine;
      const autoCount =
        targetFolder.syncMode === 'auto-cloud' &&
        ((targetFolder.cloudTargets.includes('google-drive') && Boolean(getGoogleAccessToken())) ||
          (targetFolder.cloudTargets.includes('dropbox') && Boolean(dropboxStatus?.connected)));

      showToast(
        autoCount
          ? isOnlineNow
            ? `${addedFiles.length} archivo(s) guardados en local y subiendo automáticamente a la nube.`
            : `${addedFiles.length} archivo(s) guardados en modo local sin internet. Se subirán al volver la conexión.`
          : `${addedFiles.length} archivo(s) guardados en la biblioteca local.`,
        'success'
      );

      for (const fileItem of addedFiles) {
        await autoSyncIfEnabled(fileItem, targetFolder);
      }
    }

    if (duplicates.length > 0) {
      setDuplicateQueue({
        candidates: duplicates,
        index: 0,
        targetFolderId: targetFolder.id,
      });
    }
  };

  const applySingleDuplicateResolution = async (
    candidate: DuplicateCandidate,
    action: DuplicateResolutionAction,
    targetFolderId: string
  ) => {
    if (action === 'skip') return;
    const nowIso = new Date().toISOString();
    const rawFile = candidate.incomingFile;
    const textPreview = await extractTextPreview(rawFile, rawFile.type, rawFile.name);
    const contentHash = await computeBlobSha256(rawFile);
    const targetFolder = folderMap.get(targetFolderId);

    if (action === 'replace-version') {
      const existing = candidate.existingFile;
      const previousSnapshot: FileVersion = {
        id: makeId('ver'),
        fileName: existing.name,
        mimeType: existing.mimeType,
        size: existing.size,
        blob: existing.blob,
        textPreview: existing.textPreview,
        contentHash: existing.contentHash,
        savedAt: existing.updatedAt,
      };
      const updatedFile: LibraryFile = {
        ...existing,
        name: rawFile.name,
        mimeType: rawFile.type || existing.mimeType || 'application/octet-stream',
        size: rawFile.size,
        blob: rawFile,
        textPreview,
        contentHash,
        versions: [previousSnapshot, ...(existing.versions || [])].slice(0, 15),
        updatedAt: nowIso,
      };
      await saveLibraryFile(updatedFile);
      setFiles((prev) => prev.map((f) => (f.id === updatedFile.id ? updatedFile : f)));
      if (targetFolder) {
        await autoSyncIfEnabled(updatedFile, targetFolder);
      }
      return;
    }

    // keep-both
    const existingNamesLower = new Set(
      files
        .filter((f) => f.folderId === targetFolderId && !f.deletedAt)
        .map((f) => f.name.toLowerCase())
    );
    const uniqueName = makeUniqueFileName(rawFile.name, existingNamesLower);
    const newItem: LibraryFile = {
      id: makeId('file'),
      folderId: targetFolderId,
      name: uniqueName,
      mimeType: rawFile.type || 'application/octet-stream',
      size: rawFile.size,
      blob: rawFile,
      textPreview,
      contentHash,
      tags: targetFolder ? [...targetFolder.tags] : [],
      notes: '',
      storageLocation: 'local',
      syncStatus: {},
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await saveLibraryFile(newItem);
    setFiles((prev) => [newItem, ...prev]);
    if (targetFolder) {
      await autoSyncIfEnabled(newItem, targetFolder);
    }
  };

  const handleResolveDuplicateQueue = async (
    action: DuplicateResolutionAction,
    applyToAll: boolean
  ) => {
    if (!duplicateQueue) return;
    const { candidates, index, targetFolderId } = duplicateQueue;

    if (applyToAll) {
      for (let i = index; i < candidates.length; i += 1) {
        await applySingleDuplicateResolution(candidates[i], action, targetFolderId);
      }
      setDuplicateQueue(null);
      showToast('Resolución aplicada a todos los duplicados pendientes.', 'success');
      return;
    }

    await applySingleDuplicateResolution(candidates[index], action, targetFolderId);
    const nextIdx = index + 1;
    if (nextIdx >= candidates.length) {
      setDuplicateQueue(null);
      showToast('Carga completada.', 'success');
    } else {
      setDuplicateQueue({ candidates, index: nextIdx, targetFolderId });
    }
  };

  const handleRestoreFileVersion = async (file: LibraryFile, version: FileVersion) => {
    const nowIso = new Date().toISOString();
    const currentSnapshot: FileVersion = {
      id: makeId('ver'),
      fileName: file.name,
      mimeType: file.mimeType,
      size: file.size,
      blob: file.blob,
      textPreview: file.textPreview,
      contentHash: file.contentHash,
      savedAt: file.updatedAt,
    };
    const remainingVersions = (file.versions || []).filter((v) => v.id !== version.id);
    const restored: LibraryFile = {
      ...file,
      name: version.fileName,
      mimeType: version.mimeType,
      size: version.size,
      blob: version.blob,
      textPreview: version.textPreview,
      contentHash: version.contentHash,
      versions: [currentSnapshot, ...remainingVersions].slice(0, 15),
      updatedAt: nowIso,
    };
    await saveLibraryFile(restored);
    setFiles((prev) => prev.map((f) => (f.id === restored.id ? restored : f)));
    showToast(`Versión "${version.fileName}" restaurada como actual.`, 'success');
  };

  // Preserve full subfolder hierarchy when importing or dropping folders
  const importEntriesWithSubfolders = async (
    entries: { file: File; relativePath: string }[],
    baseParentId: string | null
  ) => {
    if (entries.length === 0) return;

    const nowIso = new Date().toISOString();
    const workingFolders = [...folders];
    const newlyCreatedFolders: FolderItem[] = [];
    const pathToFolder = new Map<string, FolderItem>();

    const getOrCreateFolder = async (
      name: string,
      parentId: string | null,
      keyPath: string
    ): Promise<FolderItem> => {
      const cached = pathToFolder.get(keyPath);
      if (cached) return cached;

      const existing = workingFolders.find(
        (f) => f.parentId === parentId && f.name.toLowerCase() === name.toLowerCase()
      );
      if (existing) {
        pathToFolder.set(keyPath, existing);
        return existing;
      }

      const siblingCount = workingFolders.filter((f) => f.parentId === parentId).length;
      const created: FolderItem = {
        id: makeId('fld'),
        name,
        parentId,
        purposeNote: `Carpeta importada desde almacenamiento local el ${formatExactDateTime(nowIso)}.`,
        syncMode: settings.defaultSyncMode,
        cloudTargets: settings.defaultSyncMode === 'auto-cloud' ? ['google-drive'] : [],
        tags: [],
        sortOrder: siblingCount,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveFolder(created);
      workingFolders.push(created);
      newlyCreatedFolders.push(created);
      pathToFolder.set(keyPath, created);
      return created;
    };

    let firstRootFolder: FolderItem | null = null;
    const addedFiles: LibraryFile[] = [];

    for (const entry of entries) {
      const segments = entry.relativePath.split('/').filter(Boolean);
      const dirSegments = segments.length > 1 ? segments.slice(0, -1) : ['Carpeta importada'];

      let currentParentId = baseParentId;
      let builtPath = '';
      let targetFolder: FolderItem | null = null;

      for (const seg of dirSegments) {
        builtPath = builtPath ? `${builtPath}/${seg}` : seg;
        targetFolder = await getOrCreateFolder(seg, currentParentId, builtPath);
        if (!firstRootFolder) firstRootFolder = targetFolder;
        currentParentId = targetFolder.id;
      }

      if (!targetFolder) continue;

      const rawFile = entry.file;
      const textPreview = await extractTextPreview(rawFile, rawFile.type, rawFile.name);
      const fileItem: LibraryFile = {
        id: makeId('file'),
        folderId: targetFolder.id,
        name: rawFile.name,
        mimeType: rawFile.type || 'application/octet-stream',
        size: rawFile.size,
        blob: rawFile,
        textPreview,
        tags: [...targetFolder.tags],
        notes: '',
        storageLocation: 'local',
        syncStatus: {},
        sortOrder: addedFiles.length,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveLibraryFile(fileItem);
      addedFiles.push(fileItem);
    }

    if (newlyCreatedFolders.length > 0) {
      setFolders((prev) => [...prev, ...newlyCreatedFolders]);
    }
    if (addedFiles.length > 0) {
      setFiles((prev) => [...addedFiles, ...prev]);
    }
    if (firstRootFolder) {
      setSelectedFolderId(firstRootFolder.id);
      setNavSection('library');
    }

    showToast(
      `Se importaron ${addedFiles.length} archivo(s) en ${Math.max(1, newlyCreatedFolders.length)} carpeta(s).`,
      'success'
    );

    for (const fileItem of addedFiles) {
      const folder = workingFolders.find((f) => f.id === fileItem.folderId);
      if (folder) {
        await autoSyncIfEnabled(fileItem, folder);
      }
    }
  };

  // Handle attaching files directly inside an existing note or file
  const handleAttachFilesToFile = async (
    targetFile: LibraryFile,
    incomingList: FileList | File[]
  ) => {
    const incoming = Array.from(incomingList);
    if (incoming.length === 0) return;

    const targetFolder = folderMap.get(targetFile.folderId);
    const addedAttachments: LibraryFile[] = [];
    const existingCount = files.filter((f) => f.parentFileId === targetFile.id).length;

    for (let i = 0; i < incoming.length; i += 1) {
      const rawFile = incoming[i];
      const nowIso = new Date().toISOString();
      const textPreview = await extractTextPreview(rawFile, rawFile.type, rawFile.name);
      const attachment: LibraryFile = {
        id: makeId('file'),
        folderId: targetFile.folderId,
        parentFileId: targetFile.id,
        name: rawFile.name,
        mimeType: rawFile.type || 'application/octet-stream',
        size: rawFile.size,
        blob: rawFile,
        textPreview,
        tags: [...targetFile.tags],
        notes: `Adjunto dentro de "${targetFile.name}".`,
        storageLocation: 'local',
        syncStatus: {},
        sortOrder: existingCount + i,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveLibraryFile(attachment);
      addedAttachments.push(attachment);
    }

    setFiles((prev) => [...addedAttachments, ...prev]);
    setSelectedFileId(targetFile.id);
    showToast(
      `Se adjuntaron ${addedAttachments.length} archivo(s) dentro de "${targetFile.name}".`,
      'success'
    );

    if (targetFolder) {
      for (const att of addedAttachments) {
        await autoSyncIfEnabled(att, targetFolder);
      }
    }
  };

  // Handle importing a full local folder from computer (webkitdirectory)
  const handleImportLocalFolder = async (
    fileList: FileList,
    explicitParentFolderId?: string | null
  ) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const entries = incoming.map((file) => {
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      return {
        file,
        relativePath: rel && rel.includes('/') ? rel : `Carpeta importada/${file.name}`,
      };
    });
    await importEntriesWithSubfolders(
      entries,
      explicitParentFolderId !== undefined ? explicitParentFolderId : selectedFolderId
    );
  };

  const handleSaveFolder = async (data: {
    id?: string;
    name: string;
    parentId: string | null;
    purposeNote: string;
    syncMode: SyncMode;
    cloudTargets: CloudProvider[];
    tags: string[];
    isPinned?: boolean;
    initialReminder?: {
      title: string;
      note: string;
      dueAt: string;
    };
  }) => {
    const nowIso = new Date().toISOString();
    const existing = data.id ? folderMap.get(data.id) : undefined;
    let safeParentId = data.parentId;
    if (existing && safeParentId) {
      const descendants = getDescendantFolderIds(existing.id, folders);
      if (safeParentId === existing.id || descendants.has(safeParentId)) {
        safeParentId = existing.parentId;
      }
    }
    const folder: FolderItem = {
      id: data.id || makeId('fld'),
      name: data.name,
      parentId: safeParentId,
      purposeNote: data.purposeNote,
      syncMode: data.syncMode,
      cloudTargets: data.cloudTargets,
      driveFolderId: existing?.driveFolderId,
      dropboxPath: existing?.dropboxPath,
      tags: data.tags,
      sortOrder: existing?.sortOrder,
      isPinned: data.isPinned ?? existing?.isPinned,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    await saveFolder(folder);
    setFolders((prev) =>
      existing ? prev.map((f) => (f.id === folder.id ? folder : f)) : [...prev, folder]
    );
    setSelectedFolderId(folder.id);

    if (data.initialReminder) {
      const rem: FolderReminder = {
        id: makeId('rem'),
        folderId: folder.id,
        title: data.initialReminder.title,
        note: data.initialReminder.note,
        dueAt: data.initialReminder.dueAt,
        createdAt: nowIso,
        completed: false,
      };
      await saveReminder(rem);
      setReminders((prev) => [rem, ...prev]);
    }
    showToast(existing ? 'Carpeta actualizada.' : 'Carpeta creada en biblioteca.', 'success');
  };

  const handleTogglePinFolder = async (folder: FolderItem) => {
    const updated: FolderItem = {
      ...folder,
      isPinned: !folder.isPinned,
      updatedAt: new Date().toISOString(),
    };
    await saveFolder(updated);
    setFolders((prev) => prev.map((f) => (f.id === folder.id ? updated : f)));
    showToast(
      updated.isPinned
        ? `Carpeta "${folder.name}" fijada en Favoritas.`
        : `Carpeta "${folder.name}" quitada de Favoritas.`,
      'info'
    );
  };

  const handleCreateFromTemplate = async (data: {
    rootName: string;
    parentId: string | null;
    purposeNote: string;
    syncMode: SyncMode;
    cloudTargets: CloudProvider[];
    subfolders: string[];
  }) => {
    const nowIso = new Date().toISOString();
    const rootFolder: FolderItem = {
      id: makeId('fld'),
      name: data.rootName,
      parentId: data.parentId,
      purposeNote: data.purposeNote,
      syncMode: data.syncMode,
      cloudTargets: data.cloudTargets,
      tags: [],
      sortOrder: folders.filter((f) => f.parentId === data.parentId && !f.deletedAt).length,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await saveFolder(rootFolder);

    const createdChildren: FolderItem[] = [];
    for (let i = 0; i < data.subfolders.length; i += 1) {
      const sub: FolderItem = {
        id: makeId('fld'),
        name: data.subfolders[i],
        parentId: rootFolder.id,
        purposeNote: '',
        syncMode: data.syncMode,
        cloudTargets: data.cloudTargets,
        tags: [],
        sortOrder: i,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveFolder(sub);
      createdChildren.push(sub);
    }

    setFolders((prev) => [...prev, rootFolder, ...createdChildren]);
    setSelectedFolderId(rootFolder.id);
    setNavSection('library');
    setLibraryScope('all');
    showToast(
      `Plantilla creada: "${rootFolder.name}" con ${createdChildren.length} subcarpetas.`,
      'success'
    );
  };

  const handleExportBackupZip = async () => {
    const blob = await exportLibraryToZip({ folders, files, reminders, tags, settings });
    const dateStamp = new Date().toISOString().slice(0, 10);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Nubeteca-respaldo-${dateStamp}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('Respaldo portátil .zip descargado correctamente.', 'success');
  };

  const handleImportBackupZip = async (zipFile: File) => {
    try {
      const imported = await importLibraryFromZip(zipFile);
      const existingFolderIds = new Set(folders.map((f) => f.id));
      const existingFileIds = new Set(files.map((f) => f.id));
      const existingTagIds = new Set(tags.map((t) => t.id));
      const existingRemIds = new Set(reminders.map((r) => r.id));

      const folderIdMap = new Map<string, string>();
      for (const f of imported.folders) {
        folderIdMap.set(f.id, existingFolderIds.has(f.id) ? makeId('fld') : f.id);
      }

      const tagIdMap = new Map<string, string>();
      const newTags: CustomTag[] = [];
      for (const t of imported.tags) {
        const sameName = tags.find((ex) => ex.name.toLowerCase() === t.name.toLowerCase());
        if (sameName) {
          tagIdMap.set(t.id, sameName.id);
        } else {
          const nextId = existingTagIds.has(t.id) ? makeId('tag') : t.id;
          tagIdMap.set(t.id, nextId);
          const cloned: CustomTag = { ...t, id: nextId };
          await saveTag(cloned);
          newTags.push(cloned);
        }
      }

      const newFolders: FolderItem[] = [];
      for (const f of imported.folders) {
        const mapped: FolderItem = {
          ...f,
          id: folderIdMap.get(f.id) || f.id,
          parentId: f.parentId ? folderIdMap.get(f.parentId) || null : null,
          tags: f.tags.map((tid) => tagIdMap.get(tid) || tid),
        };
        await saveFolder(mapped);
        newFolders.push(mapped);
      }

      const fileIdMap = new Map<string, string>();
      for (const file of imported.files) {
        fileIdMap.set(file.id, existingFileIds.has(file.id) ? makeId('file') : file.id);
      }

      const newFiles: LibraryFile[] = [];
      for (const file of imported.files) {
        const mapped: LibraryFile = {
          ...file,
          id: fileIdMap.get(file.id) || file.id,
          folderId: folderIdMap.get(file.folderId) || newFolders[0]?.id || folders[0]?.id || file.folderId,
          parentFileId: file.parentFileId ? fileIdMap.get(file.parentFileId) || null : null,
          tags: file.tags.map((tid) => tagIdMap.get(tid) || tid),
        };
        await saveLibraryFile(mapped);
        newFiles.push(mapped);
      }

      const newReminders: FolderReminder[] = [];
      for (const rem of imported.reminders) {
        const mapped: FolderReminder = {
          ...rem,
          id: existingRemIds.has(rem.id) ? makeId('rem') : rem.id,
          folderId: folderIdMap.get(rem.folderId) || rem.folderId,
        };
        await saveReminder(mapped);
        newReminders.push(mapped);
      }

      if (newTags.length > 0) setTags((prev) => [...prev, ...newTags]);
      if (newFolders.length > 0) setFolders((prev) => [...prev, ...newFolders]);
      if (newFiles.length > 0) setFiles((prev) => [...newFiles, ...prev]);
      if (newReminders.length > 0) setReminders((prev) => [...newReminders, ...prev]);

      showToast(
        `Respaldo importado: ${newFolders.length} carpeta(s) y ${newFiles.length} archivo(s) restaurados.`,
        'success'
      );
    } catch (err) {
      showToast((err as Error).message || 'No se pudo leer el archivo .zip.', 'error');
    }
  };

  const applyRestoredDiskData = async (
    imported: DiskVaultData,
    mode: 'replace' | 'merge'
  ) => {
    if (mode === 'replace') {
      for (const f of folders) await removeFolder(f.id);
      for (const file of files) await removeLibraryFile(file.id);
      for (const rem of reminders) await removeReminder(rem.id);
      for (const t of tags) await removeTag(t.id);

      for (const t of imported.tags) await saveTag(t);
      for (const f of imported.folders) await saveFolder(f);
      for (const file of imported.files) await saveLibraryFile(file);
      for (const rem of imported.reminders) await saveReminder(rem);

      skipNextDiskSyncRef.current = true;
      setTags(imported.tags);
      setFolders(imported.folders);
      setFiles(imported.files);
      setReminders(imported.reminders);
      const first = imported.folders.find((f) => !f.deletedAt);
      setSelectedFolderId(first ? first.id : null);
      showToast(
        `Biblioteca restaurada desde carpeta local: ${imported.folders.length} carpeta(s) y ${imported.files.length} archivo(s).`,
        'success'
      );
      return;
    }

    const existingFolderIds = new Set(folders.map((f) => f.id));
    const existingFileIds = new Set(files.map((f) => f.id));
    const existingTagIds = new Set(tags.map((t) => t.id));
    const existingRemIds = new Set(reminders.map((r) => r.id));

    const folderIdMap = new Map<string, string>();
    for (const f of imported.folders) {
      folderIdMap.set(f.id, existingFolderIds.has(f.id) ? makeId('fld') : f.id);
    }

    const tagIdMap = new Map<string, string>();
    const newTags: CustomTag[] = [];
    for (const t of imported.tags) {
      const sameName = tags.find((ex) => ex.name.toLowerCase() === t.name.toLowerCase());
      if (sameName) {
        tagIdMap.set(t.id, sameName.id);
      } else {
        const nextId = existingTagIds.has(t.id) ? makeId('tag') : t.id;
        tagIdMap.set(t.id, nextId);
        const cloned: CustomTag = { ...t, id: nextId };
        await saveTag(cloned);
        newTags.push(cloned);
      }
    }

    const newFolders: FolderItem[] = [];
    for (const f of imported.folders) {
      const mapped: FolderItem = {
        ...f,
        id: folderIdMap.get(f.id) || f.id,
        parentId: f.parentId ? folderIdMap.get(f.parentId) || null : null,
        tags: f.tags.map((tid) => tagIdMap.get(tid) || tid),
      };
      await saveFolder(mapped);
      newFolders.push(mapped);
    }

    const fileIdMap = new Map<string, string>();
    for (const file of imported.files) {
      fileIdMap.set(file.id, existingFileIds.has(file.id) ? makeId('file') : file.id);
    }

    const newFiles: LibraryFile[] = [];
    for (const file of imported.files) {
      const mapped: LibraryFile = {
        ...file,
        id: fileIdMap.get(file.id) || file.id,
        folderId: folderIdMap.get(file.folderId) || newFolders[0]?.id || folders[0]?.id || file.folderId,
        parentFileId: file.parentFileId ? fileIdMap.get(file.parentFileId) || null : null,
        tags: file.tags.map((tid) => tagIdMap.get(tid) || tid),
      };
      await saveLibraryFile(mapped);
      newFiles.push(mapped);
    }

    const newReminders: FolderReminder[] = [];
    for (const rem of imported.reminders) {
      const mapped: FolderReminder = {
        ...rem,
        id: existingRemIds.has(rem.id) ? makeId('rem') : rem.id,
        folderId: folderIdMap.get(rem.folderId) || rem.folderId,
      };
      await saveReminder(mapped);
      newReminders.push(mapped);
    }

    if (newTags.length > 0) setTags((prev) => [...prev, ...newTags]);
    if (newFolders.length > 0) setFolders((prev) => [...prev, ...newFolders]);
    if (newFiles.length > 0) setFiles((prev) => [...newFiles, ...prev]);
    if (newReminders.length > 0) setReminders((prev) => [...newReminders, ...prev]);

    showToast(
      `Carpeta conectada: ${newFolders.length} carpeta(s) y ${newFiles.length} archivo(s) importados.`,
      'success'
    );
  };

  const isOnlyDefaultSeedLibrary = () => {
    const seedFolderIds = new Set(['fld-fiscal', 'fld-salud', 'fld-vivienda', 'fld-recuerdos']);
    const seedFileIds = new Set(['file-1', 'file-2', 'file-3', 'file-4', 'file-5', 'file-6']);
    return (
      folders.every((f) => seedFolderIds.has(f.id)) &&
      files.every((f) => seedFileIds.has(f.id))
    );
  };

  const handleConnectDiskFolder = async () => {
    try {
      const handle = await pickDiskDirectory();
      await saveDiskDirectoryHandle(handle);
      setDiskHandle(handle);
      setDiskPermissionState('granted');

      const existingOnDisk = await readLibraryFromDiskHandle(handle);
      const hasDiskData =
        existingOnDisk.hadManifest ||
        existingOnDisk.folders.length > 0 ||
        existingOnDisk.files.length > 0;

      if (hasDiskData) {
        if (isOnlyDefaultSeedLibrary() && existingOnDisk.hadManifest) {
          await applyRestoredDiskData(existingOnDisk, 'replace');
        } else {
          setConfirmDialog({
            open: true,
            title: `La carpeta "${handle.name}" ya contiene archivos`,
            description: `Se encontraron ${existingOnDisk.folders.length} carpeta(s) y ${existingOnDisk.files.length} archivo(s) en disco. ¿Deseas reemplazar la vista actual con esa carpeta o combinarlos sin borrar lo que tienes ahora?`,
            confirmLabel: 'Combinar con lo actual',
            destructive: false,
            onConfirm: async () => {
              setConfirmBusy(true);
              try {
                await applyRestoredDiskData(existingOnDisk, 'merge');
                setConfirmDialog((prev) => ({ ...prev, open: false }));
              } finally {
                setConfirmBusy(false);
              }
            },
          });
        }
      } else {
        setIsSyncingDisk(true);
        try {
          const syncedAt = await syncLibraryToDiskFolder(handle, {
            folders,
            files,
            reminders,
            tags,
            settings,
          });
          setDiskLastSyncedAt(syncedAt);
          showToast(
            `Carpeta local "${handle.name}" vinculada. Tus cambios se guardarán ahí automáticamente.`,
            'success'
          );
        } finally {
          setIsSyncingDisk(false);
        }
      }
    } catch (err) {
      const e = err as Error;
      if (e.name === 'AbortError') return;
      if (e.name === 'SecurityError') {
        showToast(
          'La vista previa integrada bloquea elegir carpeta directa; abre la app en pestaña aparte o usa "Restaurar desde carpeta" / ".zip".',
          'info'
        );
        return;
      }
      showToast(e.message || 'No se pudo vincular la carpeta local.', 'error');
    }
  };

  const handleReconnectDiskPermission = async () => {
    if (!diskHandle) return;
    const perm = await requestDiskPermission(diskHandle);
    setDiskPermissionState(perm);
    if (perm === 'granted') {
      setIsSyncingDisk(true);
      try {
        const syncedAt = await syncLibraryToDiskFolder(diskHandle, {
          folders,
          files,
          reminders,
          tags,
          settings,
        });
        setDiskLastSyncedAt(syncedAt);
        showToast(`Carpeta "${diskHandle.name}" reconectada correctamente.`, 'success');
      } finally {
        setIsSyncingDisk(false);
      }
    } else {
      showToast('No se concedió permiso para acceder a la carpeta local.', 'error');
    }
  };

  const handleSyncDiskNow = async () => {
    if (!diskHandle) return;
    setIsSyncingDisk(true);
    try {
      const syncedAt = await syncLibraryToDiskFolder(diskHandle, {
        folders,
        files,
        reminders,
        tags,
        settings,
      });
      setDiskLastSyncedAt(syncedAt);
      showToast(`Biblioteca guardada en "${diskHandle.name}".`, 'success');
    } catch (err) {
      showToast((err as Error).message || 'Error al guardar en la carpeta local.', 'error');
    } finally {
      setIsSyncingDisk(false);
    }
  };

  const handleDisconnectDiskFolder = async () => {
    await clearSavedDiskDirectoryHandle();
    setDiskHandle(null);
    setDiskPermissionState('none');
    setDiskLastSyncedAt(null);
    showToast('Carpeta local desvinculada (los archivos en tu disco permanecen intactos).', 'info');
  };

  const handleRestoreFromLocalDirectoryFiles = async (fileList: FileList) => {
    try {
      const data = await readLibraryFromWebkitFileList(fileList);
      if (data.folders.length === 0 && data.files.length === 0) {
        showToast('La carpeta seleccionada no contiene archivos compatibles.', 'info');
        return;
      }
      await applyRestoredDiskData(
        data,
        isOnlyDefaultSeedLibrary() && data.hadManifest ? 'replace' : 'merge'
      );
    } catch (err) {
      showToast((err as Error).message || 'No se pudo leer la carpeta seleccionada.', 'error');
    }
  };

  const handleCreateBatchFolders = async (data: {
    parentId: string | null;
    names: string[];
    syncMode: SyncMode;
    cloudTargets: CloudProvider[];
  }) => {
    const nowIso = new Date().toISOString();
    const existingCount = activeFolders.filter((f) => f.parentId === data.parentId).length;
    const created: FolderItem[] = [];
    for (let i = 0; i < data.names.length; i += 1) {
      const folder: FolderItem = {
        id: makeId('fld'),
        name: data.names[i],
        parentId: data.parentId,
        purposeNote: '',
        syncMode: data.syncMode,
        cloudTargets: data.cloudTargets,
        tags: [],
        sortOrder: existingCount + i,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveFolder(folder);
      created.push(folder);
    }
    setFolders((prev) => [...prev, ...created]);
    if (data.parentId) {
      setCollapsedFolderIds((prev) => {
        if (!prev.has(data.parentId!)) return prev;
        const next = new Set(prev);
        next.delete(data.parentId!);
        return next;
      });
    }
    showToast(`Se crearon ${created.length} carpeta(s) nuevas.`, 'success');
  };

  const handleOrganizeFilesIntoFolders = async (data: {
    fileIds: string[];
    stripExtension: boolean;
    reuseExisting: boolean;
  }) => {
    const selectedSet = new Set(data.fileIds);
    const targetFiles = activeFiles.filter((f) => selectedSet.has(f.id) && !f.parentFileId);
    if (targetFiles.length === 0) return;

    const nowIso = new Date().toISOString();
    const workingFolders = [...folders];
    const newlyCreatedFolders: FolderItem[] = [];
    const fileToNewFolderId = new Map<string, string>();

    const deriveFolderName = (fileName: string) => {
      if (!data.stripExtension) return fileName.trim() || 'Archivo';
      const dot = fileName.lastIndexOf('.');
      return dot > 0 ? fileName.slice(0, dot).trim() || fileName : fileName;
    };

    for (const file of targetFiles) {
      const parentFolder = workingFolders.find((f) => f.id === file.folderId);
      const baseName = deriveFolderName(file.name);
      const siblings = workingFolders.filter(
        (f) => f.parentId === file.folderId && !f.deletedAt
      );

      let sub = data.reuseExisting
        ? siblings.find((s) => s.name.toLowerCase() === baseName.toLowerCase())
        : undefined;

      if (!sub) {
        const siblingNamesLower = new Set(siblings.map((s) => s.name.toLowerCase()));
        let uniqueName = baseName;
        let suffix = 2;
        while (siblingNamesLower.has(uniqueName.toLowerCase())) {
          uniqueName = `${baseName} (${suffix})`;
          suffix += 1;
        }
        sub = {
          id: makeId('fld'),
          name: uniqueName,
          parentId: file.folderId,
          purposeNote: `Subcarpeta creada automáticamente para "${file.name}".`,
          syncMode: parentFolder?.syncMode || settings.defaultSyncMode,
          cloudTargets: parentFolder?.cloudTargets || [],
          tags: [...file.tags],
          sortOrder: siblings.length,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await saveFolder(sub);
        workingFolders.push(sub);
        newlyCreatedFolders.push(sub);
      }

      fileToNewFolderId.set(file.id, sub.id);
    }

    const updatedFiles = files.map((f) => {
      const ownTarget = fileToNewFolderId.get(f.id);
      if (ownTarget) {
        return { ...f, folderId: ownTarget, updatedAt: nowIso };
      }
      if (f.parentFileId && fileToNewFolderId.has(f.parentFileId)) {
        return { ...f, folderId: fileToNewFolderId.get(f.parentFileId)!, updatedAt: nowIso };
      }
      return f;
    });

    for (const f of updatedFiles) {
      if (
        fileToNewFolderId.has(f.id) ||
        (f.parentFileId && fileToNewFolderId.has(f.parentFileId))
      ) {
        await saveLibraryFile(f);
      }
    }

    if (newlyCreatedFolders.length > 0) {
      setFolders((prev) => [...prev, ...newlyCreatedFolders]);
    }
    setFiles(updatedFiles);
    setCheckedFileIds([]);
    showToast(
      `${targetFiles.length} archivo(s) organizados dentro de ${newlyCreatedFolders.length || targetFiles.length} subcarpeta(s).`,
      'success'
    );
  };

  const handleToggleFolderSyncMode = async (folder: FolderItem, mode: SyncMode) => {
    const updated: FolderItem = {
      ...folder,
      syncMode: mode,
      cloudTargets:
        mode === 'auto-cloud'
          ? folder.cloudTargets.length > 0
            ? folder.cloudTargets
            : ['google-drive']
          : [],
      updatedAt: new Date().toISOString(),
    };
    await saveFolder(updated);
    setFolders((prev) => prev.map((f) => (f.id === folder.id ? updated : f)));
    showToast(
      mode === 'auto-cloud'
        ? `Carpeta "${folder.name}" configurada para subida automática a la nube.`
        : `Carpeta "${folder.name}" configurada en modo solo local.`,
      'info'
    );
  };

  const handleSaveReminder = async (data: {
    id?: string;
    folderId: string;
    title: string;
    note: string;
    dueAt: string;
  }) => {
    const nowIso = new Date().toISOString();
    const existing = reminders.find((r) => r.id === data.id);
    const reminder: FolderReminder = {
      id: data.id || makeId('rem'),
      folderId: data.folderId,
      title: data.title,
      note: data.note,
      dueAt: data.dueAt,
      createdAt: existing?.createdAt || nowIso,
      completed: existing?.completed || false,
      completedAt: existing?.completedAt,
    };
    await saveReminder(reminder);
    setReminders((prev) =>
      existing ? prev.map((r) => (r.id === reminder.id ? reminder : r)) : [reminder, ...prev]
    );
    showToast('Recordatorio guardado con hora y fecha.', 'success');
  };

  const handleToggleReminderComplete = async (reminder: FolderReminder) => {
    const updated: FolderReminder = {
      ...reminder,
      completed: !reminder.completed,
      completedAt: !reminder.completed ? new Date().toISOString() : undefined,
    };
    await saveReminder(updated);
    setReminders((prev) => prev.map((r) => (r.id === reminder.id ? updated : r)));
  };

  const handleCreateNote = async (folderId: string, fileName: string, content: string) => {
    const nowIso = new Date().toISOString();
    const mime = fileName.endsWith('.md') ? 'text/markdown' : 'text/plain';
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const folder = folderMap.get(folderId);

    const newFile: LibraryFile = {
      id: makeId('file'),
      folderId,
      name: fileName,
      mimeType: mime,
      size: blob.size,
      blob,
      textPreview: content,
      tags: folder ? [...folder.tags] : [],
      notes: 'Nota creada desde Nubeteca.',
      storageLocation: 'local',
      syncStatus: {},
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await saveLibraryFile(newFile);
    setFiles((prev) => [newFile, ...prev]);
    setSelectedFileId(newFile.id);
    showToast(`Documento "${fileName}" creado.`, 'success');

    if (folder) {
      await autoSyncIfEnabled(newFile, folder);
    }
  };

  const handleUpdateFile = async (updated: LibraryFile) => {
    await saveLibraryFile(updated);
    setFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
  };

  const handleCreateTag = async (name: string, color: TagColor) => {
    const newTag: CustomTag = {
      id: makeId('tag'),
      name,
      color,
      createdAt: new Date().toISOString(),
    };
    await saveTag(newTag);
    setTags((prev) => [...prev, newTag]);
    showToast(`Etiqueta "${name}" creada.`, 'success');
  };

  const handleUpdateTag = async (updated: CustomTag) => {
    await saveTag(updated);
    setTags((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  };

  const handleRequestDeleteFile = (file: LibraryFile) => {
    const childAttachments = files.filter((f) => f.parentFileId === file.id && !f.deletedAt);
    const targetsToTrash = [file, ...childAttachments];

    setConfirmDialog({
      open: true,
      title: '¿Mover a la papelera?',
      description:
        childAttachments.length > 0
          ? `"${file.name}" y sus ${childAttachments.length} adjunto(s) se moverán a la Papelera durante 30 días. Podrás restaurarlos cuando quieras y sus copias en la nube no se borrarán.`
          : `"${file.name}" se moverá a la Papelera durante 30 días. Podrás restaurarlo cuando quieras sin afectar tus respaldos en la nube.`,
      items: targetsToTrash.map((item) =>
        item.id === file.id ? item.name : `Adjunto: ${item.name}`
      ),
      confirmLabel: 'Mover a papelera',
      destructive: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        try {
          const nowIso = new Date().toISOString();
          const trashIds = new Set(targetsToTrash.map((t) => t.id));
          const updatedFiles = files.map((f) =>
            trashIds.has(f.id) ? { ...f, deletedAt: nowIso, deletedWithFolderId: undefined } : f
          );
          for (const f of updatedFiles) {
            if (trashIds.has(f.id)) await saveLibraryFile(f);
          }
          setFiles(updatedFiles);
          if (selectedFileId && trashIds.has(selectedFileId)) setSelectedFileId(null);
          showToast(`"${file.name}" movido a la Papelera.`, 'info');
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        } catch (err) {
          showToast((err as Error).message, 'error');
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const handleRequestDeleteFolder = (folder: FolderItem) => {
    const descendants = getDescendantFolderIds(folder.id, folders);
    const toTrashIds = new Set<string>([folder.id, ...descendants]);
    const childFiles = files.filter((f) => toTrashIds.has(f.folderId) && !f.deletedAt);
    setConfirmDialog({
      open: true,
      title: `¿Mover la carpeta "${folder.name}" a la papelera?`,
      description: `Se moverán a la Papelera la carpeta, ${descendants.size} subcarpeta(s) y ${childFiles.length} archivo(s) durante 30 días para que puedas restaurarlos si cambias de opinión. Tus copias en Drive o Dropbox no se tocarán.`,
      confirmLabel: 'Mover a papelera',
      destructive: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        try {
          const nowIso = new Date().toISOString();
          const nextFolders = folders.map((f) =>
            toTrashIds.has(f.id) && !f.deletedAt
              ? { ...f, deletedAt: nowIso, deletedWithFolderId: folder.id }
              : f
          );
          const nextFiles = files.map((file) =>
            toTrashIds.has(file.folderId) && !file.deletedAt
              ? { ...file, deletedAt: nowIso, deletedWithFolderId: folder.id }
              : file
          );
          for (const f of nextFolders) {
            if (toTrashIds.has(f.id)) await saveFolder(f);
          }
          for (const file of nextFiles) {
            if (toTrashIds.has(file.folderId)) await saveLibraryFile(file);
          }
          setFolders(nextFolders);
          setFiles(nextFiles);
          if (selectedFolderId && toTrashIds.has(selectedFolderId)) {
            const remaining = nextFolders.find((f) => !f.deletedAt);
            setSelectedFolderId(remaining ? remaining.id : null);
          }
          showToast(`Carpeta "${folder.name}" movida a la Papelera.`, 'info');
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const handleRestoreFolderFromTrash = async (folder: FolderItem) => {
    const restoreGroupId = folder.deletedWithFolderId || folder.id;
    const restoredFolders: FolderItem[] = [];
    const nextFolders = folders.map((f) => {
      if (f.id === folder.id || f.deletedWithFolderId === restoreGroupId) {
        const parentAlive = f.parentId
          ? folders.some(
              (p) =>
                p.id === f.parentId &&
                (!p.deletedAt || p.id === folder.id || p.deletedWithFolderId === restoreGroupId)
            )
          : false;
        const next: FolderItem = {
          ...f,
          parentId: f.id === folder.id && !parentAlive ? null : f.parentId,
          deletedAt: undefined,
          deletedWithFolderId: undefined,
          updatedAt: new Date().toISOString(),
        };
        restoredFolders.push(next);
        return next;
      }
      return f;
    });

    const restoredFiles: LibraryFile[] = [];
    const nextFiles = files.map((file) => {
      if (file.deletedWithFolderId === restoreGroupId) {
        const next: LibraryFile = {
          ...file,
          deletedAt: undefined,
          deletedWithFolderId: undefined,
        };
        restoredFiles.push(next);
        return next;
      }
      return file;
    });

    for (const f of restoredFolders) await saveFolder(f);
    for (const file of restoredFiles) await saveLibraryFile(file);

    setFolders(nextFolders);
    setFiles(nextFiles);
    setSelectedFolderId(folder.id);
    setLibraryScope('all');
    showToast(`Carpeta "${folder.name}" restaurada con ${restoredFiles.length} archivo(s).`, 'success');
  };

  const handleRestoreFileFromTrash = async (file: LibraryFile) => {
    const folderAlive = folders.some((f) => f.id === file.folderId && !f.deletedAt);
    const fallbackFolderId = folderAlive
      ? file.folderId
      : folders.find((f) => !f.deletedAt)?.id || file.folderId;

    const restoredIds = new Set<string>([file.id]);
    for (const f of files) {
      if (f.parentFileId === file.id && f.deletedAt) {
        restoredIds.add(f.id);
      }
    }

    const nextFiles = files.map((f) =>
      restoredIds.has(f.id)
        ? {
            ...f,
            folderId: fallbackFolderId,
            deletedAt: undefined,
            deletedWithFolderId: undefined,
          }
        : f
    );

    for (const f of nextFiles) {
      if (restoredIds.has(f.id)) await saveLibraryFile(f);
    }

    setFiles(nextFiles);
    showToast(`Archivo "${file.name}" restaurado en tu biblioteca.`, 'success');
  };

  const permanentlyPurgeFile = async (target: LibraryFile, alsoDeleteCloud: boolean) => {
    if (alsoDeleteCloud) {
      if (
        target.syncStatus.googleDrive?.status === 'synced' &&
        target.syncStatus.googleDrive.remoteId &&
        getGoogleAccessToken()
      ) {
        await deleteGoogleDriveFile(
          getGoogleAccessToken()!,
          target.syncStatus.googleDrive.remoteId
        ).catch(() => {});
      }
      if (
        target.syncStatus.dropbox?.status === 'synced' &&
        target.syncStatus.dropbox.remotePath &&
        dropboxStatus?.connected
      ) {
        await deleteDropboxFile(target.syncStatus.dropbox.remotePath).catch(() => {});
      }
    }
    await removeLibraryFile(target.id);
  };

  const handlePermanentDeleteFile = async (file: LibraryFile, alsoDeleteCloud: boolean) => {
    const targets = files.filter((f) => f.id === file.id || f.parentFileId === file.id);
    for (const t of targets) {
      await permanentlyPurgeFile(t, alsoDeleteCloud);
    }
    const removedSet = new Set(targets.map((t) => t.id));
    setFiles((prev) => prev.filter((f) => !removedSet.has(f.id)));
    if (alsoDeleteCloud) {
      refreshDriveFiles();
      refreshDropboxFiles();
    }
    showToast(`"${file.name}" eliminado definitivamente.`, 'info');
  };

  const handlePermanentDeleteFolder = async (folder: FolderItem, alsoDeleteCloud: boolean) => {
    const groupId = folder.deletedWithFolderId || folder.id;
    const purgeFolderIds = new Set(
      folders
        .filter((f) => f.id === folder.id || f.deletedWithFolderId === groupId)
        .map((f) => f.id)
    );
    const purgeFiles = files.filter(
      (f) => purgeFolderIds.has(f.folderId) || f.deletedWithFolderId === groupId
    );
    for (const file of purgeFiles) {
      await permanentlyPurgeFile(file, alsoDeleteCloud);
    }
    for (const fid of purgeFolderIds) {
      await removeFolder(fid);
    }
    for (const rem of reminders) {
      if (purgeFolderIds.has(rem.folderId)) {
        await removeReminder(rem.id);
      }
    }
    setFolders((prev) => prev.filter((f) => !purgeFolderIds.has(f.id)));
    setFiles((prev) => prev.filter((f) => !purgeFolderIds.has(f.folderId)));
    setReminders((prev) => prev.filter((r) => !purgeFolderIds.has(r.folderId)));
    if (alsoDeleteCloud) {
      refreshDriveFiles();
      refreshDropboxFiles();
    }
    showToast(`Carpeta "${folder.name}" eliminada definitivamente.`, 'info');
  };

  const handleEmptyTrash = async (alsoDeleteCloud: boolean) => {
    const trashFileList = files.filter((f) => Boolean(f.deletedAt));
    const trashFolderList = folders.filter((f) => Boolean(f.deletedAt));
    const trashFolderIds = new Set(trashFolderList.map((f) => f.id));

    for (const file of trashFileList) {
      await permanentlyPurgeFile(file, alsoDeleteCloud);
    }
    for (const fid of trashFolderIds) {
      await removeFolder(fid);
    }
    for (const rem of reminders) {
      if (trashFolderIds.has(rem.folderId)) {
        await removeReminder(rem.id);
      }
    }
    setFolders((prev) => prev.filter((f) => !f.deletedAt));
    setFiles((prev) => prev.filter((f) => !f.deletedAt));
    setReminders((prev) => prev.filter((r) => !trashFolderIds.has(r.folderId)));
    if (alsoDeleteCloud) {
      refreshDriveFiles();
      refreshDropboxFiles();
    }
    showToast('Papelera vaciada.', 'info');
  };

  const handleRequestDeleteReminder = (rem: FolderReminder) => {
    setConfirmDialog({
      open: true,
      title: '¿Eliminar recordatorio?',
      description: `Se borrará la anotación "${rem.title}" programada para ${formatExactDateTime(rem.dueAt)}.`,
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        try {
          await removeReminder(rem.id);
          setReminders((prev) => prev.filter((r) => r.id !== rem.id));
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const handleRequestDeleteTag = (tag: CustomTag) => {
    setConfirmDialog({
      open: true,
      title: `¿Eliminar la etiqueta "${tag.name}"?`,
      description: 'Se quitará esta etiqueta de todas las carpetas y archivos que la utilicen.',
      confirmLabel: 'Eliminar etiqueta',
      destructive: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        try {
          await removeTag(tag.id);
          setTags((prev) => prev.filter((t) => t.id !== tag.id));
          setSelectedTagFilters((prev) => prev.filter((id) => id !== tag.id));
          for (const f of folders) {
            if (f.tags.includes(tag.id)) {
              const next = { ...f, tags: f.tags.filter((id) => id !== tag.id) };
              await saveFolder(next);
            }
          }
          for (const file of files) {
            if (file.tags.includes(tag.id)) {
              const next = { ...file, tags: file.tags.filter((id) => id !== tag.id) };
              await saveLibraryFile(next);
            }
          }
          setFolders((prev) =>
            prev.map((f) => ({ ...f, tags: f.tags.filter((id) => id !== tag.id) }))
          );
          setFiles((prev) =>
            prev.map((f) => ({ ...f, tags: f.tags.filter((id) => id !== tag.id) }))
          );
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const handleImportDriveFile = async (driveFile: DriveFileSummary, targetFolderId: string) => {
    const token = getGoogleAccessToken();
    if (!token) return;
    try {
      const blob = await downloadGoogleDriveFileBlob(token, driveFile.id);
      const nowIso = new Date().toISOString();
      const textPreview = await extractTextPreview(blob, driveFile.mimeType, driveFile.name);
      const imported: LibraryFile = {
        id: makeId('file'),
        folderId: targetFolderId,
        name: driveFile.name,
        mimeType: driveFile.mimeType || blob.type || 'application/octet-stream',
        size: blob.size || Number(driveFile.size || 0),
        blob,
        textPreview,
        tags: [...(folderMap.get(targetFolderId)?.tags || [])],
        notes: 'Importado desde Google Drive.',
        storageLocation: 'synced',
        syncStatus: {
          googleDrive: {
            status: 'synced',
            remoteId: driveFile.id,
            webViewLink: driveFile.webViewLink,
            syncedAt: nowIso,
          },
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await saveLibraryFile(imported);
      setFiles((prev) => [imported, ...prev]);
      showToast(`"${driveFile.name}" importado a tu biblioteca local.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleRequestDeleteDriveFile = (driveFile: DriveFileSummary) => {
    setConfirmDialog({
      open: true,
      title: '¿Eliminar archivo de Google Drive?',
      description:
        'Esta acción eliminará permanentemente el archivo seleccionado de tu cuenta de Google Drive.',
      items: [driveFile.name],
      confirmLabel: 'Eliminar de Google Drive',
      destructive: true,
      onConfirm: async () => {
        const token = getGoogleAccessToken();
        if (!token) return;
        setConfirmBusy(true);
        try {
          await deleteGoogleDriveFile(token, driveFile.id);
          await refreshDriveFiles();
          showToast(`"${driveFile.name}" eliminado de Google Drive.`, 'info');
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        } catch (err) {
          showToast((err as Error).message, 'error');
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const handleRequestDeleteDropboxFile = (entry: DropboxEntry) => {
    setConfirmDialog({
      open: true,
      title: '¿Eliminar archivo de Dropbox?',
      description: 'Esta acción eliminará el archivo seleccionado de tu cuenta de Dropbox.',
      items: [entry.path_display],
      confirmLabel: 'Eliminar de Dropbox',
      destructive: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        try {
          await deleteDropboxFile(entry.path_lower);
          await refreshDropboxFiles();
          showToast(`"${entry.name}" eliminado de Dropbox.`, 'info');
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        } catch (err) {
          showToast((err as Error).message, 'error');
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const activeFolders = useMemo(() => folders.filter((f) => !f.deletedAt), [folders]);
  const trashedFolders = useMemo(() => folders.filter((f) => Boolean(f.deletedAt)), [folders]);
  const activeFiles = useMemo(() => files.filter((f) => !f.deletedAt), [files]);
  const trashedFiles = useMemo(() => files.filter((f) => Boolean(f.deletedAt)), [files]);

  const activeFolderIdsSet = useMemo(
    () => new Set(activeFolders.map((f) => f.id)),
    [activeFolders]
  );

  const activeReminders = useMemo(
    () => reminders.filter((r) => activeFolderIdsSet.has(r.folderId)),
    [reminders, activeFolderIdsSet]
  );

  const pinnedFolders = useMemo(
    () =>
      activeFolders
        .filter((f) => f.isPinned)
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [activeFolders]
  );

  const trashCount = useMemo(
    () =>
      trashedFolders.filter((f) => !f.deletedWithFolderId || f.deletedWithFolderId === f.id).length +
      trashedFiles.filter((f) => !f.deletedWithFolderId && !f.parentFileId).length,
    [trashedFolders, trashedFiles]
  );

  // Pending sync queue across auto-cloud folders
  const pendingSyncFiles = useMemo(() => {
    return activeFiles.filter((file) => {
      if (!file.blob) return false;
      const folder = folderMap.get(file.folderId);
      if (!folder || folder.deletedAt || folder.syncMode !== 'auto-cloud') return false;
      const needsDrive =
        folder.cloudTargets.includes('google-drive') &&
        file.syncStatus.googleDrive?.status !== 'synced';
      const needsDropbox =
        folder.cloudTargets.includes('dropbox') && file.syncStatus.dropbox?.status !== 'synced';
      return needsDrive || needsDropbox;
    });
  }, [activeFiles, folderMap]);

  const handleSyncPendingAll = async () => {
    if (pendingSyncFiles.length === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast(
        'Sin conexión a internet. Tus archivos siguen a salvo en local hasta que vuelva la red.',
        'info'
      );
      return;
    }
    setIsSyncingBatch(true);
    let syncedCount = 0;
    try {
      for (const file of pendingSyncFiles) {
        const folder = folderMap.get(file.folderId);
        if (!folder) continue;
        let current = file;
        if (
          folder.cloudTargets.includes('google-drive') &&
          current.syncStatus.googleDrive?.status !== 'synced' &&
          getGoogleAccessToken()
        ) {
          current = await syncFileToProvider(current, 'google-drive', folder);
          syncedCount += 1;
        }
        if (
          folder.cloudTargets.includes('dropbox') &&
          current.syncStatus.dropbox?.status !== 'synced' &&
          dropboxStatus?.connected
        ) {
          current = await syncFileToProvider(current, 'dropbox', folder);
          syncedCount += 1;
        }
      }
      if (syncedCount > 0) {
        showToast(`Sincronización completada (${syncedCount} carga(s) a la nube).`, 'success');
      } else {
        showToast(
          'Conecta Google Drive o Dropbox arriba para subir los archivos pendientes.',
          'info'
        );
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setIsSyncingBatch(false);
    }
  };

  // Active folder & breadcrumbs
  const activeFolder = useMemo(() => {
    if (!selectedFolderId) return null;
    const found = folderMap.get(selectedFolderId);
    return found && !found.deletedAt ? found : null;
  }, [selectedFolderId, folderMap]);

  // Auto-expand ancestor folders in sidebar whenever selectedFolderId changes
  useEffect(() => {
    if (!selectedFolderId) return;
    const chain = getFolderPathChain(selectedFolderId, folderMap);
    const ancestorIds = chain.slice(0, -1).map((f) => f.id);
    if (ancestorIds.length === 0) return;
    setCollapsedFolderIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const aid of ancestorIds) {
        if (next.delete(aid)) changed = true;
      }
      if (changed) {
        try {
          localStorage.setItem('nubeteca_collapsed_folders_v1', JSON.stringify(Array.from(next)));
        } catch {
          // ignore
        }
        return next;
      }
      return prev;
    });
  }, [selectedFolderId, folderMap]);

  const breadcrumbs = useMemo(() => {
    if (!activeFolder) return [];
    return getFolderPathChain(activeFolder.id, folderMap);
  }, [activeFolder, folderMap]);

  const activeFolderReminders = useMemo(() => {
    if (!activeFolder) return [];
    return activeReminders
      .filter((r) => r.folderId === activeFolder.id)
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  }, [activeFolder, activeReminders]);

  const urgentReminderCount = useMemo(() => {
    return activeReminders.filter((r) => {
      if (r.completed) return false;
      const st = getReminderStatus(r).status;
      return st === 'overdue' || st === 'soon';
    }).length;
  }, [activeReminders]);

  const folderPendingReminderMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of activeReminders) {
      if (!r.completed) {
        map.set(r.folderId, (map.get(r.folderId) || 0) + 1);
      }
    }
    return map;
  }, [activeReminders]);

  // Local Storage Stats
  const localStats: LocalStorageStats = useMemo(() => {
    const libraryBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
    return {
      libraryBytes,
      browserQuota: browserQuota.quota,
      browserUsage: browserQuota.usage,
    };
  }, [files, browserQuota]);

  const fileMap = useMemo(() => {
    const map = new Map<string, LibraryFile>();
    for (const f of files) map.set(f.id, f);
    return map;
  }, [files]);

  const attachmentsByParentId = useMemo(() => {
    const map = new Map<string, LibraryFile[]>();
    for (const f of activeFiles) {
      if (f.parentFileId) {
        const list = map.get(f.parentFileId) || [];
        list.push(f);
        map.set(f.parentFileId, list);
      }
    }
    return map;
  }, [activeFiles]);

  // Filtered & sorted files for current Library view
  const displayedFiles = useMemo(() => {
    const q = inlineQuery.trim().toLowerCase();
    const isFiltering =
      Boolean(q) || selectedTagFilters.length > 0 || fileTypeFilter !== 'all';
    const filtered = activeFiles.filter((file) => {
      if (selectedFolderId && file.folderId !== selectedFolderId) {
        return false;
      }
      if (!isFiltering && file.parentFileId) {
        return false;
      }
      if (fileTypeFilter !== 'all') {
        if (detectFileType(file.name, file.mimeType).category !== fileTypeFilter) {
          return false;
        }
      }
      const folder = folderMap.get(file.folderId);
      const hasCloudSync =
        file.syncStatus.googleDrive?.status === 'synced' ||
        file.syncStatus.dropbox?.status === 'synced';

      if (libraryScope === 'local-only' && (hasCloudSync || folder?.syncMode === 'auto-cloud')) {
        return false;
      }
      if (libraryScope === 'cloud-synced' && !hasCloudSync && folder?.syncMode !== 'auto-cloud') {
        return false;
      }
      if (libraryScope === 'with-reminders') {
        if (!folderPendingReminderMap.get(file.folderId)) return false;
      }
      if (selectedTagFilters.length > 0) {
        if (!selectedTagFilters.every((tid) => file.tags.includes(tid))) return false;
      }
      if (q) {
        const tagNames = file.tags.map((id) => tagMap.get(id)?.name || '').join(' ');
        const matches =
          file.name.toLowerCase().includes(q) ||
          file.notes.toLowerCase().includes(q) ||
          (file.textPreview || '').toLowerCase().includes(q) ||
          (folder?.name || '').toLowerCase().includes(q) ||
          tagNames.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortOrder === 'name') {
        return a.name.localeCompare(b.name, 'es');
      }
      if (sortOrder === 'size') {
        return b.size - a.size;
      }
      if (sortOrder === 'recent') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      const orderA = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [
    activeFiles,
    fileTypeFilter,
    folderMap,
    folderPendingReminderMap,
    inlineQuery,
    libraryScope,
    selectedFolderId,
    selectedTagFilters,
    sortOrder,
    tagMap,
  ]);

  const subfolders = useMemo(() => {
    if (!selectedFolderId) return [];
    return activeFolders
      .filter((f) => f.parentId === selectedFolderId)
      .sort((a, b) => {
        const orderA = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
        const orderB = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return a.name.localeCompare(b.name, 'es');
      });
  }, [activeFolders, selectedFolderId]);

  const selectedFile = useMemo(
    () => files.find((f) => f.id === selectedFileId) || null,
    [files, selectedFileId]
  );

  const selectedFileAttachments = useMemo(
    () => (selectedFile ? attachmentsByParentId.get(selectedFile.id) || [] : []),
    [selectedFile, attachmentsByParentId]
  );

  const selectedFileParent = useMemo(
    () => (selectedFile?.parentFileId ? fileMap.get(selectedFile.parentFileId) || null : null),
    [selectedFile, fileMap]
  );

  const toggleTagFilter = (tagId: string) => {
    setSelectedTagFilters((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const toggleCheckFile = (fileId: string) => {
    setCheckedFileIds((prev) =>
      prev.includes(fileId) ? prev.filter((id) => id !== fileId) : [...prev, fileId]
    );
  };

  const handleToggleGuide = (show: boolean) => {
    setGuideVisible(show);
    try {
      if (show) {
        localStorage.removeItem('biblioarca_guide_hidden');
      } else {
        localStorage.setItem('biblioarca_guide_hidden', '1');
      }
    } catch {
      // ignore storage failure
    }
  };

  const handleBulkMoveToFolder = async (targetFolderId: string) => {
    if (!targetFolderId || checkedFileIds.length === 0) return;
    const nowIso = new Date().toISOString();
    const checkedSet = new Set(checkedFileIds);
    const updatedList: LibraryFile[] = [];
    for (const file of files) {
      if (checkedSet.has(file.id)) {
        const parentStillOutside = file.parentFileId && !checkedSet.has(file.parentFileId);
        const next: LibraryFile = {
          ...file,
          folderId: targetFolderId,
          parentFileId: parentStillOutside ? null : file.parentFileId,
          updatedAt: nowIso,
        };
        await saveLibraryFile(next);
        updatedList.push(next);
      } else if (file.parentFileId && checkedSet.has(file.parentFileId)) {
        // Keep child attachments together with moved parent file
        const next: LibraryFile = {
          ...file,
          folderId: targetFolderId,
          updatedAt: nowIso,
        };
        await saveLibraryFile(next);
        updatedList.push(next);
      } else {
        updatedList.push(file);
      }
    }
    setFiles(updatedList);
    setCheckedFileIds([]);
    const destName = folderMap.get(targetFolderId)?.name || 'carpeta';
    showToast(`Archivos movidos a "${destName}".`, 'success');
  };

  const handleBulkApplyTags = async (tagIds: string[], mode: 'add' | 'replace') => {
    if (checkedFileIds.length === 0) return;
    const nowIso = new Date().toISOString();
    const checkedSet = new Set(checkedFileIds);
    const nextFiles = files.map((file) => {
      if (!checkedSet.has(file.id)) return file;
      const nextTags =
        mode === 'replace'
          ? [...tagIds]
          : Array.from(new Set([...file.tags, ...tagIds]));
      return { ...file, tags: nextTags, updatedAt: nowIso };
    });
    for (const f of nextFiles) {
      if (checkedSet.has(f.id)) await saveLibraryFile(f);
    }
    setFiles(nextFiles);
    showToast(`Etiquetas aplicadas a ${checkedFileIds.length} archivo(s).`, 'success');
  };

  const handleBulkUploadCloud = async () => {
    if (checkedFileIds.length === 0) return;
    const hasDrive = Boolean(getGoogleAccessToken());
    const hasDropbox = Boolean(dropboxStatus?.connected);
    if (!hasDrive && !hasDropbox) {
      showToast('Conecta Google Drive o Dropbox en la pestaña Nube para subir archivos.', 'info');
      return;
    }
    const targets = activeFiles.filter((f) => checkedFileIds.includes(f.id) && f.blob);
    if (targets.length === 0) return;
    setIsSyncingBatch(true);
    let uploadedCount = 0;
    try {
      for (const file of targets) {
        let current = file;
        if (hasDrive && current.syncStatus.googleDrive?.status !== 'synced') {
          current = await syncFileToProvider(current, 'google-drive');
          uploadedCount += 1;
        }
        if (hasDropbox && current.syncStatus.dropbox?.status !== 'synced') {
          current = await syncFileToProvider(current, 'dropbox');
          uploadedCount += 1;
        }
      }
      showToast(`Subida en lote completada (${uploadedCount} carga(s)).`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setIsSyncingBatch(false);
    }
  };

  const handleBulkDownloadZip = async () => {
    const selected = activeFiles.filter((f) => checkedFileIds.includes(f.id) && f.blob);
    if (selected.length === 0) {
      showToast('Los archivos seleccionados no tienen contenido local descargable.', 'info');
      return;
    }
    const zipBlob = await exportSelectedFilesToZip(selected, folderMap);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const url = URL.createObjectURL(zipBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Nubeteca-seleccion-${dateStamp}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`Paquete .zip con ${selected.length} archivo(s) descargado.`, 'success');
  };

  const handleBulkDeleteChecked = () => {
    if (checkedFileIds.length === 0) return;
    const checkedSet = new Set(checkedFileIds);
    const selectedTargets = activeFiles.filter(
      (f) => checkedSet.has(f.id) || (f.parentFileId && checkedSet.has(f.parentFileId))
    );
    setConfirmDialog({
      open: true,
      title: `¿Mover ${selectedTargets.length} archivo(s) a la papelera?`,
      description:
        'Se moverán a la Papelera durante 30 días para que puedas restaurarlos si lo necesitas. Tus copias en Google Drive o Dropbox permanecerán intactas.',
      items: selectedTargets.map((f) => f.name),
      confirmLabel: `Mover a papelera (${selectedTargets.length})`,
      destructive: true,
      onConfirm: async () => {
        setConfirmBusy(true);
        try {
          const nowIso = new Date().toISOString();
          const trashIds = new Set(selectedTargets.map((f) => f.id));
          const nextFiles = files.map((f) =>
            trashIds.has(f.id) ? { ...f, deletedAt: nowIso, deletedWithFolderId: undefined } : f
          );
          for (const f of nextFiles) {
            if (trashIds.has(f.id)) await saveLibraryFile(f);
          }
          setFiles(nextFiles);
          if (selectedFileId && trashIds.has(selectedFileId)) {
            setSelectedFileId(null);
          }
          setCheckedFileIds([]);
          showToast(`${selectedTargets.length} archivo(s) movidos a la Papelera.`, 'info');
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const toggleFolderCollapsed = (folderId: string) => {
    setCollapsedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      try {
        localStorage.setItem('nubeteca_collapsed_folders_v1', JSON.stringify(Array.from(next)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSetAllCollapsed = (collapse: boolean) => {
    const parents = activeFolders
      .filter((f) => activeFolders.some((c) => c.parentId === f.id))
      .map((f) => f.id);
    const next = collapse ? new Set(parents) : new Set<string>();
    setCollapsedFolderIds(next);
    try {
      localStorage.setItem('nubeteca_collapsed_folders_v1', JSON.stringify(Array.from(next)));
    } catch {
      // ignore
    }
  };

  // Professional Keyboard Shortcuts (Ctrl/Cmd+K, F2, Delete/Backspace, Arrows, Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTyping) return;
      if (
        quickSearchOpen ||
        folderModalOpen ||
        reminderModalOpen ||
        newNoteModalOpen ||
        templateModalOpen ||
        bulkTagModalOpen ||
        themeModalOpen ||
        confirmDialog.open ||
        Boolean(duplicateQueue)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (selectedFileId) setSelectedFileId(null);
        return;
      }

      if (navSection !== 'library' || libraryScope === 'trash') return;

      if (e.key === 'F2') {
        e.preventDefault();
        if (selectedFileId) {
          const targetFile = fileMap.get(selectedFileId);
          if (targetFile && !targetFile.deletedAt) {
            setRenamingFileId(targetFile.id);
            setRenameFileDraft(targetFile.name);
          }
        } else if (activeFolder) {
          setRenamingFolderId(activeFolder.id);
          setRenameFolderDraft(activeFolder.name);
        }
        return;
      }

      if (e.key === 'Delete' || (e.key === 'Backspace' && (e.metaKey || e.ctrlKey))) {
        if (checkedFileIds.length > 0) {
          e.preventDefault();
          handleBulkDeleteChecked();
        } else if (selectedFile) {
          e.preventDefault();
          handleRequestDeleteFile(selectedFile);
        }
        return;
      }

      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && displayedFiles.length > 0) {
        e.preventDefault();
        const curIdx = selectedFileId
          ? displayedFiles.findIndex((f) => f.id === selectedFileId)
          : -1;
        const nextIdx =
          e.key === 'ArrowDown'
            ? Math.min(displayedFiles.length - 1, curIdx + 1)
            : curIdx <= 0
              ? 0
              : curIdx - 1;
        const nextFile = displayedFiles[nextIdx];
        if (nextFile) setSelectedFileId(nextFile.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const getSortedSiblingFolders = useCallback(
    (parentId: string | null) =>
      activeFolders
        .filter((f) => f.parentId === parentId)
        .sort((a, b) => {
          const orderA = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
          const orderB = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
          if (orderA !== orderB) return orderA - orderB;
          return a.name.localeCompare(b.name, 'es');
        }),
    [activeFolders]
  );

  const applySiblingFolderOrder = async (orderedSiblings: FolderItem[]) => {
    const orderById = new Map<string, number>();
    orderedSiblings.forEach((f, idx) => orderById.set(f.id, idx));
    const nextFolders = folders.map((f) =>
      orderById.has(f.id) ? { ...f, sortOrder: orderById.get(f.id)! } : f
    );
    setFolders(nextFolders);
    for (const updated of nextFolders) {
      if (orderById.has(updated.id)) {
        await saveFolder(updated);
      }
    }
  };

  const handleMoveFolderOrder = async (folder: FolderItem, direction: 'up' | 'down') => {
    const siblings = getSortedSiblingFolders(folder.parentId);
    const idx = siblings.findIndex((f) => f.id === folder.id);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= siblings.length) return;
    const reordered = [...siblings];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    await applySiblingFolderOrder(reordered);
  };

  const handleMoveFolderToParent = async (sourceId: string, newParentId: string | null) => {
    const source = folderMap.get(sourceId);
    if (!source || source.parentId === newParentId) return;
    if (newParentId) {
      if (newParentId === sourceId) return;
      const descendants = getDescendantFolderIds(sourceId, activeFolders);
      if (descendants.has(newParentId)) {
        showToast('No puedes mover una carpeta dentro de su propia subcarpeta.', 'error');
        return;
      }
    }
    const siblingCount = activeFolders.filter((f) => f.parentId === newParentId).length;
    const updated: FolderItem = {
      ...source,
      parentId: newParentId,
      sortOrder: siblingCount,
      updatedAt: new Date().toISOString(),
    };
    await saveFolder(updated);
    setFolders((prev) => prev.map((f) => (f.id === sourceId ? updated : f)));
    const destLabel = newParentId ? folderMap.get(newParentId)?.name || 'carpeta' : 'la raíz';
    showToast(`Carpeta "${source.name}" movida dentro de ${destLabel}.`, 'success');
  };

  const handleDropReorderFolder = async (sourceId: string, targetId: string) => {
    if (!sourceId || sourceId === targetId) return;
    const source = folderMap.get(sourceId);
    const target = folderMap.get(targetId);
    if (!source || !target) return;
    if (source.parentId !== target.parentId) {
      await handleMoveFolderToParent(sourceId, targetId);
      return;
    }
    const siblings = getSortedSiblingFolders(source.parentId);
    const fromIdx = siblings.findIndex((f) => f.id === sourceId);
    const toIdx = siblings.findIndex((f) => f.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const reordered = [...siblings];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    await applySiblingFolderOrder(reordered);
  };

  const applyDisplayedFileOrder = async (orderedDisplayed: LibraryFile[]) => {
    const orderById = new Map<string, number>();
    orderedDisplayed.forEach((f, idx) => orderById.set(f.id, idx));
    const nextFiles = files.map((f) =>
      orderById.has(f.id) ? { ...f, sortOrder: orderById.get(f.id)! } : f
    );
    setFiles(nextFiles);
    setSortOrder('manual');
    for (const updated of nextFiles) {
      if (orderById.has(updated.id)) {
        await saveLibraryFile(updated);
      }
    }
  };

  const handleMoveFileOrder = async (fileId: string, direction: 'up' | 'down') => {
    const idx = displayedFiles.findIndex((f) => f.id === fileId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= displayedFiles.length) return;
    const reordered = [...displayedFiles];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    await applyDisplayedFileOrder(reordered);
  };

  const handleDropReorderFile = async (sourceId: string, targetId: string) => {
    if (!sourceId || sourceId === targetId) return;
    const fromIdx = displayedFiles.findIndex((f) => f.id === sourceId);
    const toIdx = displayedFiles.findIndex((f) => f.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const reordered = [...displayedFiles];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    await applyDisplayedFileOrder(reordered);
  };

  const handleSaveInlineFileRename = async (file: LibraryFile) => {
    const cleaned = renameFileDraft.trim();
    setRenamingFileId(null);
    if (!cleaned || cleaned === file.name) return;
    await handleUpdateFile({
      ...file,
      name: cleaned,
      updatedAt: new Date().toISOString(),
    });
    showToast(`Archivo renombrado a "${cleaned}".`, 'success');
  };

  const handleSaveInlineFolderRename = async (folder: FolderItem) => {
    const cleaned = renameFolderDraft.trim();
    setRenamingFolderId(null);
    if (!cleaned || cleaned === folder.name) return;
    const updated: FolderItem = {
      ...folder,
      name: cleaned,
      updatedAt: new Date().toISOString(),
    };
    await saveFolder(updated);
    setFolders((prev) => prev.map((f) => (f.id === folder.id ? updated : f)));
    showToast(`Carpeta renombrada a "${cleaned}".`, 'success');
  };

  const handleDropExternalOntoFolder = async (
    e: React.DragEvent,
    targetFolderId: string
  ) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    setDropTargetFolderId(null);
    setIsDraggingFiles(false);

    const items = e.dataTransfer.items ? Array.from(e.dataTransfer.items) : [];
    const entries = items
      .map((item) =>
        typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null
      )
      .filter((entry): entry is FileSystemEntry => entry !== null);

    const hasDirectory = entries.some((entry) => entry.isDirectory);
    if (hasDirectory) {
      const collected: { file: File; relativePath: string }[] = [];
      for (const entry of entries) {
        const found = await traverseEntry(entry, '');
        collected.push(...found);
      }
      await importEntriesWithSubfolders(collected, targetFolderId);
    } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleAddLocalFiles(e.dataTransfer.files, targetFolderId);
    }
  };

  const renderFolderTree = (parentId: string | null = null, depth = 0) => {
    const branch = getSortedSiblingFolders(parentId);

    return branch.map((folder, index) => {
      const children = getSortedSiblingFolders(folder.id);
      const hasChildren = children.length > 0;
      const isCollapsed = collapsedFolderIds.has(folder.id);
      const isSelected = selectedFolderId === folder.id && navSection === 'library' && libraryScope !== 'trash';
      const isDropHover = dropTargetFolderId === folder.id;
      const pendingRem = folderPendingReminderMap.get(folder.id) || 0;

      return (
        <div key={folder.id}>
          <div
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              setDraggedFolderId(folder.id);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              if (draggedFolderId && draggedFolderId !== folder.id) {
                const dragged = folderMap.get(draggedFolderId);
                if (dragged) {
                  const descendants = getDescendantFolderIds(draggedFolderId, activeFolders);
                  if (!descendants.has(folder.id)) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (dragged.parentId !== folder.parentId && dropTargetFolderId !== folder.id) {
                      setDropTargetFolderId(folder.id);
                    }
                  }
                }
              } else if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                e.stopPropagation();
                if (dropTargetFolderId !== folder.id) {
                  setDropTargetFolderId(folder.id);
                }
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setDropTargetFolderId((prev) => (prev === folder.id ? null : prev));
              }
            }}
            onDrop={(e) => {
              if (draggedFolderId) {
                e.preventDefault();
                e.stopPropagation();
                handleDropReorderFolder(draggedFolderId, folder.id);
                setDraggedFolderId(null);
                setDropTargetFolderId(null);
              } else if (e.dataTransfer.types.includes('Files')) {
                handleDropExternalOntoFolder(e, folder.id);
              }
            }}
            onDragEnd={() => {
              setDraggedFolderId(null);
              setDropTargetFolderId(null);
            }}
            style={{ paddingLeft: `${4 + depth * 12}px` }}
            className={`group flex w-full items-center justify-between gap-1 rounded-lg py-1 pr-1.5 text-xs transition-colors ${
              isDropHover
                ? 'bg-blue-50 text-blue-900 ring-2 ring-blue-500'
                : isSelected
                  ? 'bg-zinc-900 font-medium text-white'
                  : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-0.5">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFolderCollapsed(folder.id);
                  }}
                  title={isCollapsed ? 'Expandir subcarpetas' : 'Contraer subcarpetas'}
                  aria-label={isCollapsed ? `Expandir ${folder.name}` : `Contraer ${folder.name}`}
                  className={`shrink-0 rounded p-0.5 ${
                    isSelected
                      ? 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                      : 'text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800'
                  }`}
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              ) : (
                <span className="w-4 shrink-0" aria-hidden="true" />
              )}

              <button
                type="button"
                onClick={() => {
                  setSelectedFolderId(folder.id);
                  setLibraryScope('all');
                  setNavSection('library');
                  setMobileSidebarOpen(false);
                }}
                className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left"
              >
                <Folder
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isDropHover
                      ? 'text-blue-600'
                      : isSelected
                        ? 'text-blue-300'
                        : folder.syncMode === 'auto-cloud'
                          ? 'text-blue-600'
                          : 'text-zinc-400'
                  }`}
                />
                <span className="truncate">{folder.name}</span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTogglePinFolder(folder);
                }}
                title={folder.isPinned ? 'Quitar de Favoritas' : 'Fijar en Favoritas'}
                className={`rounded p-0.5 transition-opacity ${
                  folder.isPinned
                    ? isSelected
                      ? 'text-amber-300 hover:bg-zinc-800'
                      : 'text-amber-600 hover:bg-zinc-200'
                    : isSelected
                      ? 'opacity-0 group-hover:opacity-90 hover:bg-zinc-800'
                      : 'text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-zinc-200 hover:text-zinc-800'
                }`}
              >
                {folder.isPinned ? (
                  <PinOff className="h-2.5 w-2.5" />
                ) : (
                  <Pin className="h-2.5 w-2.5" />
                )}
              </button>

              {branch.length > 1 && (
                <span
                  className={`flex items-center gap-0.5 transition-opacity ${
                    isSelected ? 'opacity-90' : 'opacity-60 sm:opacity-0 sm:group-hover:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMoveFolderOrder(folder, 'up');
                    }}
                    title="Subir carpeta"
                    aria-label={`Subir carpeta ${folder.name}`}
                    className={`rounded p-0.5 disabled:opacity-25 ${
                      isSelected ? 'hover:bg-zinc-800' : 'hover:bg-zinc-200'
                    }`}
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === branch.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMoveFolderOrder(folder, 'down');
                    }}
                    title="Bajar carpeta"
                    aria-label={`Bajar carpeta ${folder.name}`}
                    className={`rounded p-0.5 disabled:opacity-25 ${
                      isSelected ? 'hover:bg-zinc-800' : 'hover:bg-zinc-200'
                    }`}
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </span>
              )}

              {pendingRem > 0 && (
                <span
                  title={`${pendingRem} recordatorio(s) pendiente(s)`}
                  className={`ml-0.5 shrink-0 font-mono text-[11px] tabular-nums ${
                    isSelected ? 'text-amber-300' : 'text-amber-700'
                  }`}
                >
                  {pendingRem}
                </span>
              )}
            </div>
          </div>
          {!isCollapsed && hasChildren && renderFolderTree(folder.id, depth + 1)}
        </div>
      );
    });
  };

  const openNewFolderModal = (parentFolderId: string | null) => {
    setEditingFolder(null);
    setFolderModalParentId(parentFolderId);
    setFolderModalOpen(true);
  };

  const triggerUploadFilesTo = (targetFolderId?: string | null) => {
    setUploadTargetFolderId(targetFolderId ?? null);
    fileInputRef.current?.click();
  };

  const triggerImportFolderTo = (targetFolderId?: string | null) => {
    setUploadTargetFolderId(targetFolderId ?? null);
    folderInputRef.current?.click();
  };

  const triggerAttachToFile = (fileId: string) => {
    setAttachTargetFileId(fileId);
    attachFileInputRef.current?.click();
  };

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900">
      {/* Hidden native inputs for file upload, folder import, and file-to-note attachment */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            handleAddLocalFiles(e.target.files, uploadTargetFolderId || undefined);
            setUploadTargetFolderId(null);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            handleImportLocalFolder(
              e.target.files,
              uploadTargetFolderId !== null ? uploadTargetFolderId : selectedFolderId
            );
            setUploadTargetFolderId(null);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={attachFileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && attachTargetFileId) {
            const target = fileMap.get(attachTargetFileId);
            if (target) {
              handleAttachFilesToFile(target, e.target.files);
            }
            setAttachTargetFileId(null);
            e.target.value = '';
          }
        }}
      />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-zinc-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((v) => !v)}
            className="rounded-md p-1.5 text-zinc-600 hover:bg-zinc-100 lg:hidden"
            aria-label="Mostrar carpetas"
          >
            <Menu className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setNavSection('library')}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0"
          >
            <BrandLogo size={28} />
            <span>Nubeteca</span>
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {(
            [
              { id: 'library', label: 'Biblioteca' },
              { id: 'reminders', label: 'Recordatorios' },
              { id: 'tags', label: 'Etiquetas' },
              { id: 'cloud', label: 'Nube' },
            ] as const
          ).map((item) => {
            const active = navSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNavSection(item.id)}
                className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
                  active
                    ? 'border-zinc-900 text-zinc-900'
                    : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:text-zinc-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => triggerUploadFilesTo(selectedFolderId)}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Subir archivos
          </button>
        </div>
      </header>

      {/* Mobile secondary nav strip (only visible < md) */}
      <div className="flex items-center justify-around border-b border-zinc-200 bg-white px-2 py-1.5 md:hidden">
        {(
          [
            { id: 'library', label: 'Biblioteca' },
            { id: 'reminders', label: 'Recordatorios' },
            { id: 'tags', label: 'Etiquetas' },
            { id: 'cloud', label: 'Nube' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setNavSection(item.id)}
            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
              navSection === item.id ? 'bg-zinc-900 text-white' : 'text-zinc-600'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="mx-auto w-full max-w-6xl space-y-4 p-8">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-zinc-200" />
          <div className="h-48 w-full animate-pulse rounded-xl bg-zinc-200/70" />
        </div>
      ) : navSection === 'reminders' ? (
        <main className="flex-1">
          <RemindersView
            reminders={activeReminders}
            folders={activeFolders}
            onToggleComplete={handleToggleReminderComplete}
            onCreateReminder={() => {
              setEditingReminder(null);
              setReminderModalOpen(true);
            }}
            onEditReminder={(rem) => {
              setEditingReminder(rem);
              setReminderModalOpen(true);
            }}
            onRequestDeleteReminder={handleRequestDeleteReminder}
            onOpenFolder={(folderId) => {
              setSelectedFolderId(folderId);
              setLibraryScope('all');
              setNavSection('library');
            }}
          />
        </main>
      ) : navSection === 'tags' ? (
        <main className="flex-1">
          <TagsView
            tags={tags}
            folders={activeFolders}
            files={activeFiles}
            onCreateTag={handleCreateTag}
            onUpdateTag={handleUpdateTag}
            onRequestDeleteTag={handleRequestDeleteTag}
            onFilterByTagInLibrary={(tagId) => {
              setSelectedFolderId(null);
              setLibraryScope('all');
              setSelectedTagFilters([tagId]);
              setNavSection('library');
            }}
          />
        </main>
      ) : navSection === 'cloud' ? (
        <main className="flex-1">
          <CloudConnectionsView
            settings={settings}
            onUpdateSettings={async (next) => {
              await saveSettings(next);
              setSettings(next);
              showToast('Preferencia global de almacenamiento actualizada.', 'info');
            }}
            localStats={localStats}
            googleUser={googleUser}
            googleNeedsAuth={googleNeedsAuth}
            isLoggingInGoogle={isLoggingInGoogle}
            driveQuota={driveQuota}
            onGoogleLogin={handleGoogleLogin}
            onGoogleLogout={handleGoogleLogout}
            driveFiles={driveFiles}
            loadingDriveFiles={loadingDriveFiles}
            onRefreshDriveFiles={refreshDriveFiles}
            onImportDriveFile={handleImportDriveFile}
            onRequestDeleteDriveFile={handleRequestDeleteDriveFile}
            dropboxStatus={dropboxStatus}
            dropboxQuota={dropboxQuota}
            dropboxFiles={dropboxFiles}
            loadingDropboxFiles={loadingDropboxFiles}
            onConnectDropbox={handleConnectDropbox}
            onDisconnectDropbox={handleDisconnectDropbox}
            onRefreshDropboxFiles={refreshDropboxFiles}
            onRequestDeleteDropboxFile={handleRequestDeleteDropboxFile}
            folders={activeFolders}
            pendingSyncFiles={pendingSyncFiles}
            isSyncingBatch={isSyncingBatch}
            onSyncPendingAll={handleSyncPendingAll}
            onExportBackupZip={handleExportBackupZip}
            onImportBackupZip={handleImportBackupZip}
            diskVaultSupported={diskVaultSupported}
            diskFolderName={diskHandle?.name || null}
            diskPermissionState={diskPermissionState}
            diskLastSyncedAt={diskLastSyncedAt}
            isSyncingDisk={isSyncingDisk}
            onConnectDiskFolder={handleConnectDiskFolder}
            onReconnectDiskPermission={handleReconnectDiskPermission}
            onSyncDiskNow={handleSyncDiskNow}
            onDisconnectDiskFolder={handleDisconnectDiskFolder}
            onRestoreFromLocalDirectoryFiles={handleRestoreFromLocalDirectoryFiles}
          />
        </main>
      ) : (
        <div className="flex flex-1">
          {/* Left Sidebar (260px) */}
          <aside
            className={`${
              mobileSidebarOpen ? 'fixed inset-y-0 left-0 z-40 block shadow-xl' : 'hidden'
            } w-[264px] shrink-0 border-r border-zinc-200 bg-white p-4 lg:static lg:block lg:shadow-none`}
          >
            <div className="flex items-center justify-between lg:hidden mb-3">
              <span className="text-xs font-semibold text-zinc-900">Navegación</span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-6">
              {/* Quick Views */}
              <div className="space-y-1">
                <p className="px-2.5 text-xs font-semibold text-zinc-500">Vistas de biblioteca</p>
                {(
                  [
                    { id: 'all', label: 'Toda la biblioteca', icon: Folder },
                    { id: 'local-only', label: 'Solo en local', icon: HardDrive },
                    { id: 'cloud-synced', label: 'Nube automática', icon: Cloud },
                    { id: 'with-reminders', label: 'Con recordatorios', icon: Bell },
                    { id: 'trash', label: 'Papelera', icon: Trash2 },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = selectedFolderId === null && libraryScope === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedFolderId(null);
                        setLibraryScope(item.id);
                        setMobileSidebarOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                        active
                          ? 'bg-zinc-900 font-medium text-white'
                          : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'with-reminders' && urgentReminderCount > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            active ? 'text-amber-300' : 'text-amber-700'
                          }`}
                        >
                          {urgentReminderCount}
                        </span>
                      )}
                      {item.id === 'trash' && trashCount > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            active ? 'text-zinc-300' : 'text-zinc-500'
                          }`}
                        >
                          {trashCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Pinned / Favorite Folders */}
              {pinnedFolders.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2.5 text-xs font-semibold text-zinc-500">Favoritas</p>
                  <div className="space-y-0.5">
                    {pinnedFolders.map((pf) => {
                      const active = selectedFolderId === pf.id && libraryScope !== 'trash';
                      return (
                        <div
                          key={pf.id}
                          className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1 text-xs transition-colors ${
                            active
                              ? 'bg-zinc-900 font-medium text-white'
                              : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedFolderId(pf.id);
                              setLibraryScope('all');
                              setNavSection('library');
                              setMobileSidebarOpen(false);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left"
                          >
                            <Pin
                              className={`h-3 w-3 shrink-0 ${
                                active ? 'text-amber-300' : 'text-amber-600'
                              }`}
                            />
                            <span className="truncate">{pf.name}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePinFolder(pf)}
                            title="Quitar de Favoritas"
                            className={`rounded p-0.5 opacity-0 group-hover:opacity-100 ${
                              active ? 'hover:bg-zinc-800' : 'hover:bg-zinc-200'
                            }`}
                          >
                            <PinOff className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Folder Hierarchy */}
              <div className="space-y-1.5">
                <div
                  onDragOver={(e) => {
                    if (draggedFolderId) {
                      const dragged = folderMap.get(draggedFolderId);
                      if (dragged && dragged.parentId !== null) {
                        e.preventDefault();
                      }
                    }
                  }}
                  onDrop={(e) => {
                    if (draggedFolderId) {
                      e.preventDefault();
                      handleMoveFolderToParent(draggedFolderId, null);
                      setDraggedFolderId(null);
                      setDropTargetFolderId(null);
                    }
                  }}
                  className="flex items-center justify-between rounded-md px-2.5 py-0.5"
                  title="Arrastra una subcarpeta aquí para moverla al nivel principal"
                >
                  <p className="text-xs font-semibold text-zinc-500">Carpetas</p>
                  <div className="flex items-center gap-1">
                    {activeFolders.some((f) => f.parentId !== null) && (
                      <button
                        type="button"
                        onClick={() => handleSetAllCollapsed(collapsedFolderIds.size === 0)}
                        title={
                          collapsedFolderIds.size === 0
                            ? 'Contraer subcarpetas'
                            : 'Expandir subcarpetas'
                        }
                        className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                      >
                        {collapsedFolderIds.size === 0 ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronRight className="h-3 w-3" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTemplateModalOpen(true)}
                      title="Crear desde plantilla"
                      className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                    >
                      <Layers className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewFolderModal(null)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                    >
                      <Plus className="h-3 w-3" />
                      Nueva
                    </button>
                  </div>
                </div>
                <div className="space-y-0.5">{renderFolderTree(null, 0)}</div>
              </div>

              {/* Custom Tag Filters */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-2.5">
                  <p className="text-xs font-semibold text-zinc-500">Etiquetas rápidas</p>
                  {selectedTagFilters.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedTagFilters([])}
                      className="text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 px-2">
                  {tags.map((tag) => {
                    const active = selectedTagFilters.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTagFilter(tag.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${getTagAccentDotClass(tag.color)}`}
                        />
                        {tag.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Storage Quota Summary */}
              <StorageQuotaWidget
                localStats={localStats}
                driveConnected={!googleNeedsAuth && Boolean(googleUser)}
                driveQuota={driveQuota}
                dropboxConnected={Boolean(dropboxStatus?.connected)}
                dropboxConfigured={Boolean(dropboxStatus?.configured)}
                dropboxQuota={dropboxQuota}
                onConnectGoogle={() => {
                  handleGoogleLogin();
                }}
                onConnectDropbox={() => {
                  handleConnectDropbox();
                }}
                onOpenCloudTab={() => {
                  setNavSection('cloud');
                  setMobileSidebarOpen(false);
                }}
              />

              <div className="space-y-1 border-t border-zinc-200 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    if (diskHandle && diskPermissionState === 'prompt') {
                      handleReconnectDiskPermission();
                    } else {
                      setNavSection('cloud');
                    }
                    setMobileSidebarOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FolderCheck
                      className={`h-3.5 w-3.5 shrink-0 ${
                        diskHandle
                          ? diskPermissionState === 'granted'
                            ? 'text-emerald-600'
                            : 'text-amber-600'
                          : 'text-zinc-500'
                      }`}
                    />
                    <span className="truncate">
                      {diskHandle
                        ? diskPermissionState === 'prompt'
                          ? `Reconectar: ${diskHandle.name}`
                          : `Disco: ${diskHandle.name}`
                        : 'Carpeta fija en PC'}
                    </span>
                  </span>
                  {isSyncingDisk && <RefreshCw className="h-3 w-3 shrink-0 animate-spin text-zinc-400" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleExportBackupZip();
                    setMobileSidebarOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                >
                  <Archive className="h-3.5 w-3.5 text-zinc-500" />
                  <span>Exportar respaldo .zip</span>
                </button>

                <a
                  href="https://www.ilovepdf.com/es"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileSidebarOpen(false)}
                  title="Unir, dividir, comprimir o convertir PDFs en iLovePDF"
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    <Wrench className="h-3.5 w-3.5 text-rose-600" />
                    <span>Herramientas PDF</span>
                  </span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-zinc-400" />
                </a>

                <PWAInstallButton
                  variant="sidebar"
                  onAfterClick={() => setMobileSidebarOpen(false)}
                />

                <button
                  type="button"
                  onClick={() => {
                    setThemeModalOpen(true);
                    setMobileSidebarOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    <Palette className="h-3.5 w-3.5 text-blue-600" />
                    <span>Colores de tu vista</span>
                  </span>
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/10"
                    style={{ backgroundColor: resolveAccentHex(userTheme) }}
                  />
                </button>

                {!guideVisible && (
                  <button
                    type="button"
                    onClick={() => {
                      handleToggleGuide(true);
                      setMobileSidebarOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    Ver guía rápida
                  </button>
                )}
              </div>
            </div>
          </aside>

          {/* Main Library Viewport */}
          <main
            className="relative flex-1 min-w-0 p-4 sm:p-6 lg:p-8"
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) {
                e.preventDefault();
                setIsDraggingFiles(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setIsDraggingFiles(false);
                setDropTargetFolderId(null);
                setDropTargetFileId(null);
              }
            }}
            onDrop={async (e) => {
              if (!e.dataTransfer.types.includes('Files')) return;
              e.preventDefault();
              setIsDraggingFiles(false);
              setDropTargetFolderId(null);
              setDropTargetFileId(null);

              const items = e.dataTransfer.items ? Array.from(e.dataTransfer.items) : [];
              const entries = items
                .map((item) =>
                  typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null
                )
                .filter((entry): entry is FileSystemEntry => entry !== null);

              const hasDirectory = entries.some((entry) => entry.isDirectory);
              if (hasDirectory) {
                const collected: { file: File; relativePath: string }[] = [];
                for (const entry of entries) {
                  const found = await traverseEntry(entry, '');
                  collected.push(...found);
                }
                await importEntriesWithSubfolders(collected, selectedFolderId);
              } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                handleAddLocalFiles(e.dataTransfer.files);
              }
            }}
          >
            {isDraggingFiles && (
              <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-blue-600/10 backdrop-blur-[1px]">
                <div className="rounded-xl border-2 border-dashed border-blue-600 bg-white px-8 py-6 text-center shadow-lg">
                  <Upload className="mx-auto h-7 w-7 text-blue-600" />
                  <p className="mt-2 text-sm font-semibold text-zinc-900">
                    Suelta aquí tus archivos para agregarlos
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Destino: {activeFolder ? activeFolder.name : activeFolders[0]?.name || 'Biblioteca'}
                  </p>
                </div>
              </div>
            )}

            <div className="mx-auto max-w-5xl space-y-6">
              {libraryScope === 'trash' ? (
                <TrashView
                  trashedFolders={trashedFolders}
                  trashedFiles={trashedFiles}
                  allFolders={folders}
                  onRestoreFolder={handleRestoreFolderFromTrash}
                  onRestoreFile={handleRestoreFileFromTrash}
                  onPermanentDeleteFolder={handlePermanentDeleteFolder}
                  onPermanentDeleteFile={handlePermanentDeleteFile}
                  onEmptyTrash={handleEmptyTrash}
                />
              ) : (
                <>
              {/* Beginner-Friendly Quick Guide (Dismissible, Non-Intrusive) */}
              {guideVisible && (
                <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-900">
                        Cómo usar tu biblioteca en 3 pasos sencillos
                      </h2>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Cada persona administra sus propios archivos sin gastar espacio de otros.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleGuide(false)}
                      className="whitespace-nowrap shrink-0 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                    >
                      Ocultar guía
                    </button>
                  </div>
                  <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-zinc-100 pt-3.5 md:grid-cols-3">
                    <div>
                      <p className="text-xs font-semibold text-zinc-900">
                        1. Arrastra o sube tus archivos
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">
                        Suelta documentos en cualquier carpeta, importa una carpeta completa desde tu
                        computadora o crea una nota rápida.
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-zinc-900">
                        2. Anota recordatorios con fecha y hora
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">
                        Describe qué contienen tus carpetas personales y programa alertas para no
                        olvidar tus pendientes.
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-zinc-900">
                        3. Elige local o copia automática
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">
                        Mantén carpetas privadas en tu equipo o activa tu propia cuenta de Google
                        Drive o Dropbox cuando lo necesites.
                      </p>
                    </div>
                  </div>
                </section>
              )}

              {/* Top Workspace Toolbar: Quick Search + Actions */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-xl">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={inlineQuery}
                    onChange={(e) => setInlineQuery(e.target.value)}
                    placeholder="Buscar archivos, notas o etiquetas..."
                    className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-9 pr-28 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setQuickSearchOpen(true)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-600 hover:bg-zinc-100"
                  >
                    Búsqueda ⌘K
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerImportFolderTo(selectedFolderId)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <FolderInput className="h-3.5 w-3.5" />
                    Importar carpeta
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewNoteModalOpen(true)}
                    disabled={activeFolders.length === 0}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Nueva nota
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplateModalOpen(true)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Plantilla
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchFolderModalOpen(true)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <FolderSync className="h-3.5 w-3.5" />
                    Varias carpetas
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewFolderModal(selectedFolderId)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    {activeFolder ? 'Nueva subcarpeta' : 'Nueva carpeta'}
                  </button>
                  <a
                    href="https://www.ilovepdf.com/es"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir herramientas para trabajar con PDFs (iLovePDF)"
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100/80"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Herramientas PDF
                    <ExternalLink className="h-3 w-3 opacity-75" />
                  </a>
                  <PWAInstallButton variant="topbar" />
                </div>
              </div>

              {diskHandle && diskPermissionState === 'prompt' && (
                <div className="flex flex-col items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs sm:flex-row sm:items-center">
                  <span className="text-amber-900">
                    Tu carpeta local <strong>{diskHandle.name}</strong> está vinculada, pero Chrome
                    pide confirmar el permiso en esta sesión para seguir sincronizando cambios.
                  </span>
                  <button
                    type="button"
                    onClick={handleReconnectDiskPermission}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 font-medium text-white hover:bg-amber-800"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reconectar carpeta local
                  </button>
                </div>
              )}

              {/* Breadcrumbs & Folder Context Header */}
              <div className="rounded-xl border border-zinc-200 bg-white p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1 text-xs text-zinc-500">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFolderId(null);
                          setLibraryScope('all');
                        }}
                        className="hover:text-zinc-900"
                      >
                        Biblioteca
                      </button>
                      {breadcrumbs.map((crumb) => (
                        <span key={crumb.id} className="inline-flex items-center gap-1">
                          <ChevronRight className="h-3 w-3 text-zinc-400" />
                          <button
                            type="button"
                            onClick={() => setSelectedFolderId(crumb.id)}
                            className="font-medium text-zinc-700 hover:text-zinc-900"
                          >
                            {crumb.name}
                          </button>
                        </span>
                      ))}
                    </div>

                    {activeFolder && renamingFolderId === activeFolder.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={renameFolderDraft}
                          onChange={(e) => setRenameFolderDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveInlineFolderRename(activeFolder);
                            if (e.key === 'Escape') setRenamingFolderId(null);
                          }}
                          autoFocus
                          className="w-full max-w-sm rounded-lg border border-blue-600 px-2.5 py-1 text-lg font-semibold text-zinc-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveInlineFolderRename(activeFolder)}
                          className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Guardar
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
                          {activeFolder
                            ? activeFolder.name
                            : libraryScope === 'local-only'
                              ? 'Archivos guardados solo en este equipo'
                              : libraryScope === 'cloud-synced'
                                ? 'Archivos con respaldo en la nube'
                                : libraryScope === 'with-reminders'
                                  ? 'Carpetas con recordatorios pendientes'
                                  : 'Toda la biblioteca'}
                        </h1>
                        {activeFolder && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingFolderId(activeFolder.id);
                              setRenameFolderDraft(activeFolder.name);
                            }}
                            title="Renombrar carpeta"
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {activeFolder ? (
                      <p className="max-w-2xl text-sm leading-relaxed text-zinc-600">
                        {activeFolder.purposeNote ||
                          'Sin descripción anotada todavía. Edita esta carpeta para describir de qué tratan estos archivos.'}
                      </p>
                    ) : (
                      <p className="text-sm text-zinc-600">
                        Explora carpetas locales y sincronizadas, o elige una carpeta a la
                        izquierda para organizar archivos y anotar recordatorios.
                      </p>
                    )}

                    {activeFolder && activeFolder.tags.length > 0 && (
                      <p className="pt-1 text-xs text-zinc-500">
                        Etiquetas:{' '}
                        <span className="text-zinc-700">
                          {activeFolder.tags
                            .map((id) => tagMap.get(id)?.name)
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </p>
                    )}
                  </div>

                  {activeFolder && (
                    <div className="flex flex-col items-start gap-2 sm:items-end shrink-0">
                      <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1">
                        <button
                          type="button"
                          onClick={() => handleToggleFolderSyncMode(activeFolder, 'local')}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            activeFolder.syncMode === 'local'
                              ? 'bg-white text-zinc-900 shadow-xs'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          <HardDrive className="h-3 w-3" />
                          Solo en este equipo
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFolderSyncMode(activeFolder, 'auto-cloud')}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            activeFolder.syncMode === 'auto-cloud'
                              ? 'bg-white text-zinc-900 shadow-xs'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          <Cloud className="h-3 w-3" />
                          Copia automática en nube
                        </button>
                      </div>

                      <p className="text-[11px] text-zinc-500">
                        {activeFolder.syncMode === 'local'
                          ? 'Todo lo que guardes aquí permanece únicamente en este navegador.'
                          : !googleNeedsAuth || dropboxStatus?.connected
                            ? 'Los archivos nuevos se suben automáticamente a tu nube conectada.'
                            : 'Modo automático activo · '}
                        {activeFolder.syncMode === 'auto-cloud' &&
                          googleNeedsAuth &&
                          !dropboxStatus?.connected && (
                            <button
                              type="button"
                              onClick={() => setNavSection('cloud')}
                              className="font-medium text-blue-600 hover:underline"
                            >
                              Conecta Drive o Dropbox para empezar
                            </button>
                          )}
                      </p>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleTogglePinFolder(activeFolder)}
                          title={
                            activeFolder.isPinned
                              ? 'Quitar de Favoritas'
                              : 'Fijar carpeta en Favoritas'
                          }
                          className={`rounded-md border p-1.5 ${
                            activeFolder.isPinned
                              ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                              : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                          }`}
                        >
                          {activeFolder.isPinned ? (
                            <PinOff className="h-3.5 w-3.5" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReminder(null);
                            setReminderModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                        >
                          <Bell className="h-3.5 w-3.5 text-amber-600" />
                          Anotar recordatorio
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolder(activeFolder);
                            setFolderModalOpen(true);
                          }}
                          className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-50"
                          title="Configurar carpeta"
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDeleteFolder(activeFolder)}
                          className="rounded-md border border-zinc-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Mover carpeta a papelera"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Contextual Working Strip right inside the active folder */}
                {activeFolder && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3.5">
                    <span className="mr-1 text-xs font-medium text-zinc-500">
                      Agregar en esta carpeta:
                    </span>
                    <button
                      type="button"
                      onClick={() => triggerUploadFilesTo(activeFolder.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Subir archivos aquí
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerImportFolderTo(activeFolder.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <FolderInput className="h-3.5 w-3.5" />
                      Subir carpeta aquí
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewFolderModal(activeFolder.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      Subcarpeta
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchFolderModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <FolderSync className="h-3.5 w-3.5" />
                      Varias subcarpetas
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewNoteModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Nueva nota
                    </button>
                    {displayedFiles.some((f) => !f.parentFileId) && (
                      <button
                        type="button"
                        onClick={() => {
                          setOrganizePreselectedIds(checkedFileIds);
                          setOrganizeModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        <FolderOutput className="h-3.5 w-3.5 text-blue-600" />
                        Encarpetar archivos
                      </button>
                    )}
                  </div>
                )}

                {/* Folder Reminders Strip */}
                {activeFolder && (
                  <div className="mt-5 border-t border-zinc-100 pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-semibold text-zinc-800">
                        Recordatorios anotados en esta carpeta ({activeFolderReminders.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReminder(null);
                          setReminderModalOpen(true);
                        }}
                        className="text-xs font-medium text-blue-600 hover:underline"
                      >
                        + Añadir fecha y hora
                      </button>
                    </div>

                    {activeFolderReminders.length === 0 ? (
                      <p className="mt-2 text-xs text-zinc-500">
                        No hay recordatorios programados. Añade uno para recordar qué archivos
                        guardaste aquí y cuándo revisarlos.
                      </p>
                    ) : (
                      <div className="mt-2.5 divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-zinc-50/50">
                        {activeFolderReminders.map((rem) => {
                          const st = getReminderStatus(rem);
                          return (
                            <div
                              key={rem.id}
                              className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={rem.completed}
                                  onChange={() => handleToggleReminderComplete(rem)}
                                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-zinc-300 text-blue-600"
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`text-xs font-medium ${
                                        rem.completed
                                          ? 'line-through text-zinc-400'
                                          : 'text-zinc-900'
                                      }`}
                                    >
                                      {rem.title}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                        st.status === 'overdue'
                                          ? 'text-rose-700'
                                          : st.status === 'soon'
                                            ? 'text-amber-700'
                                            : st.status === 'completed'
                                              ? 'text-emerald-700'
                                              : 'text-zinc-500'
                                      }`}
                                    >
                                      {st.status === 'overdue' && (
                                        <AlertCircle className="h-3 w-3" />
                                      )}
                                      {st.status === 'soon' && <Clock className="h-3 w-3" />}
                                      {st.label}
                                    </span>
                                  </div>
                                  {rem.note && (
                                    <p className="mt-0.5 text-xs text-zinc-600">{rem.note}</p>
                                  )}
                                  <p className="mt-0.5 text-[11px] text-zinc-500">
                                    Recordar:{' '}
                                    <span className="font-mono tabular-nums text-zinc-800">
                                      {formatExactDateTime(rem.dueAt)}
                                    </span>{' '}
                                    · Anotado:{' '}
                                    <span className="font-mono tabular-nums">
                                      {formatExactDateTime(rem.createdAt)}
                                    </span>
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1 pl-6 sm:pl-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingReminder(rem);
                                    setReminderModalOpen(true);
                                  }}
                                  className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900"
                                  title="Editar"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRequestDeleteReminder(rem)}
                                  className="rounded p-1 text-rose-600 hover:bg-rose-100/70"
                                  title="Eliminar"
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
                )}
              </div>

              {/* Subfolders row if any (supports direct drag-and-drop & 1-click upload) */}
              {subfolders.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-600">
                    Subcarpetas ({subfolders.length}) · Suelta archivos encima para guardarlos dentro
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {subfolders.map((sub) => {
                      const subFileCount = activeFiles.filter(
                        (f) => f.folderId === sub.id && !f.parentFileId
                      ).length;
                      const isSubDrop = dropTargetFolderId === sub.id;
                      return (
                        <div
                          key={sub.id}
                          onDragOver={(e) => {
                            if (e.dataTransfer.types.includes('Files')) {
                              e.preventDefault();
                              e.stopPropagation();
                              if (dropTargetFolderId !== sub.id) {
                                setDropTargetFolderId(sub.id);
                              }
                            }
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                              setDropTargetFolderId((prev) => (prev === sub.id ? null : prev));
                            }
                          }}
                          onDrop={(e) => {
                            if (e.dataTransfer.types.includes('Files')) {
                              handleDropExternalOntoFolder(e, sub.id);
                            }
                          }}
                          className={`group flex items-center justify-between gap-2 rounded-xl border p-3.5 transition-colors ${
                            isSubDrop
                              ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/30'
                              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedFolderId(sub.id)}
                            className="flex min-w-0 flex-1 items-start gap-3 text-left"
                          >
                            <Folder className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-zinc-900">{sub.name}</p>
                              <p className="mt-0.5 truncate text-xs text-zinc-500">
                                <span className="font-mono tabular-nums">{subFileCount}</span>{' '}
                                {subFileCount === 1 ? 'archivo' : 'archivos'} ·{' '}
                                {sub.syncMode === 'auto-cloud' ? 'Nube automática' : 'Solo local'}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerUploadFilesTo(sub.id)}
                            title={`Subir archivo dentro de ${sub.name}`}
                            className="shrink-0 rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                          >
                            <Upload className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Active tag filters, bulk bar & view mode controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                  <span className="font-mono tabular-nums font-medium text-zinc-900">
                    {displayedFiles.length}{' '}
                    {displayedFiles.length === 1 ? 'archivo' : 'archivos'}
                  </span>
                  {selectedTagFilters.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        Filtrado por:{' '}
                        {selectedTagFilters
                          .map((id) => tagMap.get(id)?.name)
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedTagFilters([])}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        Quitar filtro
                      </button>
                    </>
                  )}
                  {fileTypeFilter !== 'all' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setFileTypeFilter('all')}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        Mostrar todos los tipos
                      </button>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={fileTypeFilter}
                    onChange={(e) => setFileTypeFilter(e.target.value as FileCategory | 'all')}
                    aria-label="Filtrar por tipo de archivo"
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-blue-600 focus:outline-none"
                  >
                    {FILE_CATEGORY_FILTERS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                    aria-label="Ordenar archivos"
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="manual">Orden personalizado</option>
                    <option value="recent">Más recientes</option>
                    <option value="name">Nombre (A–Z)</option>
                    <option value="size">Mayor tamaño</option>
                  </select>

                  <div className="flex items-center gap-1 rounded-lg bg-zinc-200/70 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                        viewMode === 'list' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                      Lista
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                        viewMode === 'grid' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      Cuadrícula
                    </button>
                  </div>
                </div>
              </div>

              {checkedFileIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs">
                  <span className="font-mono font-medium tabular-nums text-blue-900">
                    {checkedFileIds.length} archivo(s) seleccionado(s)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleBulkMoveToFolder(e.target.value);
                          e.target.value = '';
                        }
                      }}
                      className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800"
                    >
                      <option value="" disabled>
                        Mover a carpeta...
                      </option>
                      {activeFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {getFolderPathChain(f.id, folderMap)
                            .map((p) => p.name)
                            .join(' / ')}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setOrganizePreselectedIds(checkedFileIds);
                        setOrganizeModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 font-medium text-blue-800 hover:bg-blue-50"
                    >
                      <FolderOutput className="h-3 w-3" />
                      En carpeta propia
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkTagModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-50"
                    >
                      <Tag className="h-3 w-3" />
                      Etiquetar
                    </button>
                    <button
                      type="button"
                      disabled={isSyncingBatch}
                      onClick={handleBulkUploadCloud}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                    >
                      <CloudUpload className="h-3 w-3" />
                      {isSyncingBatch ? 'Subiendo...' : 'A nube'}
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkDownloadZip}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-50"
                    >
                      <Download className="h-3 w-3" />
                      Descargar .zip
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkDeleteChecked}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      A papelera
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckedFileIds([])}
                      className="rounded-md px-2 py-1 text-zinc-600 hover:text-zinc-900"
                    >
                      Deseleccionar
                    </button>
                  </div>
                </div>
              )}

              {/* Files Empty State / Data Table / Grid */}
              {displayedFiles.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
                  <Upload className="mx-auto h-7 w-7 text-zinc-400" />
                  <p className="mt-3 text-sm font-medium text-zinc-900">
                    No hay archivos que coincidan en esta vista
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Arrastra archivos o carpetas completas aquí, súbelos desde tu equipo o ajusta los
                    filtros de búsqueda.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => triggerUploadFilesTo(selectedFolderId)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Subir archivos
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerImportFolderTo(selectedFolderId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <FolderInput className="h-3.5 w-3.5" />
                      Importar carpeta
                    </button>
                    {(inlineQuery || selectedTagFilters.length > 0 || fileTypeFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setInlineQuery('');
                          setSelectedTagFilters([]);
                          setFileTypeFilter('all');
                        }}
                        className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        Restablecer filtros
                      </button>
                    )}
                  </div>
                </div>
              ) : viewMode === 'list' ? (
                <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                      <tr>
                        <th className="w-14 px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label="Seleccionar todos los archivos"
                            checked={
                              displayedFiles.length > 0 &&
                              displayedFiles.every((f) => checkedFileIds.includes(f.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setCheckedFileIds(displayedFiles.map((f) => f.id));
                              } else {
                                setCheckedFileIds([]);
                              }
                            }}
                            className="h-4 w-4 cursor-pointer rounded border-zinc-300 text-blue-600"
                          />
                        </th>
                        <th className="px-3 py-2.5">Archivo</th>
                        <th className="hidden px-4 py-2.5 md:table-cell">Etiquetas</th>
                        <th className="px-4 py-2.5">Almacenamiento</th>
                        <th className="hidden px-4 py-2.5 text-right sm:table-cell">Tamaño</th>
                        <th className="hidden px-4 py-2.5 text-right lg:table-cell">
                          Actualizado
                        </th>
                        <th className="px-4 py-2.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {displayedFiles.map((file, index) => {
                        const folder = folderMap.get(file.folderId);
                        const fileTagNames = file.tags
                          .map((id) => tagMap.get(id)?.name)
                          .filter(Boolean);
                        const driveSynced = file.syncStatus.googleDrive?.status === 'synced';
                        const dropboxSynced = file.syncStatus.dropbox?.status === 'synced';
                        const isSyncing =
                          file.syncStatus.googleDrive?.status === 'syncing' ||
                          file.syncStatus.dropbox?.status === 'syncing';
                        const isChecked = checkedFileIds.includes(file.id);
                        const isRenaming = renamingFileId === file.id;

                        const attachmentCount = (attachmentsByParentId.get(file.id) || []).length;
                        const parentDoc = file.parentFileId ? fileMap.get(file.parentFileId) : undefined;
                        const isFileDropHover = dropTargetFileId === file.id;
                        const detected = detectFileType(file.name, file.mimeType);

                        return (
                          <tr
                            key={file.id}
                            draggable={!isRenaming}
                            onDragStart={(e) => {
                              setDraggedFileId(file.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragOver={(e) => {
                              if (draggedFileId && draggedFileId !== file.id) {
                                e.preventDefault();
                              } else if (!draggedFileId && e.dataTransfer.types.includes('Files')) {
                                e.preventDefault();
                                e.stopPropagation();
                                if (dropTargetFileId !== file.id) {
                                  setDropTargetFileId(file.id);
                                }
                              }
                            }}
                            onDragLeave={(e) => {
                              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                setDropTargetFileId((prev) => (prev === file.id ? null : prev));
                              }
                            }}
                            onDrop={(e) => {
                              if (draggedFileId) {
                                e.preventDefault();
                                e.stopPropagation();
                                handleDropReorderFile(draggedFileId, file.id);
                                setDraggedFileId(null);
                              } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                                e.preventDefault();
                                e.stopPropagation();
                                setDropTargetFileId(null);
                                setIsDraggingFiles(false);
                                handleAttachFilesToFile(file, e.dataTransfer.files);
                              }
                            }}
                            onDragEnd={() => {
                              setDraggedFileId(null);
                              setDropTargetFileId(null);
                            }}
                            onClick={() => {
                              if (!isRenaming) setSelectedFileId(file.id);
                            }}
                            className={`cursor-pointer transition-colors hover:bg-zinc-50 ${
                              isFileDropHover
                                ? 'bg-blue-50 ring-2 ring-inset ring-blue-500'
                                : selectedFileId === file.id
                                  ? 'bg-blue-50/40'
                                  : isChecked
                                    ? 'bg-zinc-50/80'
                                    : ''
                            }`}
                          >
                            <td
                              className="w-14 px-3 py-2.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-1.5">
                                <GripVertical
                                  className="hidden h-3.5 w-3.5 cursor-grab text-zinc-300 sm:inline-block"
                                  aria-hidden="true"
                                />
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleCheckFile(file.id)}
                                  aria-label={`Seleccionar ${file.name}`}
                                  className="h-4 w-4 cursor-pointer rounded border-zinc-300 text-blue-600"
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FileTypeBadge fileName={file.name} mimeType={file.mimeType} size="md" />
                                <div className="min-w-0 flex-1">
                                  {isRenaming ? (
                                    <input
                                      type="text"
                                      value={renameFileDraft}
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) => setRenameFileDraft(e.target.value)}
                                      onBlur={() => handleSaveInlineFileRename(file)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleSaveInlineFileRename(file);
                                        if (e.key === 'Escape') setRenamingFileId(null);
                                      }}
                                      autoFocus
                                      className="w-full rounded border border-blue-600 px-2 py-0.5 text-sm font-medium text-zinc-900 focus:outline-none"
                                    />
                                  ) : (
                                    <p className="truncate font-medium text-zinc-900">{file.name}</p>
                                  )}
                                  <p className="truncate text-xs text-zinc-500">
                                    <span
                                      className={`${detected.cssClass} font-medium`}
                                      style={{ color: 'var(--ft-fg)' }}
                                    >
                                      {detected.label}
                                    </span>
                                    {(attachmentCount > 0 || parentDoc || (!selectedFolderId && folder)) &&
                                      ` · ${[
                                        !selectedFolderId && folder ? folder.name : null,
                                        parentDoc ? `Adjunto en ${parentDoc.name}` : null,
                                        attachmentCount > 0
                                          ? `${attachmentCount} ${attachmentCount === 1 ? 'adjunto' : 'adjuntos'}`
                                          : null,
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}`}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="hidden px-4 py-2.5 text-xs text-zinc-500 md:table-cell">
                              {fileTagNames.length > 0 ? fileTagNames.join(' · ') : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-xs">
                              {isSyncing ? (
                                <span className="text-blue-600 font-medium">Sincronizando...</span>
                              ) : driveSynced || dropboxSynced ? (
                                <span className="text-emerald-700 font-medium">
                                  {[
                                    'Local',
                                    driveSynced ? 'Google Drive' : null,
                                    dropboxSynced ? 'Dropbox' : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              ) : (
                                <span className="text-zinc-600">
                                  {folder?.syncMode === 'auto-cloud'
                                    ? 'Local (pendiente nube)'
                                    : 'Solo local'}
                                </span>
                              )}
                            </td>
                            <td className="hidden px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-600 sm:table-cell">
                              {formatBytes(file.size)}
                            </td>
                            <td className="hidden px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-500 lg:table-cell">
                              {formatShortDateTime(file.updatedAt)}
                            </td>
                            <td
                              className="px-4 py-2.5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-0.5">
                                {displayedFiles.length > 1 && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={index === 0}
                                      onClick={() => handleMoveFileOrder(file.id, 'up')}
                                      title="Mover arriba"
                                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-25"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={index === displayedFiles.length - 1}
                                      onClick={() => handleMoveFileOrder(file.id, 'down')}
                                      title="Mover abajo"
                                      className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-25"
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                                {!file.parentFileId && (
                                  <button
                                    type="button"
                                    onClick={() => triggerAttachToFile(file.id)}
                                    title="Adjuntar archivo a esta nota o documento"
                                    className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-blue-600"
                                  >
                                    <Paperclip className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenamingFileId(file.id);
                                    setRenameFileDraft(file.name);
                                  }}
                                  title="Renombrar archivo"
                                  className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                {file.blob && !driveSynced && !googleNeedsAuth && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      syncFileToProvider(file, 'google-drive').catch((err) =>
                                        showToast((err as Error).message, 'error')
                                      )
                                    }
                                    title="Subir a Google Drive"
                                    className="rounded p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-blue-600"
                                  >
                                    <CloudUpload className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRequestDeleteFile(file)}
                                  title="Mover a papelera"
                                  className="rounded p-1.5 text-zinc-500 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {displayedFiles.map((file, index) => {
                    const folder = folderMap.get(file.folderId);
                    const fileTagNames = file.tags
                      .map((id) => tagMap.get(id)?.name)
                      .filter(Boolean);
                    const driveSynced = file.syncStatus.googleDrive?.status === 'synced';
                    const dropboxSynced = file.syncStatus.dropbox?.status === 'synced';
                    const isRenaming = renamingFileId === file.id;
                    const attachmentCount = (attachmentsByParentId.get(file.id) || []).length;
                    const isFileDropHover = dropTargetFileId === file.id;
                    const detected = detectFileType(file.name, file.mimeType);

                    return (
                      <div
                        key={file.id}
                        draggable={!isRenaming}
                        onDragStart={(e) => {
                          setDraggedFileId(file.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          if (draggedFileId && draggedFileId !== file.id) {
                            e.preventDefault();
                          } else if (!draggedFileId && e.dataTransfer.types.includes('Files')) {
                            e.preventDefault();
                            e.stopPropagation();
                            if (dropTargetFileId !== file.id) {
                              setDropTargetFileId(file.id);
                            }
                          }
                        }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                            setDropTargetFileId((prev) => (prev === file.id ? null : prev));
                          }
                        }}
                        onDrop={(e) => {
                          if (draggedFileId) {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDropReorderFile(draggedFileId, file.id);
                            setDraggedFileId(null);
                          } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                            e.preventDefault();
                            e.stopPropagation();
                            setDropTargetFileId(null);
                            setIsDraggingFiles(false);
                            handleAttachFilesToFile(file, e.dataTransfer.files);
                          }
                        }}
                        onDragEnd={() => {
                          setDraggedFileId(null);
                          setDropTargetFileId(null);
                        }}
                        onClick={() => {
                          if (!isRenaming) setSelectedFileId(file.id);
                        }}
                        style={{
                          borderTopColor:
                            isFileDropHover || selectedFileId === file.id
                              ? undefined
                              : 'var(--ft-fg)',
                        }}
                        className={`${detected.cssClass} cursor-pointer rounded-xl border border-t-2 bg-white p-4 transition-colors hover:border-zinc-300 ${
                          isFileDropHover
                            ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/30'
                            : selectedFileId === file.id
                              ? 'border-blue-600 ring-1 ring-blue-600/20'
                              : 'border-zinc-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <FileTypeBadge fileName={file.name} mimeType={file.mimeType} size="md" />
                            {isRenaming ? (
                              <input
                                type="text"
                                value={renameFileDraft}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setRenameFileDraft(e.target.value)}
                                onBlur={() => handleSaveInlineFileRename(file)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveInlineFileRename(file);
                                  if (e.key === 'Escape') setRenamingFileId(null);
                                }}
                                autoFocus
                                className="w-full rounded border border-blue-600 px-2 py-0.5 text-sm font-medium text-zinc-900 focus:outline-none"
                              />
                            ) : (
                              <h3 className="truncate text-sm font-medium text-zinc-900">
                                {file.name}
                              </h3>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500">
                            {formatBytes(file.size)}
                          </span>
                        </div>

                        <p className="mt-2 line-clamp-2 text-xs text-zinc-500">
                          {file.notes || file.textPreview || folder?.name || 'Archivo local'}
                        </p>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
                            <span
                              className={`${detected.cssClass} font-medium`}
                              style={{ color: 'var(--ft-fg)' }}
                            >
                              {detected.label}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {driveSynced || dropboxSynced ? 'Local y Nube' : 'Solo local'}
                            </span>
                            {attachmentCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-zinc-700">
                                  {attachmentCount} {attachmentCount === 1 ? 'adjunto' : 'adjuntos'}
                                </span>
                              </>
                            )}
                            {fileTagNames.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{fileTagNames.join(' · ')}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatShortDateTime(file.updatedAt)}
                            </span>
                          </div>
                          <div
                            className="flex shrink-0 items-center gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {displayedFiles.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => handleMoveFileOrder(file.id, 'up')}
                                  title="Mover antes"
                                  className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-25"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === displayedFiles.length - 1}
                                  onClick={() => handleMoveFileOrder(file.id, 'down')}
                                  title="Mover después"
                                  className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-25"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                              </>
                            )}
                            {!file.parentFileId && (
                              <button
                                type="button"
                                onClick={() => triggerAttachToFile(file.id)}
                                title="Adjuntar archivo"
                                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-blue-600"
                              >
                                <Paperclip className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingFileId(file.id);
                                setRenameFileDraft(file.name);
                              }}
                              title="Renombrar"
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Inline drop zone at the bottom of the file list so user doesn't scroll up */}
              {displayedFiles.length > 0 && (
                <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-300 bg-white/80 px-4 py-3 text-xs sm:flex-row">
                  <span className="text-zinc-600">
                    Suelta archivos o carpetas aquí para guardarlos en{' '}
                    <strong className="text-zinc-900">
                      {activeFolder ? activeFolder.name : activeFolders[0]?.name || 'Biblioteca'}
                    </strong>
                    , o suéltalos sobre un archivo/nota para adjuntarlos dentro.
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => triggerUploadFilesTo(selectedFolderId)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-800 hover:bg-zinc-50"
                    >
                      <Upload className="h-3 w-3" />
                      Subir aquí
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerImportFolderTo(selectedFolderId)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <FolderInput className="h-3 w-3" />
                      Importar carpeta
                    </button>
                  </div>
                </div>
              )}

              {/* Sticky Bottom Working Library Dock */}
              <div className="sticky bottom-4 z-20 mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur-xs">
                <div className="min-w-0 text-xs text-zinc-600">
                  <span className="text-zinc-400">Trabajando en: </span>
                  <strong className="truncate text-zinc-900">
                    {activeFolder ? activeFolder.name : activeFolders[0]?.name || 'Biblioteca'}
                  </strong>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerUploadFilesTo(selectedFolderId)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Subir archivo
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerImportFolderTo(selectedFolderId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <FolderInput className="h-3.5 w-3.5" />
                    Carpeta
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewFolderModal(selectedFolderId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    {activeFolder ? 'Subcarpeta' : 'Nueva carpeta'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewNoteModalOpen(true)}
                    disabled={activeFolders.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Nota
                  </button>
                  {activeFolder && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReminder(null);
                        setReminderModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <Bell className="h-3.5 w-3.5 text-amber-600" />
                      Recordatorio
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setThemeModalOpen(true)}
                    title="Cambiar colores solo para tu vista"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    <Palette className="h-3.5 w-3.5 text-blue-600" />
                    Colores
                  </button>
                </div>
              </div>
                </>
              )}
            </div>
          </main>
        </div>
      )}

      {/* Modals & Drawers */}
      <FileInspectorDrawer
        file={selectedFile}
        parentFile={selectedFileParent}
        attachments={selectedFileAttachments}
        folder={selectedFile ? folderMap.get(selectedFile.folderId) : undefined}
        folders={activeFolders}
        tags={tags}
        driveConnected={!googleNeedsAuth}
        dropboxConnected={Boolean(dropboxStatus?.connected)}
        onClose={() => setSelectedFileId(null)}
        onSelectFile={(fileId) => setSelectedFileId(fileId)}
        onUpdateFile={handleUpdateFile}
        onRestoreVersion={handleRestoreFileVersion}
        onAttachFiles={handleAttachFilesToFile}
        onUploadToProvider={async (file, provider) => {
          try {
            await syncFileToProvider(file, provider);
            showToast(
              `"${file.name}" subido correctamente a ${
                provider === 'google-drive' ? 'Google Drive' : 'Dropbox'
              }.`,
              'success'
            );
          } catch (err) {
            showToast((err as Error).message, 'error');
          }
        }}
        onRequestDelete={handleRequestDeleteFile}
      />

      <QuickSearchModal
        open={quickSearchOpen}
        onClose={() => setQuickSearchOpen(false)}
        folders={activeFolders}
        files={activeFiles}
        reminders={activeReminders}
        tags={tags}
        initialTagIds={selectedTagFilters}
        onSelectFolder={(folderId) => {
          setSelectedFolderId(folderId);
          setLibraryScope('all');
          setNavSection('library');
        }}
        onSelectFile={(file) => {
          setSelectedFolderId(file.folderId);
          setLibraryScope('all');
          setSelectedFileId(file.id);
          setNavSection('library');
        }}
      />

      <FolderModal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        folders={activeFolders}
        tags={tags}
        editingFolder={editingFolder}
        defaultParentId={editingFolder ? editingFolder.parentId : folderModalParentId}
        defaultSyncMode={settings.defaultSyncMode}
        onSave={handleSaveFolder}
      />

      <FolderTemplateModal
        open={templateModalOpen}
        folders={activeFolders}
        defaultParentId={selectedFolderId}
        defaultSyncMode={settings.defaultSyncMode}
        onClose={() => setTemplateModalOpen(false)}
        onCreateFromTemplate={handleCreateFromTemplate}
      />

      <BatchFolderModal
        open={batchFolderModalOpen}
        folders={activeFolders}
        defaultParentId={selectedFolderId}
        defaultSyncMode={settings.defaultSyncMode}
        onClose={() => setBatchFolderModalOpen(false)}
        onCreateBatch={handleCreateBatchFolders}
      />

      <OrganizeFilesIntoFoldersModal
        open={organizeModalOpen}
        files={displayedFiles}
        folders={activeFolders}
        preselectedFileIds={organizePreselectedIds}
        onClose={() => setOrganizeModalOpen(false)}
        onOrganize={handleOrganizeFilesIntoFolders}
      />

      <BulkTagModal
        open={bulkTagModalOpen}
        selectedCount={checkedFileIds.length}
        tags={tags}
        onClose={() => setBulkTagModalOpen(false)}
        onApplyTags={handleBulkApplyTags}
      />

      <DuplicateResolutionModal
        open={Boolean(duplicateQueue)}
        candidates={duplicateQueue?.candidates || []}
        currentIndex={duplicateQueue?.index || 0}
        folderName={
          duplicateQueue ? folderMap.get(duplicateQueue.targetFolderId)?.name || 'Carpeta' : ''
        }
        onResolve={handleResolveDuplicateQueue}
        onCancelAll={() => setDuplicateQueue(null)}
      />

      <ReminderModal
        open={reminderModalOpen}
        onClose={() => setReminderModalOpen(false)}
        folders={activeFolders}
        defaultFolderId={selectedFolderId || activeFolders[0]?.id || ''}
        editingReminder={editingReminder}
        onSave={handleSaveReminder}
      />

      <NewNoteModal
        open={newNoteModalOpen}
        onClose={() => setNewNoteModalOpen(false)}
        folders={activeFolders}
        defaultFolderId={selectedFolderId || activeFolders[0]?.id || ''}
        onCreateNote={handleCreateNote}
      />

      <ConfirmModal
        dialog={confirmDialog}
        busy={confirmBusy}
        onClose={() => {
          if (!confirmBusy) setConfirmDialog((prev) => ({ ...prev, open: false }));
        }}
      />

      <ThemeModal
        open={themeModalOpen}
        theme={userTheme}
        onChangeTheme={(next) => {
          setUserTheme(next);
          saveUserTheme(next);
          applyUserTheme(next);
        }}
        onClose={() => setThemeModalOpen(false)}
      />

      <OfflineIndicator pendingCloudCount={pendingSyncFiles.length} />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-lg border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.tone === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : toast.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-zinc-200 bg-white text-zinc-800'
          }`}
        >
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-0.5 opacity-60 hover:opacity-100"
            aria-label="Cerrar notificación"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
