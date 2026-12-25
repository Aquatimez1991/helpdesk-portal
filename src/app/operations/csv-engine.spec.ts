import { compareCsv, csvCell, normalizeIp, normalizeTimestamp, parseCsv } from './csv-engine';
import { createPrototypeData } from './operation.fixtures';
import { ColumnMap, ComparisonReference } from './operation.model';
const reference = (): ComparisonReference => ({ ...createPrototypeData(), revision: 1, capturedAt: '2026-11-04T15:00:00Z' });
const vpnMap: ColumnMap = { sourceId: 0, username: 1, domain: 2, email: 3, name: 4 };
const xdrMap: ColumnMap = { agentId: 0, hostname: 1, ip: 2, observedAt: 3, username: 4 };
describe('CSV parsing and identity reconciliation', () => {
  it('keeps another installation of an explicitly identified asset separate for review',()=>{
    const ref=reference();const known=ref.endpoints[0];const mapping:ColumnMap={agentId:0,assetId:1,hostname:2,ip:3,observedAt:4};
    const rows=parseCsv(`agent;asset;host;ip;at\nNEW-AGENT;${known.assetId};${known.hostname};192.0.2.99;2026-11-04T15:00:00Z\nUNIDENTIFIED;;${known.hostname};192.0.2.98;2026-11-04T15:00:00Z`,';').rows;
    const results=compareCsv(rows,{operation:'xdr',source:known.source,observedAt:'',mapping,reference:ref});expect(results[0].category).toBe('Alta propuesta');expect(results[0].targetId).toBe('');expect(results[1].category).toBe('Ambigua');
  });
  it('preserves leading zeroes, quoted separators, escaped quotes, BOM and multiline fields', () => {
    const parsed = parseCsv('\uFEFFid;name;description\r\n001;"Persona; Demo";"Línea 1\nLínea ""2"""\r\n', ';');
    expect(parsed.headers).toEqual(['id','name','description']);
    expect(parsed.rows[0].cells).toEqual(['001','Persona; Demo','Línea 1\nLínea "2"']);
    expect(parsed.rows[0].line).toBe(2); expect(parsed.rows[0].error).toBe('');
  });
  it('reports malformed rows and rejects duplicate or empty headers, not a zero-match success', () => {
    expect(parseCsv('id;name\n1\n2;"open', ';').rows.every(r => r.error)).toBe(true);
    expect(() => parseCsv('name;NAME\na;b', ';')).toThrow(/repetidos/);
    expect(() => parseCsv('id;\n1;2', ';')).toThrow(/vacíos/);
    expect(() => parseCsv('id;name', ';')).toThrow(/filas/);
  });
  it('distinguishes known VPN, known identity without assignment, unresolved name and missing identity', () => {
    const rows = parseCsv('id;user;domain;mail;name\n001;PDEMO;laboratorio.example;pdemo@laboratorio.example;Persona Demo\n002;pdemo2;laboratorio.example;pdemo2@laboratorio.example;Persona Demo\n;;;;Persona Demo\n099;nuevo;laboratorio.example;;Persona Nueva\n001;pdemo;laboratorio.example;;Persona Demo', ';').rows;
    const results = compareCsv(rows, { operation: 'vpn', source: 'Laboratorio sintético', observedAt: '', mapping: vpnMap, reference: reference() });
    expect(results.map(r => r.category)).toEqual(['VPN registrada','Sin VPN registrada','Ambigua','No localizada','Duplicada']);
    expect(results.every(r => !r.eligible)).toBe(true); expect(results[0].original[1]).toBe('PDEMO');
  });
  it('does not accept contradictory stable keys or strip domains or leading zeroes', () => {
    const parsed = parseCsv('id;user;domain;mail;name\n001;pdemo2;laboratorio.example;;Persona Demo\n1;;;;\n;pdemo;otro.example;;', ';');
    expect(compareCsv(parsed.rows, { operation: 'vpn', source: 'Laboratorio sintético', observedAt: '', mapping: vpnMap, reference: reference() }).map(r => r.category)).toEqual(['Ambigua','No localizada','No localizada']);
  });
  it('requires unique keys in the reference rather than picking the first identity', () => {
    const ref = reference(); ref.identities.push({ ...ref.identities[0], id: 'ambiguous' });
    const rows = parseCsv('id;user;domain;mail;name\n001;;;;', ';').rows;
    expect(compareCsv(rows, { operation: 'vpn', source: 'Laboratorio sintético', observedAt: '', mapping: vpnMap, reference: ref })[0].category).toBe('Ambigua');
  });
  it('validates source timestamps with timezone and IP values without inventing time', () => {
    expect(normalizeTimestamp('2026-10-30T10:00:00-05:00')).toBe('2026-10-30T15:00:00.000Z');
    expect(normalizeTimestamp('2026-02-30T00:00:00Z')).toBeNull();
    expect(normalizeTimestamp('2026-10-30 10:00')).toBeNull();
    expect(normalizeIp('192.0.2.1')).toBe('192.0.2.1'); expect(normalizeIp('256.1.1.1')).toBeNull();
    expect(normalizeIp('001.1.1.1')).toBeNull(); expect(normalizeIp('2001:DB8::1')).toBe('2001:db8::1');
  });
  it('separates new, historical, repeated, duplicate-hostname and invalid XDR evidence', () => {
    const rows = parseCsv('agent;host;ip;at;user\nAG-DEMO-001;HOST-DEMO-01;192.0.2.5;2026-10-01T15:00:00Z;pdemo\nAG-NEW;NEW-HOST;192.0.2.6;2026-10-30T15:00:00Z;\nAG-NEW;NEW-HOST;192.0.2.6;2026-10-30T15:00:00Z;\nAG-REINSTALL;HOST-DEMO-01;192.0.2.7;2026-10-30T15:00:00Z;\nAG-BAD;BAD;999.0.0.0;2026-10-30T15:00:00Z;\nAG-DEMO-001;HOST-DEMO-01;192.0.2.10;2026-10-28T15:00:00Z;pdemo', ';').rows;
    const results = compareCsv(rows, { operation: 'xdr', source: 'Laboratorio sintético', observedAt: '', mapping: xdrMap, reference: reference() });
    expect(results.map(r => r.category)).toEqual(['Observación propuesta','Alta propuesta','Duplicada','Ambigua','Inválida','Sin cambios']);
    expect(results[0].reason).toContain('histórica'); expect(results.filter(r => r.eligible)).toHaveLength(2);
  });
  it('processes a synthetic large list with actual progress and keeps one result per row', () => {
    let processed = 0;
    const parsed = parseCsv('id;user;domain;mail;name\n' + Array.from({length:20000}, (_, i) => `id-${i};u${i};laboratorio.example;;`).join('\n'), ';');
    const results = compareCsv(parsed.rows, { operation: 'vpn', source: 'Laboratorio sintético', observedAt: '', mapping: vpnMap, reference: reference() }, n => processed = n);
    expect(results).toHaveLength(20000); expect(processed).toBe(20000); expect(results.every(r => r.category === 'No localizada')).toBe(true);
  });
  it('neutralizes spreadsheet formulas and escapes quotes without executing cell contents', () => {
    expect(csvCell(' =HYPERLINK("x")')).toBe('"\' =HYPERLINK(""x"")"'); expect(csvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
  });
  it('quarantines contradictory states for the same agent and source observation time', () => {
    const rows = parseCsv('agent;host;ip;at;user\nNEW;HOST-A;192.0.2.1;2026-11-01T15:00:00Z;demo\nNEW;HOST-B;192.0.2.2;2026-11-01T10:00:00-05:00;demo', ';').rows;
    const results = compareCsv(rows, { operation: 'xdr', source: 'Laboratorio sintético', observedAt: '', mapping: xdrMap, reference: reference() });
    expect(results.every(r => r.category === 'Ambigua' && !r.eligible)).toBe(true);
  });
  it('requires review for a correction to already recorded state at the same observation time', () => {
    const rows = parseCsv('agent;host;ip;at;user;version\nAG-DEMO-001;HOST-DEMO-01;192.0.2.20;2026-10-29T15:00:00Z;aejemplo;8.10', ';').rows;
    const result = compareCsv(rows, { operation: 'xdr', source: 'Laboratorio sintético', observedAt: '', mapping: { ...xdrMap, version: 5 }, reference: reference() })[0];
    expect(result.category).toBe('Ambigua'); expect(result.eligible).toBe(false);
  });
});
