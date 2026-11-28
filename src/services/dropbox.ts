export interface DropboxStatusResponse {
  configured: boolean;
  connected: boolean;
  account: {
    name: string;
    email: string;
  } | null;
  callbackUrl: string;
}

export interface DropboxEntry {
  '.tag': 'file' | 'folder';
  id: string;
  name: string;
  path_lower: string;
  path_display: string;
  size?: number;
  client_modified?: string;
}

export async function fetchDropboxStatus(): Promise<DropboxStatusResponse> {
  const res = await fetch('/api/dropbox/status', { credentials: 'include' });
  if (!res.ok) {
    throw new Error('No se pudo consultar el estado de Dropbox.');
  }
  return (await res.json()) as DropboxStatusResponse;
}

export async function startDropboxOAuth(): Promise<void> {
  const res = await fetch('/api/dropbox/auth-url', { credentials: 'include' });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'No se pudo iniciar la conexión con Dropbox.');
  }

  const authWindow = window.open(data.url, 'dropbox_oauth_popup', 'width=620,height=720');
  if (!authWindow) {
    throw new Error('El navegador bloqueó la ventana emergente. Habilita las ventanas emergentes para conectar Dropbox.');
  }
}

export async function disconnectDropbox(): Promise<void> {
  await fetch('/api/dropbox/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadFileToDropbox(
  blob: Blob,
  dropboxPath: string
): Promise<{ id: string; path_lower: string }> {
  const base64Content = await blobToBase64(blob);
  const res = await fetch('/api/dropbox/upload', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dropboxPath,
      base64Content,
    }),
  });
  const data = (await res.json()) as { id?: string; path_lower?: string; error_summary?: string; error?: string };
  if (!res.ok || !data.id || !data.path_lower) {
    throw new Error(data.error_summary || data.error || 'Error al subir archivo a Dropbox.');
  }
  return { id: data.id, path_lower: data.path_lower };
}

export async function listDropboxFiles(folderPath = ''): Promise<DropboxEntry[]> {
  const res = await fetch(`/api/dropbox/files?path=${encodeURIComponent(folderPath)}`, {
    credentials: 'include',
  });
  const data = (await res.json()) as { entries?: DropboxEntry[]; error_summary?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error_summary || data.error || 'Error al listar archivos de Dropbox.');
  }
  return data.entries || [];
}

export async function deleteDropboxFile(targetPath: string): Promise<void> {
  const res = await fetch('/api/dropbox/delete', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: targetPath }),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error_summary?: string; error?: string };
    throw new Error(data.error_summary || data.error || 'No se pudo eliminar el archivo de Dropbox.');
  }
}

export interface DropboxStorageQuota {
  used: number;
  allocated: number;
  remaining: number;
}

export async function fetchDropboxSpaceUsage(): Promise<DropboxStorageQuota> {
  const res = await fetch('/api/dropbox/space', { credentials: 'include' });
  const data = (await res.json()) as {
    used?: number;
    allocation?: { allocated?: number };
    error?: string;
    error_summary?: string;
  };
  if (!res.ok) {
    throw new Error(
      data.error_summary || data.error || 'No se pudo consultar el espacio en Dropbox.'
    );
  }
  const used = Number(data.used || 0);
  const allocated = Number(data.allocation?.allocated || 0);
  return {
    used,
    allocated,
    remaining: Math.max(0, allocated - used),
  };
}
