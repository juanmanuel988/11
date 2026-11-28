import type {
  CustomTag,
  FolderItem,
  FolderReminder,
  LibraryFile,
  LibrarySettings,
} from '../types/library';

const DB_NAME = 'biblioarca_vault_db';
const DB_VERSION = 2;

type StoreName = 'folders' | 'reminders' | 'files' | 'tags' | 'settings' | 'meta';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('folders')) {
        db.createObjectStore('folders', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('reminders')) {
        db.createObjectStore('reminders', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('files')) {
        db.createObjectStore('files', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('tags')) {
        db.createObjectStore('tags', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return dbPromise;
}

async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: StoreName, item: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteFromStore(storeName: StoreName, key: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function makeTextBlob(content: string, type = 'text/plain;charset=utf-8'): Blob {
  return new Blob([content], { type });
}

function makeSvgBlob(title: string, subtitle: string, accent: string): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
    <rect width="800" height="520" fill="#fafafa"/>
    <rect x="40" y="40" width="720" height="440" rx="12" fill="#ffffff" stroke="#e4e4e7" stroke-width="2"/>
    <rect x="72" y="84" width="64" height="6" rx="3" fill="${accent}"/>
    <text x="72" y="138" font-family="sans-serif" font-size="30" font-weight="700" fill="#18181b">${title}</text>
    <text x="72" y="176" font-family="sans-serif" font-size="18" fill="#52525b">${subtitle}</text>
    <line x1="72" y1="220" x2="728" y2="220" stroke="#e4e4e7" stroke-width="1"/>
    <rect x="72" y="254" width="300" height="16" rx="4" fill="#f4f4f5"/>
    <rect x="72" y="286" width="540" height="16" rx="4" fill="#f4f4f5"/>
    <rect x="72" y="318" width="420" height="16" rx="4" fill="#f4f4f5"/>
    <text x="72" y="428" font-family="monospace" font-size="14" fill="#71717a">Nubeteca · Documento de referencia local</text>
  </svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

function addHoursIso(base: Date, hoursOffset: number): string {
  const copy = new Date(base.getTime() + hoursOffset * 3600 * 1000);
  return copy.toISOString();
}

function toDatetimeLocalMinute(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export async function ensureSeedLibrary(): Promise<void> {
  const existingFolders = await getAllFromStore<FolderItem>('folders');
  if (existingFolders.length > 0) return;

  const now = new Date();
  const createdBase = addHoursIso(now, -48);

  const tags: CustomTag[] = [
    { id: 'tag-impuestos', name: 'Impuestos', color: 'cobalt', createdAt: createdBase },
    { id: 'tag-urgente', name: 'Urgente', color: 'rose', createdAt: createdBase },
    { id: 'tag-salud', name: 'Salud', color: 'emerald', createdAt: createdBase },
    { id: 'tag-legal', name: 'Legal', color: 'amber', createdAt: createdBase },
    { id: 'tag-personal', name: 'Personal', color: 'violet', createdAt: createdBase },
    { id: 'tag-respaldo', name: 'Respaldo', color: 'slate', createdAt: createdBase },
  ];

  const folders: FolderItem[] = [
    {
      id: 'fld-fiscal',
      name: 'Declaración Anual y Facturas 2026',
      parentId: null,
      purposeNote:
        'Comprobantes CFDI, recibos deducibles de honorarios médicos y hoja de cálculo de ingresos mensuales para el contador.',
      syncMode: 'auto-cloud',
      cloudTargets: ['google-drive'],
      tags: ['tag-impuestos', 'tag-urgente'],
      createdAt: addHoursIso(now, -72),
      updatedAt: addHoursIso(now, -3),
    },
    {
      id: 'fld-salud',
      name: 'Documentos Médicos y Póliza',
      parentId: null,
      purposeNote:
        'Estudios de laboratorio anuales, carátula de seguro de gastos médicos mayores y recetas vigentes.',
      syncMode: 'local',
      cloudTargets: [],
      tags: ['tag-salud', 'tag-personal'],
      createdAt: addHoursIso(now, -120),
      updatedAt: addHoursIso(now, -12),
    },
    {
      id: 'fld-vivienda',
      name: 'Contratos de Vivienda y Garantías',
      parentId: null,
      purposeNote:
        'Contrato de arrendamiento firmado, recibos de depósito, inventario fotográfico de entrega y póliza de mantenimiento.',
      syncMode: 'auto-cloud',
      cloudTargets: ['google-drive', 'dropbox'],
      tags: ['tag-legal', 'tag-respaldo'],
      createdAt: addHoursIso(now, -200),
      updatedAt: addHoursIso(now, -24),
    },
    {
      id: 'fld-recuerdos',
      name: 'Bitácora de Viajes y Recuerdos',
      parentId: 'fld-salud',
      purposeNote:
        'Itinerarios, boletos confirmados y notas personales de viajes familiares para archivar en local.',
      syncMode: 'local',
      cloudTargets: [],
      tags: ['tag-personal'],
      createdAt: addHoursIso(now, -60),
      updatedAt: addHoursIso(now, -6),
    },
  ];

  const reminders: FolderReminder[] = [
    {
      id: 'rem-1',
      folderId: 'fld-fiscal',
      title: 'Enviar carpeta comprimida al contador',
      note: 'Verificar que estén las facturas de noviembre antes de exportar el resumen mensual y subir el respaldo a Google Drive.',
      dueAt: toDatetimeLocalMinute(new Date(now.getTime() + 4 * 3600 * 1000)),
      createdAt: addHoursIso(now, -18),
      completed: false,
    },
    {
      id: 'rem-2',
      folderId: 'fld-salud',
      title: 'Revisar vigencia de póliza médica anual',
      note: 'Aquí guardé los análisis clínicos de control y el número de contacto del asesor para renovación.',
      dueAt: toDatetimeLocalMinute(new Date(now.getTime() + 72 * 3600 * 1000)),
      createdAt: addHoursIso(now, -36),
      completed: false,
    },
    {
      id: 'rem-3',
      folderId: 'fld-vivienda',
      title: 'Confirmar prórroga de contrato de renta',
      note: 'Incluye anexos firmados y comprobante de transferencia del depósito inicial.',
      dueAt: toDatetimeLocalMinute(new Date(now.getTime() - 2 * 3600 * 1000)),
      createdAt: addHoursIso(now, -96),
      completed: false,
    },
  ];

  const csvContent =
    'Fecha,Concepto,Categoria,Monto_MXN,Deducible\n2026-11-04,Consulta Dental,Salud,1850.00,Si\n2026-11-12,Internet Fibra Optica,Servicios,699.00,Si\n2026-11-19,Papeleria y Archivo,Oficina,420.50,Si\n';
  const medicalNote =
    'Resumen de Estudios Anuales 2026\n==============================\n- Laboratorio Central: Química sanguínea completa (en rango normal).\n- Póliza GMM #49281-B: Cobertura nacional vigente hasta mayo 2027.\n- Recordatorio personal: Llevar copia impresa en la próxima cita semestral.\n';
  const contractNote =
    'Contrato de Arrendamiento Habitacional\n--------------------------------------\nVigencia: 12 meses.\nCláusula 4: Aviso de renovación con 30 días de anticipación.\nAnexos guardados en esta carpeta para consulta rápida.\n';
  const travelMarkdown =
    '# Itinerario Sierra Norte\n\n- **Salida**: Viernes 07:30 hrs.\n- **Hospedaje**: Cabaña Los Pinos (Reserva #8841).\n- **Archivos en esta carpeta**: Mapas offline y confirmación de hospedaje.\n';

  const csvBlob = makeTextBlob(csvContent, 'text/csv;charset=utf-8');
  const medBlob = makeTextBlob(medicalNote, 'text/plain;charset=utf-8');
  const contractBlob = makeTextBlob(contractNote, 'text/plain;charset=utf-8');
  const travelBlob = makeTextBlob(travelMarkdown, 'text/markdown;charset=utf-8');
  const invoiceImgBlob = makeSvgBlob(
    'Comprobante Fiscal #A-1042',
    'Servicios Profesionales · Noviembre 2026',
    '#2563EB'
  );
  const floorplanImgBlob = makeSvgBlob(
    'Inventario Fotográfico · Depto 4B',
    'Acta de entrega firmada y estado de instalaciones',
    '#D97706'
  );

  const files: LibraryFile[] = [
    {
      id: 'file-1',
      folderId: 'fld-fiscal',
      name: 'Relacion_Gastos_Deducibles_Nov2026.csv',
      mimeType: 'text/csv',
      size: csvBlob.size,
      blob: csvBlob,
      textPreview: csvContent,
      tags: ['tag-impuestos', 'tag-urgente'],
      notes: 'Hoja principal para cierre mensual.',
      storageLocation: 'local',
      syncStatus: {},
      createdAt: addHoursIso(now, -20),
      updatedAt: addHoursIso(now, -3),
    },
    {
      id: 'file-2',
      folderId: 'fld-fiscal',
      name: 'Comprobante_Honorarios_A1042.svg',
      mimeType: 'image/svg+xml',
      size: invoiceImgBlob.size,
      blob: invoiceImgBlob,
      tags: ['tag-impuestos', 'tag-respaldo'],
      notes: 'Representación gráfica de factura verificada.',
      storageLocation: 'local',
      syncStatus: {},
      createdAt: addHoursIso(now, -16),
      updatedAt: addHoursIso(now, -16),
    },
    {
      id: 'file-3',
      folderId: 'fld-salud',
      name: 'Resumen_Estudios_y_Poliza_2026.txt',
      mimeType: 'text/plain',
      size: medBlob.size,
      blob: medBlob,
      textPreview: medicalNote,
      tags: ['tag-salud', 'tag-personal'],
      notes: 'Datos clave de cobertura médica.',
      storageLocation: 'local',
      syncStatus: {},
      createdAt: addHoursIso(now, -40),
      updatedAt: addHoursIso(now, -12),
    },
    {
      id: 'file-4',
      folderId: 'fld-vivienda',
      name: 'Notas_Contrato_Arrendamiento.txt',
      mimeType: 'text/plain',
      size: contractBlob.size,
      blob: contractBlob,
      textPreview: contractNote,
      tags: ['tag-legal', 'tag-urgente'],
      notes: 'Puntos clave sobre renovación y depósito.',
      storageLocation: 'local',
      syncStatus: {},
      createdAt: addHoursIso(now, -90),
      updatedAt: addHoursIso(now, -24),
    },
    {
      id: 'file-5',
      folderId: 'fld-vivienda',
      name: 'Acta_Entrega_Depto_4B.svg',
      mimeType: 'image/svg+xml',
      size: floorplanImgBlob.size,
      blob: floorplanImgBlob,
      tags: ['tag-legal', 'tag-respaldo'],
      notes: 'Croquis e inventario inicial.',
      storageLocation: 'local',
      syncStatus: {},
      createdAt: addHoursIso(now, -85),
      updatedAt: addHoursIso(now, -85),
    },
    {
      id: 'file-6',
      folderId: 'fld-recuerdos',
      name: 'Itinerario_Sierra_Norte.md',
      mimeType: 'text/markdown',
      size: travelBlob.size,
      blob: travelBlob,
      textPreview: travelMarkdown,
      tags: ['tag-personal'],
      notes: 'Confirmaciones del viaje familiar.',
      storageLocation: 'local',
      syncStatus: {},
      createdAt: addHoursIso(now, -10),
      updatedAt: addHoursIso(now, -6),
    },
  ];

  const settings: LibrarySettings = {
    id: 'default',
    defaultSyncMode: 'local',
    autoUploadDrive: true,
    autoUploadDropbox: false,
  };

  for (const t of tags) await putInStore('tags', t);
  for (const f of folders) await putInStore('folders', f);
  for (const r of reminders) await putInStore('reminders', r);
  for (const file of files) await putInStore('files', file);
  await putInStore('settings', settings);
}

export async function loadFullLibrary(): Promise<{
  folders: FolderItem[];
  reminders: FolderReminder[];
  files: LibraryFile[];
  tags: CustomTag[];
  settings: LibrarySettings;
}> {
  await ensureSeedLibrary();
  const [folders, reminders, files, tags, settingsList] = await Promise.all([
    getAllFromStore<FolderItem>('folders'),
    getAllFromStore<FolderReminder>('reminders'),
    getAllFromStore<LibraryFile>('files'),
    getAllFromStore<CustomTag>('tags'),
    getAllFromStore<LibrarySettings>('settings'),
  ]);

  const settings: LibrarySettings = settingsList[0] || {
    id: 'default',
    defaultSyncMode: 'local',
    autoUploadDrive: true,
    autoUploadDropbox: false,
  };

  return { folders, reminders, files, tags, settings };
}

export async function saveFolder(folder: FolderItem): Promise<void> {
  await putInStore('folders', folder);
}

export async function removeFolder(folderId: string): Promise<void> {
  await deleteFromStore('folders', folderId);
}

export async function saveReminder(reminder: FolderReminder): Promise<void> {
  await putInStore('reminders', reminder);
}

export async function removeReminder(reminderId: string): Promise<void> {
  await deleteFromStore('reminders', reminderId);
}

export async function saveLibraryFile(file: LibraryFile): Promise<void> {
  await putInStore('files', file);
}

export async function removeLibraryFile(fileId: string): Promise<void> {
  await deleteFromStore('files', fileId);
}

export async function saveTag(tag: CustomTag): Promise<void> {
  await putInStore('tags', tag);
}

export async function removeTag(tagId: string): Promise<void> {
  await deleteFromStore('tags', tagId);
}

export async function saveSettings(settings: LibrarySettings): Promise<void> {
  await putInStore('settings', settings);
}

export async function getMetaItem<T extends { id: string }>(id: string): Promise<T | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly');
    const store = tx.objectStore('meta');
    const req = store.get(id);
    req.onsuccess = () => resolve((req.result as T) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function setMetaItem<T extends { id: string }>(id: string, value: T): Promise<void> {
  await putInStore('meta', { ...value, id });
}

export async function removeMetaItem(id: string): Promise<void> {
  await deleteFromStore('meta', id);
}

export async function extractTextPreview(blob: Blob, mimeType: string, fileName: string): Promise<string | undefined> {
  const isTextLike =
    mimeType.startsWith('text/') ||
    mimeType === 'application/json' ||
    /\.(txt|md|csv|json|xml|log|yaml|yml)$/i.test(fileName);
  if (!isTextLike) return undefined;
  try {
    const slice = blob.slice(0, 16000);
    return await slice.text();
  } catch {
    return undefined;
  }
}
