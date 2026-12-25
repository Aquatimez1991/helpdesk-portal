import { TestBed } from '@angular/core/testing';
import { SessionState } from '../core/session-state';
import { OperationStore, OPERATIONS_API } from './operation.store';
import { compareCsv, parseCsv } from './csv-engine';
import { ColumnMap, compareVersions, ImportBatch, latestReports } from './operation.model';
describe('Operation prototype traceability', () => {
  let store: OperationStore;
  const mapping: ColumnMap = { agentId: 0, hostname: 1, ip: 2, observedAt: 3, username: 4, version: 5 };
  beforeEach(() => { TestBed.configureTestingModule({providers:[{provide:OPERATIONS_API,useValue:false}]}); store = TestBed.inject(OperationStore); TestBed.tick(); });
  afterEach(() => TestBed.resetTestingModule());
  const batch = (): ImportBatch => ({ id: 'batch-test', file: 'synthetic.csv', source: 'Laboratorio sintético', receivedAt: new Date().toISOString(), observedAt: '', referenceRevision: store.revision(), mapping, operation: 'xdr', total: 3, counts: {}, applied: 0, actor: '', reason: 'Prueba sintética de conciliación', status: 'Confirmado en prototipo' });
  it('applies only explicitly passed proposals; historical rows never roll back current state', () => {
    const before = structuredClone(store.endpoints());
    const rows = parseCsv('agent;host;ip;at;user;version\nAG-DEMO-001;HOST-DEMO-01;192.0.2.5;2026-10-01T15:00:00Z;pdemo;8.0\nNEW;NEW-HOST;192.0.2.9;2026-10-30T15:00:00Z;demo;8.10\nNEW;NEW-HOST;192.0.2.10;2026-10-31T15:00:00Z;demo;8.11', ';').rows;
    const results = compareCsv(rows, { operation: 'xdr', mapping, source: 'Laboratorio sintético', observedAt: '', reference: store.reference() });
    expect(store.endpoints()).toEqual(before);
    store.confirmBatch(batch(), results);
    const old = store.endpoints().find(e => e.agentId === 'AG-DEMO-001')!;
    expect(old.version).toBe('8.9.0'); expect(old.observedAt).toBe('2026-10-29T15:00:00Z'); expect(old.observations).toHaveLength(3);
    expect(store.endpoints().filter(e => e.agentId === 'NEW')).toHaveLength(1);
    expect(store.endpoints().find(e => e.agentId === 'NEW')!.observations).toHaveLength(2);
    const repeated = compareCsv(rows, { operation: 'xdr', mapping, source: 'Laboratorio sintético', observedAt: '', reference: store.reference() });
    expect(repeated.every(r => r.category === 'Sin cambios')).toBe(true);
  });
  it('rejects a stale reference atomically before applying any proposal', () => {
    const snapshot = batch();
    store.reviewEndpoint('endpoint-1','Evidencia insuficiente','Revisión de prueba por conflicto');
    const before = structuredClone(store.endpoints());
    expect(() => store.confirmBatch(snapshot, [])).toThrow(/inventario cambió/);
    expect(store.endpoints()).toEqual(before); expect(store.batches()).toHaveLength(0);
  });
  it('retiring Internet preserves the internal publication and its dates', () => {
    store.retirePublication('app-1','pub-2','2026-11-04','Retiro de prueba de publicación externa');
    const app = store.applications()[0];
    expect(app.status).toBe('Registrada'); expect(app.publications[0].status).toBe('Registrada');
    expect(app.publications[1].retiredAt).toBe('2026-11-04'); expect(app.events.at(-1)?.reason).toContain('2026-11-04');
  });
  it('a duplicate review preserves both installations and IP history', () => {
    const before = store.endpoints()[0].observations;
    store.reviewEndpoint('endpoint-2','Retiro propuesto','Evidencia revisada de laboratorio');
    expect(store.endpoints().filter(e => e.hostname === 'HOST-DEMO-01')).toHaveLength(2);
    expect(store.endpoints()[0].observations).toEqual(before); expect(store.endpoints()[1].events.at(-1)?.actor).toContain('simulado');
  });
  it('clears imported prototype state on logout without touching business data', () => {
    store.addGroup('Grupo temporal','Ejemplo','Prueba de separación de datos'); expect(store.groups()).toHaveLength(3);
    const session = TestBed.inject(SessionState);
    session.user.set({id:'test',name:'Test',email:'test@example.com',role:'VIEWER',active:true,mustChangePassword:false,initials:'T',color:'teal'}); TestBed.tick();
    expect(store.groups()).toHaveLength(2);
    store.addGroup('Otro','Ejemplo','Registro temporal de prueba'); session.user.set(null); TestBed.tick();
    expect(store.groups()).toHaveLength(2); expect(store.batches()).toHaveLength(0);
  });
  it('compares version components numerically and latest reports by date and exact scope', () => {
    expect(compareVersions('8.9','8.10')).toBe(-1); expect(compareVersions('8.10.0','8.10')).toBe(0); expect(compareVersions('8.10-beta','8.10')).toBeNull();
    const reports = store.applications()[0].reports; expect(latestReports([...reports].reverse(), reports[0].scope)[0].id).toBe('report-2');
    expect(latestReports(reports, 'otro alcance')).toEqual([]);
  });
});
