import { TraceEvent } from './operation.model';
export interface Supplier { id: string; name: string; reference: string; contact: string; email: string; service: string; events: TraceEvent[]; }
export const CONTRACT_STATUSES = ['Borrador', 'Vigente', 'Suspendido', 'Finalizado', 'Cancelado'] as const;
export const DELIVERY_STATUSES = ['Pendiente', 'Entregado', 'En revisión', 'Observado', 'Conforme', 'Cancelado'] as const;
export interface ContractDeliverable {
  id: string; name: string; description: string; owner: string; dueAt: string; receivedAt: string;
  status: typeof DELIVERY_STATUSES[number]; reviewer: string; acceptedAt: string; observations: string;
}
export interface ExecutionReport { id: string; reference: string; title: string; from: string; to: string; issuedAt: string; author: string; summary: string; deliverableId: string; }
export interface ContractDocument {
  id: string; title: string; kind: string; version: string; supersedesId: string; reference: string;
  issuedAt: string; author: string; deliverableId: string; reportId: string;
  fileName: string; bytes: number | null; mime: string;
}
export interface ContractRecord {
  id: string; reference: string; title: string; supplierId: string; service: string; scope: string; owner: string;
  signedAt: string; startsAt: string; endsAt: string; status: typeof CONTRACT_STATUSES[number];
  deliverables: ContractDeliverable[]; reports: ExecutionReport[]; documents: ContractDocument[]; events: TraceEvent[];
}
export function validDate(value: string): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}
export function validateContract(record: ContractRecord) {
  if (![record.signedAt, record.startsAt, record.endsAt].every(validDate)) throw new Error('Revisa las fechas del contrato.');
  if (!record.reference.trim() || !record.title.trim() || !record.service.trim() || !record.owner.trim()) throw new Error('Completa referencia, nombre, servicio y responsable.');
  if (!CONTRACT_STATUSES.includes(record.status)) throw new Error('Estado de contrato no válido.');
  if (record.startsAt && record.endsAt && record.endsAt < record.startsAt) throw new Error('El término no puede ser anterior al inicio del contrato.');
}
export function validateDeliverable(deliverable: ContractDeliverable) {
  if (!deliverable.name.trim() || !deliverable.owner.trim()) throw new Error('Indica el entregable y su responsable.');
  if (!DELIVERY_STATUSES.includes(deliverable.status)) throw new Error('Estado de entregable no válido.');
  if (![deliverable.dueAt, deliverable.receivedAt, deliverable.acceptedAt].every(validDate)) throw new Error('Revisa las fechas del entregable.');
  if (!['Pendiente','Cancelado'].includes(deliverable.status) && !deliverable.receivedAt) throw new Error('Registra la fecha de recepción antes de revisar o dar conformidad.');
  if (deliverable.status === 'Pendiente' && deliverable.receivedAt) throw new Error('Un entregable recibido debe indicar Entregado, En revisión u otro estado correspondiente.');
  if (deliverable.status === 'Conforme' && (!deliverable.reviewer.trim() || !deliverable.acceptedAt)) throw new Error('La conformidad requiere revisor y fecha declarada de aceptación.');
  if (deliverable.status === 'Observado' && !deliverable.observations.trim()) throw new Error('Describe las observaciones pendientes de subsanación.');
  if (deliverable.acceptedAt && deliverable.receivedAt && deliverable.acceptedAt < deliverable.receivedAt) throw new Error('La aceptación no puede ser anterior a la recepción.');
  if (deliverable.status !== 'Conforme' && deliverable.acceptedAt) throw new Error('La fecha de aceptación corresponde al estado Conforme. El historial conserva conformidades anteriores.');
}
export function deliveryTiming(deliverable: ContractDeliverable, today: string): string {
  if (['Cancelado','Conforme'].includes(deliverable.status)) return 'Sin entrega pendiente';
  if (deliverable.receivedAt) return 'Recepción registrada · revisión según estado';
  if (!deliverable.dueAt) return 'Plazo no informado';
  return deliverable.dueAt < today ? 'Fecha de entrega superada' : deliverable.dueAt === today ? 'Entrega prevista hoy' : 'Entrega programada';
}
export function limaToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
