import { CanonicalField, ColumnMap, ComparisonReference, ComparisonResult, CsvOperation, CsvRow, normalizeKey, observationKey, ParsedCsv } from './operation.model';

// CSV is parsed as text: source identifiers and leading zeroes are never coerced.
export function parseCsv(text: string, delimiter: string, progress: (processed: number) => void = () => {}): ParsedCsv {
  if (![',', ';', '\t', '|'].includes(delimiter)) throw new Error('Selecciona un separador válido.');
  const rows: CsvRow[] = []; let cells: string[] = []; let value = ''; let quoted = false; let closedQuote = false;
  let error = ''; let line = 1; let startLine = 1;
  text = text.replace(/^\uFEFF/, '');
  const finish = () => {
    cells.push(value);
    if (cells.some(c => c !== '') || error) rows.push({ line: startLine, cells, error });
    cells = []; value = ''; error = ''; closedQuote = false;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (i % 65536 === 0) progress(i);
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (c === '"') { quoted = false; closedQuote = true; }
      else { value += c; if (c === '\n') line++; }
    } else if (c === '"' && !value && !closedQuote) quoted = true;
    else if (c === delimiter) { cells.push(value); value = ''; closedQuote = false; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; finish(); line++; startLine = line; }
    else { if (closedQuote || c === '"') error = 'Comillas o contenido después del cierre de comillas no válidos.'; value += c; }
  }
  if (quoted) error = 'Campo entrecomillado sin cierre.';
  if (value || cells.length || error) finish();
  progress(text.length);
  const header = rows.shift();
  if (!header || header.error || !header.cells.length) throw new Error('No se pudo leer una cabecera CSV válida.');
  const headers = header.cells.map(c => c.trim());
  if (headers.some(h => !h) || new Set(headers.map(normalizeKey)).size !== headers.length) throw new Error('Hay encabezados vacíos o repetidos. Corrige el archivo antes de mapear.');
  if (!rows.length) throw new Error('El CSV no contiene filas de datos.');
  return { headers, rows: rows.map(row => ({ ...row, error: row.error || (row.cells.length !== headers.length ? `Se esperaban ${headers.length} campos y se encontraron ${row.cells.length}.` : '') })) };
}

