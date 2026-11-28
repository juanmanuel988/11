export type SyncMode = 'local' | 'auto-cloud';

export type CloudProvider = 'google-drive' | 'dropbox';

export type TagColor = 'slate' | 'cobalt' | 'emerald' | 'amber' | 'rose' | 'violet';

export type NavSection = 'library' | 'reminders' | 'tags' | 'cloud';

export interface CustomTag {
  id: string;
  name: string;
  color: TagColor;
  createdAt: string;
}

export interface FolderReminder {
  id: string;
  folderId: string;
  title: string;
  note: string;
  dueAt: string; // ISO string YYYY-MM-DDTHH:mm
  createdAt: string; // ISO string when annotated
  completed: boolean;
  completedAt?: string;
}

export interface FileVersion {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob?: Blob;
  textPreview?: string;
  contentHash?: string;
  savedAt: string;
  note?: string;
}

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  purposeNote: string;
  syncMode: SyncMode;
  cloudTargets: CloudProvider[];
  driveFolderId?: string;
  dropboxPath?: string;
  tags: string[];
  sortOrder?: number;
  isPinned?: boolean;
  deletedAt?: string;
  deletedWithFolderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderSyncState {
  status: 'idle' | 'syncing' | 'synced' | 'error';
  remoteId?: string;
  remotePath?: string;
  webViewLink?: string;
  syncedAt?: string;
  error?: string;
}

export interface LibraryFile {
  id: string;
  folderId: string;
  parentFileId?: string | null;
  name: string;
  mimeType: string;
  size: number;
  blob?: Blob;
  textPreview?: string;
  contentHash?: string;
  versions?: FileVersion[];
  tags: string[];
  notes: string;
  storageLocation: 'local' | 'synced' | 'cloud-only';
  syncStatus: {
    googleDrive?: ProviderSyncState;
    dropbox?: ProviderSyncState;
  };
  sortOrder?: number;
  deletedAt?: string;
  deletedWithFolderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LibrarySettings {
  id: 'default';
  defaultSyncMode: SyncMode;
  autoUploadDrive: boolean;
  autoUploadDropbox: boolean;
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  description: string;
  items?: string[];
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}
