/** Fila que entrega el servidor. Ya viene sin textos, personas ni números de ticket. */
export interface StudyCut { pending: string; owner: string; nextAction: string; }
export interface StudyRow {
  code: string; channel: string; shift: string; category: string; receivedAt: string; handoverAt: string; registeredAtHandover: string; registeredAt: string;
  handover: StudyCut; observedUntil: string | null; status: string; assignedAt: string | null; firstActionAt: string | null; resolvedAt: string | null; day: StudyCut; threeDays: StudyCut;
}
export interface StudyResult { rows: StudyRow[]; unfinished: number; withoutReception: number; generatedAt: string; }
export interface StudyRequest { from: string; to: string; morning: string; afternoon: string; night: string; horizonHours: number; }
/** Solicitudes por periodo que calcula la ficha. */
export const SHEET_LIMIT = 1200;
/** Columnas A a AR de las hojas Antes y Después, en el mismo orden. */
export const SHEET_COLUMNS = ['', 'Código de estudio', 'Canal de ingreso', 'Turno de ingreso', 'Categoría', 'Ref. de recepción', 'Recepción real', 'Primer fin de turno', 'Registro al relevo', 'Primer registro',
  'Pendiente al relevo', 'Responsable al relevo', 'Siguiente acción al relevo', 'Ref. del relevo', 'Fin observado del caso', 'Estado al fin observado', 'Historial al auditar', 'Recepción y canal', 'ID y estado',
  'Situación del responsable', 'Secuencia de actuaciones', 'Sustento si aplica', 'Ticket vinculado si existe', 'Ref. de auditoría', 'Primera asignación', 'Primera acción humana', 'Resolución documentada', 'Ref. eventos / motivo de faltante',
  'I3 Historial', 'I5 Relevo', 'I2 Minutos a registro', 'I4 Minutos a asignación', 'I6 Minutos a atención', 'I7 Minutos a resolución', 'Revisión de la fila',
  'Pendiente a 24 h', 'Responsable a 24 h', 'Siguiente acción a 24 h', 'Pendiente a 72 h', 'Responsable a 72 h', 'Siguiente acción a 72 h', 'I3 Segunda revisión', 'I5 a 24 h', 'I5 a 72 h'];
const SOURCE = 'Historial del sistema';
/** Año primero: Excel la reconoce como fecha con cualquier configuración regional. */
export const limaTime = (at: string | null): string => at ? new Date(Date.parse(at) - 5 * 3600000).toISOString().slice(0, 19).replace('T', ' ') : '';
const cut = (c: StudyCut) => [c.pending, c.owner, c.nextAction];
const day = (iso: string) => iso.split('-').reverse().join('/');
function eventNotes(r: StudyRow): string {
  if (!r.observedUntil) return SOURCE + '; seguimiento en curso';
  return [SOURCE, !r.assignedAt && 'sin asignación al corte', !r.firstActionAt && 'primera atención sin marcar', !r.resolvedAt && 'sin resolución al corte'].filter(Boolean).join('; ');
}
/** Los datos empiezan en la fila 8 y cada columna conserva su letra, para copiar los bloques B:AB y AJ:AO sobre la ficha. */
export function studySheet(result: StudyResult, request: StudyRequest): string[][] {
  const line = (text = '') => ['', text, ...Array<string>(SHEET_COLUMNS.length - 2).fill('')];
  const blank = (n: number) => Array<string>(n).fill('');
  return [
    line(), line('Solicitudes registradas en el sistema, con códigos de estudio'),
    line(`Recibidas del ${day(request.from)} al ${day(request.to)}. Exportado el ${limaTime(result.generatedAt)}. Horas de Lima.`),
    line(`Inicio de turnos: mañana ${request.morning}, tarde ${request.afternoon}, madrugada ${request.night}. Seguimiento por caso: ${request.horizonHours} horas.`),
    line('Copia desde la fila 8, como valores, las columnas B a AB y luego AJ a AO. Completa F y Q a X revisando las fuentes. Agrega las solicitudes que no se registraron en el sistema.'),
    line(), SHEET_COLUMNS,
    ...result.rows.map(r => ['', r.code, r.channel, r.shift, r.category, '', limaTime(r.receivedAt), limaTime(r.handoverAt), r.registeredAtHandover, limaTime(r.registeredAt),
      ...cut(r.handover), SOURCE, limaTime(r.observedUntil), r.status, ...blank(8), limaTime(r.assignedAt), limaTime(r.firstActionAt), limaTime(r.resolvedAt), eventNotes(r),
      ...blank(7), ...cut(r.day), ...cut(r.threeDays), ...blank(3)]),
  ];
}
