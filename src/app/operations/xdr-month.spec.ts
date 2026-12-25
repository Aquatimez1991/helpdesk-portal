import { TestBed } from '@angular/core/testing';
import { OperationStore, OPERATIONS_API } from './operation.store';
import { equipmentGroups, monthLabel, validMonth, XdrMonthRecord, yearMonths } from './xdr-month.model';
import { compareCsv, parseCsv } from './csv-engine';
import { SessionState } from '../core/session-state';
describe('XDR independent monthly periods', () => {
  let store:OperationStore;
  beforeEach(() => {TestBed.configureTestingModule({providers:[{provide:OPERATIONS_API,useValue:false}]});store=TestBed.inject(OperationStore);TestBed.tick();});
  afterEach(() => TestBed.resetTestingModule());
  const draft = (month:string,count:number,id='new-month'):Omit<XdrMonthRecord,'equipment'|'events'> => ({id,month,installedCount:count,mode:'reported-total',source:'Reporte sintético de prueba',reportDate:'',notes:''});
  it('keeps monthly totals independent instead of summing them into an installed inventory', () => {
    store.saveXdrMonth(draft('2025-12',12),'Declaración de diciembre de prueba');
    store.saveXdrMonth(draft('2026-01',15,'another-month'),'Declaración de enero de prueba');
    expect(yearMonths('2025',store.xdrMonths())[11].count).toBe(12);
    expect(yearMonths('2026',store.xdrMonths())[0].count).toBe(15);
    expect(store.xdrMonths().find(p => p.month==='2025-12')?.installedCount).toBe(12);
  });
  it('distinguishes an explicit zero count from an unknown month without fabricating dates', () => {
    store.saveXdrMonth(draft('2026-01',0),'Reporte explícito con cantidad cero');
    const months=yearMonths('2026',store.xdrMonths());
    expect(months[0].count).toBe(0);expect(months[1].count).toBeNull();
    expect(store.xdrMonths().find(p => p.month==='2026-01')?.reportDate).toBe('');
  });
  it('rejects duplicate months and invalid totals atomically', () => {
    const before=structuredClone(store.xdrMonths());
    expect(() => store.saveXdrMonth(draft('2026-10',8),'Mes repetido de prueba')).toThrow(/ya tiene/);
    for(const count of [-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])expect(() => store.saveXdrMonth(draft('2026-01',count),'Cantidad inválida de prueba')).toThrow(/entero/);
    expect(() => store.saveXdrMonth(draft('2026-13',1),'Mes inválido de prueba')).toThrow(/mes/);
    expect(store.xdrMonths()).toEqual(before);
    expect(validMonth('2026-01')).toBe(true);expect(validMonth('0000-01')).toBe(false);expect(monthLabel('2026-01')).toContain('enero');
  });
  it('retains the old quantity and reason when correcting a month, without moving it to another period', () => {
    const original=store.xdrMonths()[0];
    store.saveXdrMonth({...original,installedCount:9},'Corrección respaldada por reporte de ejemplo');
    const next=store.xdrMonths().find(p => p.id===original.id)!;
    expect(next.events.at(-1)?.before).toMatchObject({installedCount:4});expect(next.events.at(-1)?.after).toMatchObject({installedCount:9});
    expect(next.events.at(-1)?.actor).toContain('simulado');expect(store.xdrMonths()).toHaveLength(3);
    expect(() => store.saveXdrMonth({...next,month:'2025-02'},'Intento de mover un registro')).toThrow(/no se puede cambiar/);
  });
  it('counts two agents of one explicit asset as one device; hostname and IP do not establish identity', () => {
    const grouped=equipmentGroups(store.endpoints());const same=grouped.find(g => g.assetId==='ACTIVO-DEMO-01')!;
    expect(same.agentIds).toHaveLength(2);
    store.saveXdrMonth({...draft('2026-01',999),mode:'inventory-selection'},'Instalación declarada para el activo',[same.key,same.key]);
    expect(store.xdrMonths().find(p => p.month==='2026-01')?.installedCount).toBe(1);
    const original=store.endpoints()[0];
    const groups=equipmentGroups([original,{...original,id:'another',assetId:'OTHER-ASSET'},{...original,id:'no-asset',assetId:''}]);
    expect(groups).toHaveLength(2);
  });
  it('does not accept unidentified or stale selections', () => {
    expect(() => store.saveXdrMonth({...draft('2026-01',0),mode:'inventory-selection'},'Selección vacía de prueba',[])).toThrow(/Selecciona/);
    expect(() => store.saveXdrMonth({...draft('2026-01',0),mode:'inventory-selection'},'Selección desconocida de prueba',['unknown'])).toThrow(/Selecciona/);
    expect(store.xdrMonths()).toHaveLength(3);
  });
  it('preserves the monthly snapshot when later CSV observations change the current agent', () => {
    const group=equipmentGroups(store.endpoints()).find(g => g.assetId==='ACTIVO-DEMO-01')!;
    store.saveXdrMonth({...draft('2026-01',0),mode:'inventory-selection'},'Corte conservado del equipo de prueba',[group.key]);
    const before=structuredClone(store.xdrMonths());
    const mapping={agentId:0,hostname:1,ip:2,observedAt:3};
    const rows=parseCsv('agent;host;ip;date\nAG-DEMO-001;HOST-NUEVO;192.0.2.50;2026-12-01T15:00:00Z',';').rows;
    const results=compareCsv(rows,{operation:'xdr',mapping,source:'Laboratorio sintético',observedAt:'',reference:store.reference()});
    store.confirmBatch({id:'later-batch',file:'synthetic.csv',source:'Laboratorio sintético',observedAt:'',receivedAt:'2026-12-02T15:00:00Z',referenceRevision:store.revision(),mapping,operation:'xdr',total:1,counts:{},applied:0,actor:'',reason:'Nueva evidencia posterior al corte',status:'Confirmado en prototipo'},results);
    expect(store.endpoints()[0].hostname).toBe('HOST-NUEVO');expect(store.xdrMonths()).toEqual(before);
    expect(store.xdrMonths().find(p => p.month==='2026-01')?.equipment[0].hostnames).toContain('HOST-DEMO-01');
  });
  it('requires a source and valid report date and clears monthly changes with the session', () => {
    expect(() => store.saveXdrMonth({...draft('2026-01',2),source:''},'Sin fuente de prueba')).toThrow(/fuente/);
    expect(() => store.saveXdrMonth({...draft('2026-01',2),reportDate:'2026-02-30'},'Fecha inválida de prueba')).toThrow(/fecha/);
    store.saveXdrMonth(draft('2026-01',2),'Reporte temporal de prueba');
    TestBed.inject(SessionState).user.set({id:'other',name:'Prueba',email:'test@example.com',role:'VIEWER',active:true,mustChangePassword:false,initials:'P',color:'teal'});TestBed.tick();
    expect(store.xdrMonths().some(p => p.month==='2026-01')).toBe(false);
  });
});
