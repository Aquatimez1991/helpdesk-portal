import { TestBed } from '@angular/core/testing';
import { OperationStore, OPERATIONS_API } from './operation.store';
import { ContractDocument, deliveryTiming, validDate } from './contract.model';
import { SessionState } from '../core/session-state';
describe('Contract prototype integrity', () => {
  let store: OperationStore;
  beforeEach(() => { TestBed.configureTestingModule({providers:[{provide:OPERATIONS_API,useValue:false}]}); store = TestBed.inject(OperationStore); TestBed.tick(); });
  afterEach(() => TestBed.resetTestingModule());
  const document = (id: string): ContractDocument => ({id,title:'Documento de prueba',kind:'Entregable',version:'1',supersedesId:'',reference:'REF-PRUEBA',issuedAt:'2026-11-04',author:'Equipo sintético',deliverableId:'delivery-1',reportId:'execution-1',fileName:'',bytes:null,mime:''});
  it('rejects invalid contract chronology or missing supplier without partial changes', () => {
    const before = structuredClone(store.contracts());
    expect(() => store.saveContract({...before[0],endsAt:'2026-09-01'},'Prueba de cronología inválida')).toThrow(/término/);
    expect(() => store.saveContract({...before[0],supplierId:'missing'},'Prueba de referencia inválida')).toThrow(/proveedor/);
    expect(store.contracts()).toEqual(before);
    expect(validDate('2026-02-30')).toBe(false); expect(validDate('2028-02-29')).toBe(true);
  });
  it('requires receipt, reviewer and acceptance date for conformity, and notes for observations', () => {
    const contract = store.contracts()[0]; const delivery = contract.deliverables[2];
    expect(() => store.saveDeliverable(contract.id,{...delivery,status:'Conforme'},'Conformidad de ejemplo sin datos')).toThrow(/recepción/);
    expect(() => store.saveDeliverable(contract.id,{...delivery,status:'Conforme',receivedAt:'2026-11-03'},'Conformidad incompleta de prueba')).toThrow(/revisor/);
    expect(() => store.saveDeliverable(contract.id,{...delivery,status:'Observado',receivedAt:'2026-11-03'},'Observación incompleta de prueba')).toThrow(/observaciones/);
    expect(store.contracts()[0].deliverables[2].status).toBe('Pendiente');
  });
  it('retains previous deadlines and conformity when rescheduling or reopening a deliverable', () => {
    const contract = store.contracts()[0]; const delivery = contract.deliverables[1];
    store.saveDeliverable(contract.id,{...delivery,status:'En revisión',acceptedAt:'',dueAt:'2026-11-12'},'Reapertura y reprogramación de ejemplo');
    const event = store.contracts()[0].events.at(-1)!;
    expect(event.before).toMatchObject({dueAt:'2026-10-02',status:'Conforme',acceptedAt:'2026-10-03'});
    expect(event.after).toMatchObject({dueAt:'2026-11-12',status:'En revisión',acceptedAt:''});
    expect(event.actor).toContain('simulado');
  });
  it('records execution reports without changing delivery acceptance; rejects reversed periods and cross-contract links', () => {
    const contract = store.contracts()[0]; const report = {...contract.reports[0],id:'new-report',reference:'INF-PRUEBA'};
    store.saveExecutionReport(contract.id,report,'Informe adicional de ejecución');
    expect(store.contracts()[0].deliverables[0].status).toBe('Observado');
    expect(() => store.saveExecutionReport('contract-2',report,'Prueba de referencia externa')).toThrow(/pertenecer/);
    expect(() => store.saveExecutionReport(contract.id,{...report,from:'2026-11-30',to:'2026-11-01'},'Prueba de período inválido')).toThrow(/período/);
  });
  it('keeps previous document versions and exact local files, then clears them on reset', async () => {
    const file = new File(['contenido sintético'],'prueba.txt',{type:'text/plain'});
    store.addContractDocument('contract-1',document('doc-test-1'),'Primer archivo de prueba',file);
    store.addContractDocument('contract-1',{...document('doc-test-2'),version:'2',supersedesId:'doc-test-1'},'Segunda versión sin reemplazar la anterior');
    expect(store.contracts()[0].documents).toHaveLength(4);
    expect(store.contractFile('doc-test-1')).toBe(file); expect(store.contractFile('doc-test-2')).toBeUndefined();
    expect(store.contracts()[0].documents.at(-2)?.bytes).toBe(file.size);
    const before = store.contracts()[0].documents.length;
    expect(() => store.addContractDocument('contract-1',{...document('invalid'),version:'1',supersedesId:'doc-test-1'},'No repetir la misma versión')).toThrow(/versión diferente/);
    expect(store.contracts()[0].documents).toHaveLength(before);
    store.reset(); expect(store.contractFile('doc-test-1')).toBeUndefined(); expect(store.contracts()[0].documents).toHaveLength(2);
  });
  it('does not close child records or lose documents when a contract or supplier changes', () => {
    const original = structuredClone(store.contracts()[0]);
    store.saveContract({...original,status:'Finalizado',deliverables:[],reports:[],documents:[]},'Cierre declarado del contrato de prueba');
    expect(store.contracts()[0].deliverables).toEqual(original.deliverables); expect(store.contracts()[0].documents).toEqual(original.documents);
    store.saveSupplier({...store.suppliers()[0],contact:'Otro contacto de ejemplo'},'Cambio de contacto del proveedor');
    expect(store.contracts()[0].supplierId).toBe(original.supplierId);
    expect(store.suppliers()[0].events.at(-1)?.before).toMatchObject({contact:'Coordinación de servicio de ejemplo'});
  });
  it('distinguishes missed planned dates from received, cancelled and unknown deadlines without inventing breach', () => {
    const delivery = store.contracts()[0].deliverables[2];
    expect(deliveryTiming(delivery,'2026-11-04')).toBe('Fecha de entrega superada');
    expect(deliveryTiming({...delivery,dueAt:''},'2026-11-04')).toBe('Plazo no informado');
    expect(deliveryTiming({...delivery,receivedAt:'2026-11-03'},'2026-11-04')).toContain('Recepción registrada');
    expect(deliveryTiming({...delivery,status:'Cancelado'},'2026-11-04')).toBe('Sin entrega pendiente');
  });
  it('clears contract records and local attachments when the session changes', () => {
    store.addContractDocument('contract-1',document('local-session'),'Archivo temporal por sesión',new File(['demo'],'demo.txt'));
    TestBed.inject(SessionState).user.set({id:'other',name:'Prueba',email:'test@example.com',role:'VIEWER',active:true,mustChangePassword:false,initials:'P',color:'teal'});TestBed.tick();
    expect(store.contractFile('local-session')).toBeUndefined(); expect(store.contracts()[0].documents.some(d => d.id === 'local-session')).toBe(false);
  });
});
