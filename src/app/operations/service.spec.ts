import { TestBed } from '@angular/core/testing';
import { OperationStore, OPERATIONS_API } from './operation.store';
import { ServiceRefreshPlan, serviceUrl, validInterval } from './service.model';
import { SessionState } from '../core/session-state';
describe('Service panel URL and refresh semantics',()=>{
  it('accepts internal HTTP/HTTPS URLs but rejects executable schemes and embedded credentials',()=>{
    expect(serviceUrl('http://intranet:8080/module')).toBe('http://intranet:8080/module');
    expect(serviceUrl('https://192.0.2.10/')).toBe('https://192.0.2.10/');
    for(const url of ['javascript:alert(1)','data:text/html,test','file:///C:/x','ftp://intranet/file','//intranet/','https://user:secret@intranet/','https://internal/\npath'])expect(()=>serviceUrl(url)).toThrow();
  });
  it('refreshes at 1 or 5 minutes, without a catch-up burst after delayed ticks',()=>{
    const plan=new ServiceRefreshPlan(1);plan.start(1000);
    expect(plan.tick(60999,true)).toBe(false);expect(plan.tick(61000,true)).toBe(true);expect(plan.nextAt).toBe(121000);
    expect(plan.tick(900000,true)).toBe(true);expect(plan.tick(900000,true)).toBe(false);
    plan.configure(5,900000);expect(plan.tick(1199999,true)).toBe(false);expect(plan.tick(1200000,true)).toBe(true);
  });
  it('manual mode, stopped views and hidden tabs do not schedule refreshes',()=>{
    const manual=new ServiceRefreshPlan(0);manual.start(0);expect(manual.nextAt).toBeNull();expect(manual.tick(600000,true)).toBe(false);
    const plan=new ServiceRefreshPlan(1);plan.start(0);expect(plan.tick(60000,false)).toBe(false);expect(plan.tick(90000,true)).toBe(false);expect(plan.nextAt).toBe(150000);
    plan.stop();expect(plan.nextAt).toBeNull();expect(plan.tick(999999,true)).toBe(false);
    expect(validInterval(-1)).toBe(false);expect(validInterval(0.5)).toBe(false);expect(validInterval(Infinity)).toBe(false);
  });
});
describe('Service configuration and visual observations',()=>{
  let store:OperationStore;
  beforeEach(()=>{TestBed.configureTestingModule({providers:[{provide:OPERATIONS_API,useValue:false}]});store=TestBed.inject(OperationStore);TestBed.tick();});
  afterEach(()=>TestBed.resetTestingModule());
  it('records a URL and responsible owner without assigning automatic availability',()=>{
    const source=store.services()[0];store.saveService({...source,id:'service-test',mode:'url',name:'Servicio de prueba',url:'http://intranet:8080/portal',owner:'Responsable QA'},'Registro sintético del servicio');
    const service=store.services().find(s=>s.id==='service-test')!;expect(service.observation).toBeNull();expect(service.owner).toBe('Responsable QA');expect(service.events.at(-1)?.after).toMatchObject({mode:'url'});
    const count=store.services().length;expect(()=>store.saveService({...service,url:'javascript:alert(1)'},'URL inválida de prueba')).toThrow();expect(store.services()).toHaveLength(count);
  });
  it('keeps URL configuration and manual observations in separate history; URL changes clear the old observation',()=>{
    const original=store.services()[0];store.observeService(original.id,'Inconcluso','La vista requiere autenticación.','Revisión visual de prueba');
    store.setServiceInterval(original.id,5);expect(store.services().find(s=>s.id===original.id)?.observation?.status).toBe('Inconcluso');
    const service=store.services().find(s=>s.id===original.id)!;store.saveService({...service,url:'https://other.interno.example/'},'Cambio de URL del servicio');
    const updated=store.services().find(s=>s.id===original.id)!;expect(updated.observation).toBeNull();expect(updated.events.some(e=>e.action==='Revisión visual declarada del servicio')).toBe(true);
  });
  it('preserves retired service history and clears temporary service settings on session change',()=>{
    const original=store.services()[0];store.saveService({...original,status:'Retirado'},'Retiro del panel de prueba');expect(store.services().find(s=>s.id===original.id)?.status).toBe('Retirado');
    TestBed.inject(SessionState).user.set({id:'other',name:'Prueba',email:'test@example.com',role:'VIEWER',active:true,mustChangePassword:false,initials:'P',color:'teal'});TestBed.tick();
    expect(store.services()[0].status).toBe('Registrado');
  });
});
