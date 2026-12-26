export const STATUSES = ['Nueva', 'En análisis', 'En espera', 'Resuelta', 'Cerrada'] as const;
export const PRIORITIES = ['Crítica', 'Alta', 'Media', 'Baja'] as const;
export const KINDS = ['Incidente', 'Solicitud'] as const;
export const CATEGORIES = ['Phishing', 'Identidad y accesos', 'Malware', 'Vulnerabilidades', 'Protección de datos', 'Redes y perímetro', 'Consultoría de seguridad'] as const;
export const CHANNELS = ['Mesa de Ayuda', 'Correo', 'Teléfono', 'Otro autorizado'] as const;
export type Channel = typeof CHANNELS[number];
export type TicketStatus = typeof STATUSES[number];
export type Priority = typeof PRIORITIES[number];
export type TicketKind = typeof KINDS[number];
export interface Analyst { id: string; name: string; initials: string; role: string; color: string; }
export interface TicketEvent { id: string; at: string; actorId?: string; actor: string; action: string; detail: string; }
export interface Ticket {
  id: string; title: string; description: string; kind: TicketKind; category: string;
  priority: Priority; status: TicketStatus; assigneeId: string; requester: string;
  requesterEmail: string; asset: string; evidence: string; createdAt: string;
  updatedAt: string; dueAt: string; resolvedAt: string | null;
  /** Vacío y null en los tickets anteriores a este dato: no se conocen. */
  channel: Channel | ''; receivedAt: string | null; officialTicket: string; nextAction: string;
  /** Primera gestión real de una persona; null mientras nadie la marque. */
  firstActionAt: string | null; version: number; events: TicketEvent[];
}
export interface TicketDraft {
  title: string; description: string; kind: TicketKind; category: string;
  priority: Priority; assigneeId: string; requester: string; requesterEmail: string;
  asset: string; evidence: string; channel: Channel; receivedAt: string; officialTicket: string; nextAction: string;
}
export interface TicketUpdate { status: TicketStatus; priority: Priority; assigneeId: string; officialTicket: string; nextAction: string; firstActionAt: string; note: string; version?: number; }
export const PRIORITY_HOURS: Record<Priority, number> = { 'Crítica': 4, Alta: 12, Media: 24, Baja: 72 };
export const PRIORITY_ORDER: Record<Priority, number> = { 'Crítica': 0, Alta: 1, Media: 2, Baja: 3 };
export const isActive = (ticket: Ticket): boolean => !['Resuelta', 'Cerrada'].includes(ticket.status);
export function allowedStatuses(status: TicketStatus): readonly TicketStatus[] {
  const next: Record<TicketStatus, TicketStatus[]> = {
    Nueva: ['En análisis'],
    'En análisis': ['En espera', 'Resuelta'],
    'En espera': ['En análisis', 'Resuelta'],
    Resuelta: ['En análisis', 'Cerrada'],
    Cerrada: ['En análisis'],
  };
  return [status, ...next[status]];
}
/** La hora se escribe y se muestra en Lima (UTC-5, sin horario de verano), aunque el equipo use otra zona. */
export const toLimaInput = (at: number): string => new Date(at - 5 * 3600000).toISOString().slice(0, 16);
export const fromLimaInput = (value: string): string => new Date(value + ':00-05:00').toISOString();
export function waitLabel(ticket: Ticket): string {
  if (!ticket.receivedAt || !ticket.firstActionAt) return '';
  const mins = Math.floor((Date.parse(ticket.firstActionAt) - Date.parse(ticket.receivedAt)) / 60000), hours = Math.floor(mins / 60);
  return (hours >= 24 ? `${Math.floor(hours / 24)} d ${hours % 24} h` : hours ? `${hours} h ${mins % 60} min` : `${mins} min`) + ' después de la recepción';
}
export function slaLabel(ticket: Ticket, now: number): string {
  if (!isActive(ticket)) return 'Finalizado';
  const mins = Math.ceil((Date.parse(ticket.dueAt) - now) / 60000);
  const hours = Math.floor(Math.abs(mins) / 60);
  const remaining = Math.abs(mins) % 60;
  return mins <= 0 ? `Vencido · ${hours} h ${remaining} min` : hours >= 24 ? `${Math.floor(hours / 24)} d ${hours % 24} h` : `${hours} h ${remaining} min`;
}
export function slaState(ticket: Ticket, now: number): string {
  if (!isActive(ticket)) return 'done';
  const hours = (Date.parse(ticket.dueAt) - now) / 3600000;
  return hours <= 0 ? 'overdue' : hours <= 4 ? 'warning' : 'normal';
}
export function csvCell(value: string): string {
  const safe = /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}
