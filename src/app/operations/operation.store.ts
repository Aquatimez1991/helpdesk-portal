import { computed, effect, inject, Injectable, InjectionToken, signal, untracked } from '@angular/core';
import { ApiClient } from '../core/api-client';
import { SessionState } from '../core/session-state';
import { createPrototypeData } from './operation.fixtures';
import { equipmentGroups, validMonth, XdrMonthRecord } from './xdr-month.model';
import { ServiceObservation, ServiceRecord, serviceUrl, validateService, validInterval } from './service.model';
import { ContractDeliverable, ContractDocument, ContractRecord, ExecutionReport, Supplier, validDate, validateContract, validateDeliverable } from './contract.model';
import { AccessRecord, AnalysisReport, ApplicationRecord, ComparisonReference, ComparisonResult, EndpointRecord, Identity, ImportBatch, IpObservation, normalizeKey, observationKey, PrototypeData, Publication, TraceEvent } from './operation.model';

/** False is used only by isolated fixture tests; the application always uses the API. */
export const OPERATIONS_API = new InjectionToken<boolean>('Operations API', {providedIn:'root',factory:()=>true});
interface OperationSnapshot {data:PrototypeData; revision:number; batches:ImportBatch[];}
const emptyData = ():PrototypeData => ({identities:[],groups:[],access:[],servers:[],applications:[],endpoints:[],suppliers:[],contracts:[],xdrMonths:[],services:[]});

