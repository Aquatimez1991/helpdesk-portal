import { Ticket, csvCell } from './ticket.model';
/** CSV con BOM y punto y coma, que Excel abre en español sin pasos previos. */
export function saveCsv(rows: string[][], name: string): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8;' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name;
  anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function downloadTickets(tickets: Ticket[], users: { id: string; name: string }[]): void {
  const header = ['ID', 'Asunto', 'Tipo', 'Categoría', 'Prioridad', 'Estado', 'Responsable', 'Solicitante', 'Correo', 'Activo', 'Descripción', 'Indicadores', 'Registrado (UTC)', 'Actualizado (UTC)', 'Objetivo (UTC)', 'Resuelto (UTC)', 'Historial (JSON)', 'Versión', 'Canal', 'Recibido (UTC)', 'Ticket oficial', 'Siguiente acción', 'Primera atención (UTC)'];
  const rows = tickets.map(t => [t.id, t.title, t.kind, t.category, t.priority, t.status, users.find(a => a.id === t.assigneeId)?.name ?? 'Sin asignar', t.requester, t.requesterEmail, t.asset, t.description, t.evidence, t.createdAt, t.updatedAt, t.dueAt, t.resolvedAt ?? '', JSON.stringify(t.events), String(t.version), t.channel, t.receivedAt ?? '', t.officialTicket, t.nextAction, t.firstActionAt ?? '']);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  saveCsv([header, ...rows], `cyberdesk-tickets-${today}.csv`);
}