export function normalizeIp(value: string): string | null {
  if (!value.trim()) return '';
  const v = value.trim();
  if (v.includes(':')) { try { const host = new URL('http://[' + v + ']/').hostname; return host.slice(1, -1); } catch { return null; } }
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) return null;
  return v.split('.').every(p => Number(p) <= 255 && (p === '0' || !p.startsWith('0'))) ? v : null;
}
export function normalizeTimestamp(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return null;
  const at = new Date(value); return Number.isNaN(at.getTime()) ? null : at.toISOString();
}
export interface ComparisonInput { operation: CsvOperation; mapping: ColumnMap; source: string; observedAt: string; reference: ComparisonReference; }
export function compareCsv(rows: CsvRow[], input: ComparisonInput, progress: (processed: number) => void = () => {}): ComparisonResult[] {
  const { mapping, reference, source, operation } = input;
  const seen = new Set<string>();
  const indexes = new Map<string, string[]>();
  const add = (key: string, id: string) => { const ids = indexes.get(key); if (ids) ids.push(id); else indexes.set(key, [id]); };
  const people = new Map(reference.identities.map(p => [p.id, p]));
  for (const p of reference.identities) {
    if (p.sourceId) add('id:' + normalizeKey(p.source) + ':' + normalizeKey(p.sourceId), p.id);
    if (p.username && p.domain) add('user:' + normalizeKey(p.domain) + ':' + normalizeKey(p.username), p.id);
    if (p.email) add('email:' + normalizeKey(p.email), p.id);
    if (p.name) add('name:' + normalizeKey(p.name), p.id);
  }
  const agents = new Map<string, typeof reference.endpoints>();
  const names = new Map<string, typeof reference.endpoints>();
  for (const e of reference.endpoints) {
    const key = normalizeKey(e.source) + ':' + normalizeKey(e.agentId);
    agents.set(key, [...(agents.get(key) || []), e]);
    const name = normalizeKey(e.hostname); names.set(name, [...(names.get(name) || []), e]);
  }
  const vpnMembers = new Set(reference.access.filter(a => a.kind === 'VPN' && a.status === 'Registrado').flatMap(a => a.subjects.map(s => s.ref).filter(Boolean)));
  const observations = new Set(reference.endpoints.flatMap(e => e.observations.map(o=>observationKey({...o,ip:normalizeIp(o.ip) ?? o.ip}))));
  const extract = (row: CsvRow): ComparisonResult['values'] => {
    const values: ComparisonResult['values'] = {};
    for (const [key, column] of Object.entries(mapping)) if (column !== undefined && column >= 0) values[key as CanonicalField] = (row.cells[column] || '').trim().normalize('NFC');
    return values;
  };
  const snapshots = new Map<string, Set<string>>();
  if (operation === 'xdr') for (const row of rows) {
    const v = extract(row); const at = normalizeTimestamp(v.observedAt || input.observedAt);
    const key = normalizeKey(v.agentId || '') + ':' + at;
    const states = snapshots.get(key) || new Set<string>();
    states.add(JSON.stringify([v.hostname, v.assetId, v.domain, v.platform, v.version, v.connection, v.health])); snapshots.set(key, states);
  }
  const results: ComparisonResult[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]; const values = extract(row);
    const result: ComparisonResult = { line: row.line, original: row.cells, values, category: 'Insuficiente', reason: '', targetId: '', eligible: false };
    const set = (category: ComparisonResult['category'], reason: string) => { result.category = category; result.reason = reason; };
    if (row.error) set('Inválida', row.error);
    else if (operation === 'vpn') {
      const keys: string[] = [];
      if (values.sourceId && source) keys.push('id:' + normalizeKey(source) + ':' + normalizeKey(values.sourceId));
      if (values.username && values.domain) keys.push('user:' + normalizeKey(values.domain) + ':' + normalizeKey(values.username));
      if (values.email) keys.push('email:' + normalizeKey(values.email));
      const nameMatches = values.name ? indexes.get('name:' + normalizeKey(values.name)) || [] : [];
      const matchingKeys = keys.map(k => indexes.get(k) || []);
      const matches = [...new Set(matchingKeys.flat())];
      if (!keys.length) set(nameMatches.length ? 'Ambigua' : 'Insuficiente', nameMatches.length ? 'Coincidencia solo por nombre. Requiere revisar una clave estable; no acredita VPN.' : 'Se requiere ID de origen con fuente, usuario y dominio, o correo.');
      else if (matches.length > 1 || matchingKeys.some(m => m.length > 1)) set('Ambigua', 'Claves contradictorias o varias identidades en la referencia. No se elige la primera.');
      else if (!matches.length) set(nameMatches.length ? 'Ambigua' : 'No localizada', nameMatches.length ? 'Candidatos por nombre; las claves no identifican a la persona.' : 'No localizada en esta referencia. No demuestra que carezca de VPN.');
      else {
        const person = people.get(matches[0])!;
        const contradiction = (values.sourceId && normalizeKey(person.source) === normalizeKey(source) && normalizeKey(person.sourceId) !== normalizeKey(values.sourceId)) || (values.username && values.domain && (normalizeKey(person.username) !== normalizeKey(values.username) || normalizeKey(person.domain) !== normalizeKey(values.domain))) || (values.email && person.email && normalizeKey(person.email) !== normalizeKey(values.email));
        if (contradiction) set('Ambigua', 'Una clave coincide y otra contradice la identidad. Revisión requerida.');
        else if (seen.has('person:' + person.id)) set('Duplicada', 'Identidad ya comparada en otra fila del CSV.');
        else { seen.add('person:' + person.id); result.targetId = person.id; set(vpnMembers.has(person.id) ? 'VPN registrada' : 'Sin VPN registrada', vpnMembers.has(person.id) ? 'Identidad identificada y asignación registrada en la referencia. No verifica acceso efectivo.' : 'Identidad identificada, sin asignación registrada en esta referencia.'); }
      }
    } else {
      const observed = normalizeTimestamp(values.observedAt || input.observedAt);
      const lastSeen = values.lastSeen ? normalizeTimestamp(values.lastSeen) : '';
      const ip = normalizeIp(values.ip || '');
      if (!values.agentId || !values.hostname || !source || !observed) set('Insuficiente', 'Se requieren ID de agente, hostname, fuente y fecha observada ISO con zona (Z o ±HH:mm).');
      else if (ip === null || lastSeen === null) set('Inválida', ip === null ? 'IP no válida; se conserva el original para revisión.' : 'Última conexión no válida o sin zona horaria.');
      else {
        values.ip = ip; values.observedAt = observed; if (lastSeen) values.lastSeen = lastSeen;
        const matches = agents.get(normalizeKey(source) + ':' + normalizeKey(values.agentId)) || [];
        const repeated = JSON.stringify([source, values.agentId, observed, ip, values.username, values.version, values.connection, values.health]);
        if ((snapshots.get(normalizeKey(values.agentId) + ':' + observed)?.size || 0) > 1) set('Ambigua', 'El CSV informa estados contradictorios para el mismo agente y momento. Revisa las filas antes de confirmar.');
        else if (seen.has(repeated)) set('Duplicada', 'La misma observación ya aparece en este archivo.');
        else if (matches.length > 1) set('Ambigua', 'El identificador de agente no es único en esta fuente.');
        else if (!matches.length && names.has(normalizeKey(values.hostname)) && !(values.assetId && names.get(normalizeKey(values.hostname))!.some(e=>normalizeKey(e.source)===normalizeKey(source) && e.assetId===values.assetId))) set('Ambigua', 'Agente desconocido con hostname existente y sin activo común identificado. Revisa fuente e ID de activo antes de dar de alta.');
        else if (matches[0] && values.assetId && matches[0].assetId && values.assetId !== matches[0].assetId) set('Ambigua', 'El activo informado contradice el del agente identificado.');
        else if (matches[0] && (() => {
          const e = matches[0];
          const existing = e.observations.filter(o => Date.parse(o.observedAt) === Date.parse(observed)).flatMap(o => o.snapshot ? [o.snapshot] : []);
          if (Date.parse(e.observedAt) === Date.parse(observed)) existing.push(e);
          return existing.some(snapshot => (['hostname', 'assetId', 'platform', 'version', 'connection', 'health', 'lastSeen'] as const).some(field => values[field] && snapshot[field] && (field === 'lastSeen' ? Date.parse(values[field]!) !== Date.parse(snapshot[field]) : normalizeKey(values[field]!) !== normalizeKey(snapshot[field]))));
        })()) set('Ambigua', 'Hay evidencia registrada con datos distintos para ese mismo momento. Revisa la corrección sin sobrescribir su historial.');
        else {
          const endpoint = matches[0]; result.targetId = endpoint?.id || '';
          const key = observationKey({ agentId: endpoint?.agentId || values.agentId, ip, observedAt: observed, user: values.username || '', context: 'No informado', source: endpoint?.source || source });
          if (observations.has(key)) set('Sin cambios', 'Esta observación ya está registrada. No se repetirá el agente ni el historial de IP.');
          else { set(endpoint ? 'Observación propuesta' : 'Alta propuesta', endpoint ? (endpoint.observedAt && Date.parse(observed) < Date.parse(endpoint.observedAt) ? 'Observación histórica: no sustituirá el estado más reciente.' : 'Nueva evidencia para el agente identificado; no cierra otras IP.') : 'Nuevo registro de agente. La instalación y la compatibilidad quedan sin verificar.'); result.eligible = true; }
          observations.add(key);
        }
        seen.add(repeated);
      }
    }
    results.push(result); if ((i + 1) % 1000 === 0) progress(i + 1);
  }
  progress(rows.length); return results;
}
export function csvCell(value: unknown): string {
  let text = String(value ?? ''); if (/^[\s\uFEFF]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