@Injectable({ providedIn: 'root' })
export class OperationStore {
  private readonly session = inject(SessionState);
  readonly backend = inject(OPERATIONS_API);
  private readonly api = this.backend ? inject(ApiClient) : null;
  private readonly data = signal(this.backend ? emptyData() : createPrototypeData());
  readonly loading = signal(false); readonly loaded = signal(false); readonly busy = signal(false); readonly error = signal('');
  readonly canWrite = computed(()=>!this.backend || (this.loaded() && this.session.canWrite() && !this.busy() && !this.loading() && !this.error()));
  private generation=0;
  readonly revision = signal(1);
  readonly batches = signal<ImportBatch[]>([]);
  readonly message = signal('');
  readonly identities = computed(() => this.data().identities);
  readonly groups = computed(() => this.data().groups);
  readonly access = computed(() => this.data().access);
  readonly applications = computed(() => this.data().applications);
  readonly servers = computed(() => this.data().servers);
  readonly endpoints = computed(() => this.data().endpoints);
  readonly services = computed(() => [...this.data().services].sort((a,b) => a.position-b.position || a.name.localeCompare(b.name)));
  readonly xdrMonths = computed(() => [...this.data().xdrMonths].sort((a,b) => a.month.localeCompare(b.month)));
  readonly suppliers = computed(() => this.data().suppliers);
  readonly contracts = computed(() => this.data().contracts);
  private readonly contractFiles = new Map<string, File>();
  get actor() {return this.backend ? this.session.user()?.name || 'Usuario autenticado' : 'Revisor del prototipo (simulado)';}
  constructor() { effect(() => { const user=this.session.user(); untracked(()=>{this.clear(); if(this.backend && user && !user.mustChangePassword)void this.load();}); }); }
  private clear() { this.generation++;this.data.set(this.backend ? emptyData() : createPrototypeData());this.contractFiles.clear();this.batches.set([]);this.loaded.set(!this.backend);this.loading.set(false);this.busy.set(false);this.error.set('');this.message.set('');this.revision.update(n=>n+1); }
  reset() {if(this.backend){void this.load();return;}this.clear();}
  private accept(snapshot:OperationSnapshot) {this.data.set(snapshot.data);this.revision.set(snapshot.revision);this.batches.set(snapshot.batches);this.loaded.set(true);}
  async load() {
    if(!this.backend || !this.session.user() || this.session.user()?.mustChangePassword || this.busy())return;
    const generation=++this.generation;this.loading.set(true);this.error.set('');
    try {const snapshot=await this.api!.request<OperationSnapshot>('GET','/operations');if(generation===this.generation)this.accept(snapshot);}
    catch(e){if(generation===this.generation)this.error.set(e instanceof Error ? e.message : 'No se pudieron cargar los módulos.');}
    finally{if(generation===this.generation)this.loading.set(false);}
  }
  private known(id:string) {return Object.values(this.data()).some(records=>records.some((r:{id:string})=>r.id===id || ['deliverables','reports','documents','publications'].some(key=>((r as unknown as Record<string,{id:string}[]>)[key] || []).some(child=>child.id===id))));}
  private async write(type:string,data:object,reason:string,id='',parentId='',file?:File,version=this.revision()) {
    if(!this.canWrite())throw new Error('Espera a que terminen las operaciones y comprueba tus permisos de edición.');
    const generation=this.generation;this.busy.set(true);this.message.set('');
    try {
      const command={type,data,reason,id,parentId,version};let body:unknown=command,path='/operations/commands';
      if(type==='addContractDocument'){const form=new FormData();form.append('command',JSON.stringify(command));if(file)form.append('file',file);body=form;path='/operations/documents';}
      const snapshot=await this.api!.request<OperationSnapshot>('POST',path,body);
      if(generation===this.generation){this.accept(snapshot);this.message.set('Registro guardado en el servidor.');}
    }finally{if(generation===this.generation)this.busy.set(false);}
  }
  private persist(type:string,record:object,reason:string,parentId='',file?:File) {
    const data={...record} as Record<string,unknown>;const id=typeof data['id']==='string' && this.known(data['id']) ? data['id'] : '';
    for(const key of ['id','events','equipment','publications','reports','deliverables','documents','effective','observation','lastCheck','fileName','bytes','mime'])delete data[key];
    if(Array.isArray(data['observations']))delete data['observations'];
    if(Array.isArray(data['findings']))data['findings']=data['findings'].map(({id:_,...finding})=>finding);
    return this.write(type,data,reason,id,parentId,file);
  }
  saveIdentity(record:Omit<Identity,'id'>,reason:string) {return this.write('saveIdentity',record,reason);}
  async checkService(id:string) {
    if(!this.canWrite())throw new Error('Espera a que terminen las operaciones y comprueba tus permisos.');
    const generation=this.generation;this.busy.set(true);
    try{const snapshot=await this.api!.request<OperationSnapshot>('POST',`/operations/services/${encodeURIComponent(id)}/check`,{});if(generation===this.generation)this.accept(snapshot);}
    finally{if(generation===this.generation)this.busy.set(false);}
  }
  async downloadFile(id:string) {return this.backend ? this.api!.blob(`/operations/documents/${encodeURIComponent(id)}/file`) : this.contractFiles.get(id);}
  id(prefix: string) { return prefix + '-' + crypto.randomUUID(); }
  event(action: string, reason: string, source = 'Registro manual de prueba'): TraceEvent {
    if (reason.trim().length < 8) throw new Error('Describe el motivo con al menos 8 caracteres.');
    return { id: this.id('event'), at: new Date().toISOString(), actor: this.actor, action, reason: reason.trim(), source };
  }
  private changed(message: string) { this.revision.update(n => n + 1); this.message.set(message + ' Solo en memoria del prototipo.'); }
  saveService(record:ServiceRecord,reason:string): void | Promise<void> {
    if(this.backend){validateService(record);return this.persist('saveService',{...record,url:serviceUrl(record.url)},reason);}
    validateService(record);const url=serviceUrl(record.url);const previous=this.services().find(s => s.id===record.id);
    const observation=previous?.url===url && previous.mode===record.mode ? previous.observation : null;
    const next={...record,url,observation};
    const event={...this.event(previous ? 'Servicio modificado' : 'Servicio registrado',reason),before:previous ? {...previous,events:undefined}:undefined,after:{...next,events:undefined}};
    this.data.update(d => ({...d,services:previous ? d.services.map(s => s.id===record.id ? {...next,events:[...previous.events,event]}:s):[...d.services,{...next,events:[event]}]}));
    this.changed('Servicio guardado.');
  }
  setServiceInterval(id:string,minutes:number) {
    if(!validInterval(minutes))throw new Error('Intervalo no válido.');
    const service=this.services().find(s => s.id===id);if(!service)throw new Error('Servicio no disponible.');
    return this.saveService({...service,intervalMinutes:minutes},`Recarga configurada desde el panel: ${minutes===0 ? 'manual' : minutes+' minutos'}.`);
  }
  observeService(id:string,status:ServiceObservation['status'],notes:string,reason:string): void | Promise<void> {
    if(this.backend)return this.write('observeService',{status,notes},reason,id);
    const previous=this.services().find(s => s.id===id);if(!previous)throw new Error('Servicio no disponible.');
    if(!['Accesible observado','No accesible observado','Inconcluso'].includes(status) || !notes.trim())throw new Error('Indica el resultado de la revisión visual y su descripción.');
    const observation={status,at:new Date().toISOString(),notes:notes.trim()};
    const event={...this.event('Revisión visual declarada del servicio',reason),before:previous.observation,after:observation};
    this.data.update(d => ({...d,services:d.services.map(s => s.id===id ? {...s,observation,events:[...s.events,event]}:s)}));
    this.changed('Revisión visual registrada; no es una comprobación automática.');
  }
  groupName(id: string) { return this.groups().find(g => g.id === id)?.name || 'Sin grupo informado'; }
  reference(): ComparisonReference { return structuredClone({ revision: this.revision(), capturedAt: new Date().toISOString(), identities: this.identities(), access: this.access(), endpoints: this.endpoints() }); }
  saveAccess(record: AccessRecord, reason: string): void | Promise<void> {
    if(this.backend)return this.persist('saveAccess',record,reason);
    const existing = this.access().find(r => r.id === record.id);
    const event = { ...this.event(existing ? 'Acceso modificado' : 'Acceso registrado', reason), before: existing ? { ...existing, events: undefined } : undefined, after: { ...record, events: undefined } };
    const updated = { ...record, events: [...(existing?.events ?? []), event] };
    this.data.update(d => ({ ...d, access: existing ? d.access.map(r => r.id === record.id ? updated : r) : [...d.access, updated] }));
    this.changed('Acceso guardado.');
  }
  addGroup(name: string, description: string, reason: string): void | Promise<void> {
    if(this.backend)return this.write('addGroup',{name,description,sourceId:''},reason);
    const event = this.event('Grupo creado', reason);
    const id = this.id('group');
    this.data.update(d => ({ ...d, groups: [...d.groups, { id, name: name.trim(), sourceId: id, description: description.trim(), events: [event] }] }));
    this.changed('Grupo de prueba creado.');
  }
  saveApplication(record: ApplicationRecord, reason: string): void | Promise<void> {
    if(this.backend)return this.persist('saveApplication',record,reason);
    const existing = this.applications().find(r => r.id === record.id);
    const event = { ...this.event(existing ? 'Aplicación modificada' : 'Aplicación registrada', reason), before: existing ? { ...existing, events: undefined } : undefined, after: { ...record, events: undefined } };
    const updated = { ...record, events: [...(existing?.events ?? []), event] };
    this.data.update(d => ({ ...d, applications: existing ? d.applications.map(r => r.id === record.id ? updated : r) : [...d.applications, updated] }));
    this.changed('Aplicación guardada.');
  }
  addServer(name: string, owner: string, ip: string, reason: string): void | Promise<void> {
    if(this.backend)return this.write('addServer',{name,owner,ip,source:'Registro manual'},reason);
    const event = this.event('Servidor registrado', reason);
    this.data.update(d => ({ ...d, servers: [...d.servers, { id: this.id('server'), name: name.trim(), owner: owner.trim(), ip: ip.trim(), source: 'Registro manual de prueba', events: [event] }] }));
    this.changed('Servidor guardado.');
  }
  publication(appId: string, publication: Publication, reason: string): void | Promise<void> {
    if(this.backend){const {status:_,retiredAt:__,...record}=publication;return this.persist('publication',record,reason,appId);}
    const event = this.event('Publicación registrada', reason);
    this.data.update(d => ({ ...d, applications: d.applications.map(app => app.id !== appId ? app : { ...app, publications: [...app.publications, publication], events: [...app.events, event] }) }));
    this.changed('Publicación guardada.');
  }
  addReport(appId: string, report: AnalysisReport, reason: string): void | Promise<void> {
    if(this.backend)return this.persist('addReport',report,reason,appId);
    const event = this.event('Reporte de análisis registrado', `${reason} · ${report.reference} · Alcance: ${report.scope} · Analizado: ${report.analyzedAt || 'No disponible'}`);
    this.data.update(d => ({ ...d, applications: d.applications.map(app => app.id !== appId ? app : { ...app, reports: [...app.reports, report], events: [...app.events, event] }) }));
    this.changed('Reporte sintético guardado; los anteriores se conservan.');
  }
  retirePublication(appId: string, publicationId: string, at: string, reason: string): void | Promise<void> {
    if(this.backend)return this.write('retirePublication',{retiredAt:at},reason,publicationId,appId);
    const event = this.event('Retiro de publicación registrado', reason);
    this.data.update(d => ({ ...d, applications: d.applications.map(app => app.id !== appId ? app : { ...app, publications: app.publications.map(p => p.id !== publicationId ? p : { ...p, status: 'Retirada' as const, retiredAt: at }), events: [...app.events, { ...event, reason: `${reason} · Publicación ${publicationId} · Fecha declarada: ${at}` }] }) }));
    this.changed('Retiro registrado; las otras publicaciones conservan su estado.');
  }
  reviewEndpoint(id: string, decision: string, reason: string): void | Promise<void> {
    if(this.backend)return this.write('reviewEndpoint',{decision},reason,id);
    const event = this.event('Decisión de revisión: ' + decision, reason);
    this.data.update(d => ({ ...d, endpoints: d.endpoints.map(e => e.id === id ? { ...e, decision, events: [...e.events, event] } : e) }));
    this.changed('Decisión registrada; se conservan el agente y todas sus observaciones.');
  }
  saveXdrMonth(record: Omit<XdrMonthRecord,'equipment'|'events'>, reason: string, equipmentKeys: string[] = []): void | Promise<void> {
    if(this.backend)return this.persist('saveXdrMonth',{...record,equipmentKeys},reason);
    if (!validMonth(record.month)) throw new Error('Selecciona un mes y año válidos.');
    if (!record.source.trim()) throw new Error('Indica la fuente del conteo mensual.');
    if (!validDate(record.reportDate)) throw new Error('Revisa la fecha del reporte.');
    const existing = this.xdrMonths().find(r => r.id === record.id);
    if (existing && existing.month !== record.month) throw new Error('El mes del registro no se puede cambiar. Registra otro mes.');
    if (this.xdrMonths().some(r => r.month === record.month && r.id !== record.id)) throw new Error('Ese mes ya tiene un conteo. Abre su detalle para actualizarlo con historial.');
    if (!['reported-total','inventory-selection'].includes(record.mode)) throw new Error('Método de conteo no válido.');
    const keys = new Set(equipmentKeys); const groups = equipmentGroups(this.endpoints());
    const equipment = record.mode === 'inventory-selection' ? groups.filter(g => keys.has(g.key)) : [];
    if (record.mode === 'inventory-selection' && (!equipment.length || equipment.length !== keys.size)) throw new Error('Selecciona equipos con identificador de activo disponible. Revisa la selección antes de confirmar.');
    const installedCount = record.mode === 'inventory-selection' ? equipment.length : record.installedCount;
    if (!Number.isSafeInteger(installedCount) || installedCount < 0) throw new Error('La cantidad debe ser un número entero igual o mayor que cero.');
    const snapshot = structuredClone({...record,installedCount,equipment});
    const event = {...this.event(existing ? 'Conteo mensual corregido' : 'Período mensual registrado',reason,record.source),before:existing ? {...existing,events:undefined} : undefined,after:snapshot};
    const next: XdrMonthRecord = {...snapshot,events:[...(existing?.events || []),event]};
    this.data.update(d => ({...d,xdrMonths:existing ? d.xdrMonths.map(r => r.id === next.id ? next : r) : [...d.xdrMonths,next]}));
    this.changed('Período mensual guardado; los demás meses conservan sus cantidades.');
  }
  supplierName(id: string) { return this.suppliers().find(s => s.id === id)?.name || 'Proveedor no identificado'; }
  saveSupplier(record: Supplier, reason: string): void | Promise<void> {
    if(this.backend)return this.persist('saveSupplier',record,reason);
    if (!record.name.trim() || !record.reference.trim()) throw new Error('Completa el nombre y la referencia del proveedor.');
    if (this.suppliers().some(s => s.id !== record.id && normalizeKey(s.reference) === normalizeKey(record.reference))) throw new Error('La referencia del proveedor ya está registrada.');
    const previous = this.suppliers().find(s => s.id === record.id);
    const event = { ...this.event(previous ? 'Proveedor modificado' : 'Proveedor registrado', reason), before: previous ? {...previous,events:undefined} : undefined, after:{...record,events:undefined} };
    const next = {...record,events:[...(previous?.events || []),event]};
    this.data.update(d => ({...d,suppliers:previous ? d.suppliers.map(s => s.id === next.id ? next : s) : [...d.suppliers,next]}));
    this.changed('Proveedor guardado.');
  }
  saveContract(record: ContractRecord, reason: string): void | Promise<void> {
    if(this.backend)return this.persist('saveContract',record,reason);
    validateContract(record);
    if (!this.suppliers().some(s => s.id === record.supplierId)) throw new Error('Selecciona un proveedor registrado.');
    if (this.contracts().some(c => c.id !== record.id && normalizeKey(c.reference) === normalizeKey(record.reference))) throw new Error('La referencia del contrato ya está registrada.');
    const previous = this.contracts().find(c => c.id === record.id);
    const next = {...record,deliverables:previous?.deliverables || [],reports:previous?.reports || [],documents:previous?.documents || []};
    const event = {...this.event(previous ? 'Contrato modificado' : 'Contrato registrado',reason),before:previous ? {...previous,events:undefined} : undefined,after:{...next,events:undefined}};
    this.data.update(d => ({...d,contracts:previous ? d.contracts.map(c => c.id === record.id ? {...next,events:[...previous.events,event]} : c) : [...d.contracts,{...next,events:[event]}]}));
    this.changed('Contrato guardado; los entregables conservan su estado.');
  }
  private contract(id: string) {
    const contract = this.contracts().find(c => c.id === id);
    if (!contract) throw new Error('El contrato ya no está disponible. Vuelve a seleccionarlo.');
    return contract;
  }
  private contractChange(id: string, change: Partial<ContractRecord>, event: TraceEvent) {
    this.data.update(d => ({...d,contracts:d.contracts.map(c => c.id === id ? {...c,...change,events:[...c.events,event]} : c)}));
  }
  saveDeliverable(contractId: string, record: ContractDeliverable, reason: string): void | Promise<void> {
    if(this.backend)return this.persist('saveDeliverable',record,reason,contractId);
    validateDeliverable(record);
    const contract = this.contract(contractId); const previous = contract.deliverables.find(d => d.id === record.id);
    const event = {...this.event(previous ? 'Entregable actualizado' : 'Entregable programado',reason),before:previous,after:record};
    this.contractChange(contractId,{deliverables:previous ? contract.deliverables.map(d => d.id === record.id ? record : d) : [...contract.deliverables,record]},event);
    this.changed('Entregable guardado.');
  }
  saveExecutionReport(contractId: string, record: ExecutionReport, reason: string): void | Promise<void> {
    if(this.backend)return this.persist('saveExecutionReport',record,reason,contractId);
    const contract = this.contract(contractId);
    if (!record.title.trim() || !record.reference.trim() || !record.author.trim() || !record.summary.trim()) throw new Error('Completa referencia, título, autor y resumen del informe.');
    if (![record.from,record.to,record.issuedAt].every(validDate) || (record.from && record.to && record.to < record.from)) throw new Error('Revisa las fechas y el período del informe.');
    if (record.deliverableId && !contract.deliverables.some(d => d.id === record.deliverableId)) throw new Error('El entregable debe pertenecer a este contrato.');
    const previous = contract.reports.find(r => r.id === record.id);
    const event = {...this.event(previous ? 'Informe de ejecución actualizado' : 'Informe de ejecución registrado',reason),before:previous,after:record};
    this.contractChange(contractId,{reports:previous ? contract.reports.map(r => r.id === record.id ? record : r) : [...contract.reports,record]},event);
    this.changed('Informe guardado; no cambia la conformidad de los entregables.');
  }
  addContractDocument(contractId: string, record: ContractDocument, reason: string, file?: File): void | Promise<void> {
    if(file && file.size>8*1024*1024)throw new Error('El archivo supera los 8 MiB permitidos.');
    if(this.backend)return this.persist('addContractDocument',record,reason,contractId,file);
    const contract = this.contract(contractId);
    if (!record.title.trim() || !record.version.trim() || !record.author.trim() || (!record.reference.trim() && !file)) throw new Error('Completa título, versión, autor y una referencia o archivo local.');
    if (!validDate(record.issuedAt)) throw new Error('Revisa la fecha del documento.');
    if (record.supersedesId) {
      const previous = contract.documents.find(d => d.id === record.supersedesId);
      if (!previous || previous.version === record.version) throw new Error('Selecciona una versión previa del mismo contrato y declara una versión diferente.');
    }
    if (record.deliverableId && !contract.deliverables.some(d => d.id === record.deliverableId)) throw new Error('El documento no puede vincularse a un entregable de otro contrato.');
    const report = record.reportId ? contract.reports.find(r => r.id === record.reportId) : undefined;
    if (record.reportId && !report) throw new Error('El informe debe pertenecer a este contrato.');
    if (report?.deliverableId && record.deliverableId && record.deliverableId !== report.deliverableId) throw new Error('El informe y el entregable seleccionados no corresponden a la misma relación.');
    const document = {...record,fileName:file?.name || '',bytes:file?.size ?? null,mime:file?.type || ''};
    const event = {...this.event(record.supersedesId ? 'Nueva versión documental registrada' : 'Documento registrado',reason),after:document};
    this.contractChange(contractId,{documents:[...contract.documents,document]},event);
    if (file) this.contractFiles.set(document.id,file);
    this.changed('Documento registrado; las versiones anteriores se conservan.');
  }
  contractFile(documentId: string) { return this.contractFiles.get(documentId); }
  confirmBatch(batch: ImportBatch, results: ComparisonResult[]): void | Promise<void> {
    if(this.backend){if(batch.operation!=='xdr')throw new Error('La comparación VPN solo consulta registros.');return this.write('confirmBatch',{batch:{file:batch.file,source:batch.source,observedAt:batch.observedAt,mapping:batch.mapping,total:batch.total},rows:results.filter(r=>r.eligible).map(r=>({line:r.line,original:r.original,values:r.values}))},batch.reason,'','',undefined,batch.referenceRevision);}
    if (batch.referenceRevision !== this.revision()) throw new Error('El inventario cambió. Vuelve a comparar con una referencia actualizada.');
    if (batch.operation !== 'xdr') throw new Error('La comparación VPN es de consulta; no crea accesos.');
    const event = this.event('Conciliación CSV confirmada', batch.reason, batch.source);
    const endpoints = structuredClone(this.endpoints());
    const byId = new Map(endpoints.map(e => [e.id, e]));
    const agentKey = (source: string, id: string) => JSON.stringify([normalizeKey(source), normalizeKey(id)]);
    const byAgent = new Map(endpoints.map(e => [agentKey(e.source, e.agentId), e]));
    const knownObservations = new Set(endpoints.flatMap(e => e.observations.map(observationKey)));
    let applied = 0;
    for (const row of results.filter(r => r.eligible)) {
      const v = row.values;
      let endpoint = byId.get(row.targetId) || byAgent.get(agentKey(batch.source, v.agentId || ''));
      if (!endpoint && row.category === 'Alta propuesta') {
        endpoint = { id: this.id('endpoint'), agentId: v.agentId!, assetId: v.assetId || '', source: batch.source, hostname: v.hostname!, domain: v.domain || '', user: v.username || '', platform: v.platform || 'No informado', version: v.version || '', connection: v.connection || 'No informado', health: v.health || 'No determinado', installed: 'Registro importado; instalación sin verificar', lastSeen: v.lastSeen || '', observedAt: v.observedAt!, observations: [], decision: 'Pendiente', events: [] };
        endpoints.push(endpoint);
        byId.set(endpoint.id, endpoint); byAgent.set(agentKey(endpoint.source, endpoint.agentId), endpoint);
      }
      if (!endpoint) continue;
      const originalFields = Object.fromEntries(Object.entries(batch.mapping).filter(([, index]) => index !== undefined && index >= 0).map(([field, index]) => [field, row.original[index!] || '']));
      const observation: IpObservation = { id: this.id('ip'), agentId: endpoint.agentId, ip: v.ip || '', observedAt: v.observedAt!, receivedAt: batch.receivedAt, user: v.username || '', context: 'No informado', source: endpoint.source, batchId: batch.id, original: originalFields['ip'] || '', originalFields, snapshot: { hostname: v.hostname!, assetId: v.assetId || '', platform: v.platform || '', version: v.version || '', connection: v.connection || 'No informado', health: v.health || 'No determinado', lastSeen: v.lastSeen || '' } };
      const observationId = observationKey(observation);
      if (knownObservations.has(observationId)) continue;
      knownObservations.add(observationId);
      endpoint.observations.push(observation);
      endpoint.events.push({ ...event, id: this.id('event'), reason: `${batch.reason} · Lote ${batch.id} · Fila ${row.line} · Observado: ${v.observedAt}` });
      // Reception order never overrides the chronology of the source observations.
      if (!endpoint.observedAt || Date.parse(v.observedAt!) > Date.parse(endpoint.observedAt)) {
        endpoint.observedAt = v.observedAt!;
        for (const key of ['hostname', 'domain', 'user', 'platform', 'version', 'connection', 'health', 'lastSeen'] as const) {
          const value = key === 'user' ? v.username : v[key];
          if (value) endpoint[key] = value;
        }
        endpoint.connection = v.connection || 'No informado'; endpoint.health = v.health || 'No determinado';
      }
      applied++;
    }
    this.data.update(d => ({ ...d, endpoints }));
    this.batches.update(b => [{ ...batch, applied, actor: this.actor }, ...b]);
    this.changed(`${applied} observaciones aplicadas.`);
  }
}
