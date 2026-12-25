export const RECORD_KINDS = [
  { value: 'identity', label: 'Identidad inventariada' }, { value: 'group', label: 'Grupo VPN' },
  { value: 'access', label: 'Acceso VPN, Cortex o firewall' }, { value: 'server', label: 'Servidor' },
  { value: 'application', label: 'Aplicación' }, { value: 'endpoint', label: 'Equipo / agente XDR' },
  { value: 'supplier', label: 'Proveedor' }, { value: 'contract', label: 'Contrato' }, { value: 'service', label: 'Servicio' },
] as const;
export type RecordKind = typeof RECORD_KINDS[number]['value'];
export interface RecordOption { kind: RecordKind; id: string; label: string; detail: string; category: string; }
export interface RecordLink { record: RecordOption; active: boolean; at: string; actor: string; reason: string; }
export interface Page<T> { items: T[]; total: number; page: number; limit: number; }
export interface TicketLinksPage extends Page<RecordLink> { ticketVersion: number; }
export interface RelatedTicket { id: string; title: string; kind: string; status: string; priority: string; active: boolean; at: string; actor: string; reason: string; }
export interface LinkChange { action: 'link' | 'unlink'; kind: RecordKind; recordId: string; reason: string; version: number; }
export const recordKindLabel = (kind: RecordKind) => RECORD_KINDS.find(item => item.value === kind)!.label;
export function recordLocation(record: RecordOption) {
  const queryParams: Record<string, string> = { record: record.id };
  switch (record.kind) {
    case 'identity': return { path: '/access', queryParams: { identityRecord: record.id, tab: 'Identidades' } };
    case 'group': return { path: '/access', queryParams: { groupRecord: record.id, tab: 'Grupos' } };
    case 'access': return { path: '/access', queryParams: { ...queryParams, tab: record.category } };
    case 'server': return { path: '/applications', queryParams: { serverRecord: record.id, tab: 'servers' } };
    case 'application': return { path: '/applications', queryParams };
    case 'endpoint': return { path: '/endpoints', queryParams };
    case 'supplier': return { path: '/contracts', queryParams: { supplierRecord: record.id, view: 'suppliers' } };
    case 'contract': return { path: '/contracts', queryParams: { ...queryParams, view: 'contracts' } };
    case 'service': return { path: '/services', queryParams: { history: record.id } };
  }
}
