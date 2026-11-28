import type { FolderItem } from '../types/library';

export interface FolderTemplateDefinition {
  id: string;
  name: string;
  description: string;
  purposeNote: string;
  subfolders: string[];
}

export const FOLDER_TEMPLATES: FolderTemplateDefinition[] = [
  {
    id: 'client',
    name: 'Expediente de Cliente',
    description: 'Ideal para despachos, consultores y freelancers que gestionan clientes activos.',
    purposeNote: 'Documentación contractual, facturación y entregables del cliente.',
    subfolders: [
      '01_Contratos_y_Acuerdos',
      '02_Facturas_y_Pagos',
      '03_Entregables',
      '04_Identificacion_y_Alta',
    ],
  },
  {
    id: 'project',
    name: 'Proyecto u Obra',
    description: 'Estructura ordenada para presupuestos, planos, avances y actas de entrega.',
    purposeNote: 'Control técnico, presupuestal y fotográfico del proyecto.',
    subfolders: [
      '01_Planos_y_Disenos',
      '02_Presupuestos_y_Cotizaciones',
      '03_Avances_y_Evidencias',
      '04_Actas_y_Cierre',
    ],
  },
  {
    id: 'legal',
    name: 'Caso Legal o Trámite',
    description: 'Separa escritos, anexos probatorios y resoluciones oficiales.',
    purposeNote: 'Carpeta de seguimiento procesal, plazos y documentación oficial.',
    subfolders: [
      '01_Documentos_Base',
      '02_Escritos_y_Promociones',
      '03_Pruebas_y_Anexos',
      '04_Resoluciones_y_Acuses',
    ],
  },
  {
    id: 'accounting',
    name: 'Contabilidad Mensual',
    description: 'Separa ingresos, gastos deducibles, estados de cuenta y declaraciones.',
    purposeNote: 'Cierre fiscal mensual, comprobantes CFDI y conciliaciones.',
    subfolders: [
      '01_Ingresos_Emitidas',
      '02_Gastos_Deducibles',
      '03_Estados_de_Cuenta',
      '04_Declaraciones',
    ],
  },
];

export async function computeBlobSha256(blob: Blob): Promise<string | undefined> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return undefined;
  }
  try {
    const buffer = await blob.arrayBuffer();
    const digest = await window.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return undefined;
  }
}

export function makeUniqueFileName(desiredName: string, existingNamesLower: Set<string>): string {
  if (!existingNamesLower.has(desiredName.toLowerCase())) {
    return desiredName;
  }
  const dotIdx = desiredName.lastIndexOf('.');
  const base = dotIdx > 0 ? desiredName.slice(0, dotIdx) : desiredName;
  const ext = dotIdx > 0 ? desiredName.slice(dotIdx) : '';
  let counter = 2;
  let candidate = `${base} (${counter})${ext}`;
  while (existingNamesLower.has(candidate.toLowerCase())) {
    counter += 1;
    candidate = `${base} (${counter})${ext}`;
  }
  return candidate;
}

export function getDescendantFolderIds(rootFolderId: string, folders: FolderItem[]): Set<string> {
  const descendants = new Set<string>();
  let added = true;
  while (added) {
    added = false;
    for (const f of folders) {
      if (f.parentId && (f.parentId === rootFolderId || descendants.has(f.parentId))) {
        if (!descendants.has(f.id) && f.id !== rootFolderId) {
          descendants.add(f.id);
          added = true;
        }
      }
    }
  }
  return descendants;
}

export function getFolderPathChain(folderId: string, folderMap: Map<string, FolderItem>): FolderItem[] {
  const chain: FolderItem[] = [];
  const seen = new Set<string>();
  let current = folderMap.get(folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    current = current.parentId ? folderMap.get(current.parentId) : undefined;
  }
  return chain;
}

export function getDaysRemainingInTrash(deletedAt?: string, retentionDays = 30): number {
  if (!deletedAt) return retentionDays;
  const elapsedMs = Date.now() - new Date(deletedAt).getTime();
  const elapsedDays = Math.floor(elapsedMs / (24 * 3600 * 1000));
  return Math.max(0, retentionDays - elapsedDays);
}
