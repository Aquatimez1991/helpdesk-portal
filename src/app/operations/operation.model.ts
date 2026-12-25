export interface TraceEvent {
  id: string; at: string; actor: string; action: string; reason: string; source: string;
  before?: unknown; after?: unknown;
}
export interface Identity { id: string; sourceId: string; source: string; name: string; username: string; domain: string; email: string; }
export interface VpnGroup { id: string; name: string; sourceId: string; description: string; events?: TraceEvent[]; }
export interface Subject { type: 'Identidad' | 'Grupo' | 'IP/CIDR' | 'Entidad' | 'Aplicación' | 'Host'; value: string; ref?: string; }
export type AccessKind = 'VPN' | 'Cortex' | 'Firewall';
export interface AccessRecord {
  id: string; kind: AccessKind; name: string; subjects: Subject[]; groupId: string;
  owner: string; scope: string; resource: string; policy: string; justification: string;
  status: 'Registrado' | 'Solicitado' | 'Retirado'; approval: string; effective: string;
  source: string; observedAt: string; events: TraceEvent[];
}
export interface ServerRecord { id: string; name: string; owner: string; ip: string; source: string; events?: TraceEvent[]; }
export interface Publication {
  id: string; scope: 'Interna' | 'Internet'; location: string; protection: string;
  publishedAt: string; wafAt: string; retiredAt: string; status: 'Registrada' | 'Retirada'; source: string;
}
export interface Finding { id: string; title: string; severity: 'Crítica' | 'Alta' | 'Media' | 'Baja' | 'No informada'; evidence: string; }
export interface AnalysisReport { id: string; reference: string; analyzedAt: string; analyst: string; scope: string; findings: Finding[]; }
export interface ApplicationRecord {
  id: string; name: string; description: string; owner: string; technicalOwner: string; environment: string;
  status: 'Registrada' | 'Baja registrada'; serverIds: string[]; publications: Publication[]; reports: AnalysisReport[]; events: TraceEvent[];
}
export interface IpObservation {
  id: string; agentId: string; ip: string; observedAt: string; receivedAt: string; user: string;
  context: string; source: string; batchId: string; original: string;
  originalFields?: Record<string, string>; snapshot?: { hostname: string; assetId: string; platform: string; version: string; connection: string; health: string; lastSeen: string };
}
export interface EndpointRecord {
  id: string; agentId: string; assetId: string; source: string; hostname: string; domain: string; user: string;
  platform: string; version: string; connection: string; health: string; installed: string;
  lastSeen: string; observedAt: string; observations: IpObservation[]; decision: string; events: TraceEvent[];
}
export interface PrototypeData { identities: Identity[]; groups: VpnGroup[]; access: AccessRecord[]; servers: ServerRecord[]; applications: ApplicationRecord[]; endpoints: EndpointRecord[]; suppliers: import('./contract.model').Supplier[]; contracts: import('./contract.model').ContractRecord[]; xdrMonths: import('./xdr-month.model').XdrMonthRecord[]; services:import('./service.model').ServiceRecord[]; }
export type CsvOperation = 'vpn' | 'xdr';
export type CanonicalField = 'sourceId' | 'username' | 'domain' | 'email' | 'name' | 'agentId' | 'assetId' | 'hostname' | 'platform' | 'version' | 'connection' | 'health' | 'ip' | 'observedAt' | 'lastSeen';
export type ColumnMap = Partial<Record<CanonicalField, number>>;
export interface CsvRow { line: number; cells: string[]; error: string; }
export interface ParsedCsv { headers: string[]; rows: CsvRow[]; }
export interface ComparisonReference { revision: number; capturedAt: string; identities: Identity[]; access: AccessRecord[]; endpoints: EndpointRecord[]; }
export type ResultCategory = 'VPN registrada' | 'Sin VPN registrada' | 'No localizada' | 'Ambigua' | 'Insuficiente' | 'Inválida' | 'Duplicada' | 'Alta propuesta' | 'Observación propuesta' | 'Sin cambios';
export interface ComparisonResult {
  line: number; original: string[]; values: Partial<Record<CanonicalField, string>>;
  category: ResultCategory; reason: string; targetId: string; eligible: boolean;
}
export interface ImportBatch {
  id: string; file: string; source: string; observedAt: string; receivedAt: string; referenceRevision: number;
  mapping: ColumnMap; operation: CsvOperation; total: number; counts: Partial<Record<ResultCategory, number>>;
  applied: number; actor: string; reason: string; status: 'Confirmado en prototipo'|'Confirmado en servidor';
}
export const normalizeKey = (value: string) => value.trim().normalize('NFC').toLocaleLowerCase('en-US');
export function displayDate(value: string): string {
  if (!value) return 'Dato no disponible';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value + ' (solo fecha)';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Fecha no interpretable' : date.toLocaleString('es-PE', { timeZone: 'America/Lima', dateStyle: 'medium', timeStyle: 'short' });
}
export function latestReports(reports: AnalysisReport[], scope: string): AnalysisReport[] {
  const matching = reports.filter(r => r.scope === scope);
  if (matching.some(r => !r.analyzedAt || Number.isNaN(Date.parse(r.analyzedAt)))) return matching;
  const latest = Math.max(...matching.map(r => Date.parse(r.analyzedAt)));
  return matching.filter(r => Date.parse(r.analyzedAt) === latest);
}
export function compareVersions(value: string, reference: string): number | null {
  if (![value, reference].every(v => /^\d+(\.\d+)*$/.test(v))) return null;
  const a = value.split('.').map(Number), b = reference.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? 0) - (b[i] ?? 0); if (d) return Math.sign(d); }
  return 0;
}
export function observationKey(observation: Pick<IpObservation, 'agentId' | 'ip' | 'observedAt' | 'user' | 'context' | 'source'>): string {
  return JSON.stringify([normalizeKey(observation.source), normalizeKey(observation.agentId), observation.ip.trim().toLowerCase(), Date.parse(observation.observedAt), normalizeKey(observation.user), observation.context]);
}
