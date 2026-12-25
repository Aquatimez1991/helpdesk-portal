import { RelatedTicketsComponent } from '../tickets/related-tickets.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { PrototypeShellComponent } from './prototype-shell.component';
import { OperationStore } from './operation.store';
import { CONTRACT_STATUSES, ContractDeliverable, ContractDocument, ContractRecord, DELIVERY_STATUSES, deliveryTiming, ExecutionReport, limaToday, Supplier } from './contract.model';
import { displayDate } from './operation.model';
import { EditorField, RecordEditorComponent } from './record-editor.component';
import { TraceComponent } from './trace.component';
import { DetailFocusDirective } from './detail-focus.directive';
const options = (values: readonly string[]) => values.map(value => ({value,label:value}));
interface ContractEditor { title: string; fields: EditorField[]; action:'supplier'|'contract'|'deliverable'|'report'|'document'; contractId?: string; recordId?: string; }
@Component({selector:'app-contracts',imports:[PrototypeShellComponent,RouterLink,RecordEditorComponent,TraceComponent,DetailFocusDirective, RelatedTicketsComponent],changeDetection:ChangeDetectionStrategy.OnPush,templateUrl:'./contracts.component.html'})
export class ContractsComponent {
  readonly store = inject(OperationStore); private readonly router = inject(Router); private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap,{initialValue:this.route.snapshot.queryParamMap});
  readonly view = computed(() => this.params().get('view') || 'contracts');
  readonly query = computed(() => this.params().get('q') || ''); readonly status = computed(() => this.params().get('status') || '');
  readonly supplier = computed(() => this.params().get('supplier') || ''); readonly attention = computed(() => this.params().get('attention') || '');
  readonly linkedSupplier = computed(() => this.view() === 'suppliers' ? this.store.suppliers().find(item => item.id === this.params().get('supplierRecord')) : undefined);
  readonly selected = computed(() => this.store.contracts().find(c => c.id === this.params().get('record')));
  readonly section = computed(() => this.params().get('section') || 'deliverables');
  readonly today = signal(limaToday()); readonly date = displayDate; readonly timing = deliveryTiming;
  readonly statuses = CONTRACT_STATUSES; readonly sections = [{key:'deliverables',label:'Entregables'},{key:'reports',label:'Informes de ejecución'},{key:'documents',label:'Documentos'},{key:'history',label:'Historial'}];
  readonly activeCount = computed(() => this.store.contracts().filter(c => c.status === 'Vigente').length);
  readonly pendingCount = computed(() => this.store.contracts().flatMap(c => c.deliverables).filter(d => !['Conforme','Cancelado'].includes(d.status)).length);
  readonly lateCount = computed(() => this.store.contracts().flatMap(c => c.deliverables).filter(d => this.late(d)).length);
  readonly rows = computed(() => this.store.contracts().filter(c => (!this.status() || c.status === this.status()) && (!this.supplier() || c.supplierId === this.supplier()) && (!this.attention() || c.deliverables.some(d => this.late(d))) && [c.reference,c.title,c.service,c.owner,this.store.supplierName(c.supplierId)].join(' ').toLowerCase().includes(this.query().toLowerCase())));
  readonly page = computed(() => Math.max(1,Number(this.params().get('page')) || 1));
  readonly pages = computed(() => Math.max(1,Math.ceil(this.rows().length / 8)));
  readonly currentPage = computed(() => Math.min(this.page(),this.pages()));
  readonly visible = computed(() => this.rows().slice((this.currentPage()-1)*8,this.currentPage()*8));
  readonly detailPage = signal(1);
  readonly detailPages = computed(() => { const c = this.selected(); const length = this.section() === 'reports' ? c?.reports.length : this.section() === 'documents' ? c?.documents.length : c?.deliverables.length; return Math.max(1,Math.ceil((length || 0)/10)); });
  readonly currentDetailPage = computed(() => Math.min(this.detailPage(),this.detailPages()));
  readonly editor = signal<ContractEditor|null>(null); readonly error = signal(''); readonly localFile = signal<File|null>(null);
  filter(key: string,value: string) { if (key === 'section' || key === 'record') this.detailPage.set(1); void this.router.navigate([],{relativeTo:this.route,queryParams:{[key]:value || null,...(key === 'page' ? {} : {page:null})},queryParamsHandling:'merge'}); }
  late(d: ContractDeliverable) { return deliveryTiming(d,this.today()) === 'Fecha de entrega superada'; }
  conforming(c: ContractRecord) { return c.deliverables.filter(d => d.status === 'Conforme').length; }
  supplierContracts(id: string) { return this.store.contracts().filter(c => c.supplierId === id); }
  deliveryName(c: ContractRecord,id: string) { return c.deliverables.find(d => d.id === id)?.name || 'Contrato general'; }
  reportName(c: ContractRecord,id: string) { return c.reports.find(r => r.id === id)?.reference || 'Sin informe vinculado'; }
  previousVersion(c: ContractRecord,id: string) { const document = c.documents.find(d => d.id === id); return document ? `${document.title} · v${document.version}` : 'Sin versión previa vinculada'; }
  linkedDocuments(c: ContractRecord,id: string,type:'deliverable'|'report') { return c.documents.filter(d => (type === 'deliverable' ? d.deliverableId : d.reportId) === id); }
  slice<T>(items: T[]): T[] { const page = this.currentDetailPage(); return items.slice((page-1)*10,page*10); }
  private open(editor: ContractEditor) { this.error.set(''); this.localFile.set(null); this.editor.set(editor); }
  closeEditor() { this.editor.set(null); this.localFile.set(null); this.error.set(''); }
  editSupplier(record?: Supplier) { this.open({action:'supplier',title:record ? 'Editar proveedor' : 'Registrar proveedor',recordId:record?.id,fields:[
    {key:'name',label:'Nombre o razón social',required:true,value:record?.name},{key:'reference',label:'Referencia de proveedor',required:true,value:record?.reference,hint:'Identificador declarado; el registro no verifica datos fiscales.'},
    {key:'service',label:'Servicios ofrecidos',value:record?.service},{key:'contact',label:'Persona de contacto',value:record?.contact},{key:'email',label:'Correo de contacto',value:record?.email},
  ]}); }
  editContract(record?: ContractRecord) { this.open({action:'contract',title:record ? 'Editar contrato' : 'Registrar contrato',recordId:record?.id,fields:[
    {key:'reference',label:'Referencia del contrato',required:true,value:record?.reference},{key:'title',label:'Nombre del contrato',required:true,value:record?.title},
    {key:'supplierId',label:'Proveedor',required:true,type:'select',value:record?.supplierId || this.store.suppliers()[0]?.id,options:this.store.suppliers().map(s => ({value:s.id,label:s.name}))},
    {key:'service',label:'Servicio contratado',required:true,value:record?.service},{key:'scope',label:'Alcance y obligaciones registradas',type:'textarea',value:record?.scope},
    {key:'owner',label:'Responsable interno del contrato',required:true,value:record?.owner},{key:'status',label:'Estado registrado del contrato',type:'select',value:record?.status || 'Borrador',options:options(CONTRACT_STATUSES),hint:'El cierre o suspensión no modifica automáticamente los entregables.'},
    {key:'signedAt',label:'Fecha de firma declarada',type:'date',value:record?.signedAt},{key:'startsAt',label:'Inicio del servicio',type:'date',value:record?.startsAt},{key:'endsAt',label:'Término del servicio',type:'date',value:record?.endsAt},
  ]}); }
  editDeliverable(contract: ContractRecord,record?: ContractDeliverable) { this.open({action:'deliverable',title:record ? 'Actualizar entregable' : 'Programar entregable',contractId:contract.id,recordId:record?.id,fields:[
    {key:'name',label:'Nombre del entregable',required:true,value:record?.name},{key:'description',label:'Descripción y criterio de revisión',type:'textarea',value:record?.description},
    {key:'owner',label:'Responsable de la entrega',required:true,value:record?.owner},{key:'dueAt',label:'Fecha prevista de entrega',type:'date',value:record?.dueAt},
    {key:'status',label:'Estado del entregable',type:'select',value:record?.status || 'Pendiente',options:options(DELIVERY_STATUSES)},
    {key:'receivedAt',label:'Fecha de recepción declarada',type:'date',value:record?.receivedAt},{key:'reviewer',label:'Revisor o responsable de conformidad',value:record?.reviewer},
    {key:'acceptedAt',label:'Fecha de conformidad declarada',type:'date',value:record?.acceptedAt,hint:'Requiere estado Conforme, fecha de recepción y revisor. Vacía si no hay conformidad vigente.'},
    {key:'observations',label:'Observaciones o subsanaciones pendientes',type:'textarea',value:record?.observations},
  ]}); }
  editReport(contract: ContractRecord,record?: ExecutionReport) { this.open({action:'report',title:record ? 'Editar informe de ejecución' : 'Registrar informe de ejecución',contractId:contract.id,recordId:record?.id,fields:[
    {key:'reference',label:'Referencia del informe',required:true,value:record?.reference},{key:'title',label:'Título del informe',required:true,value:record?.title},
    {key:'author',label:'Autor o equipo que informa',required:true,value:record?.author},{key:'from',label:'Inicio del período informado',type:'date',value:record?.from},{key:'to',label:'Fin del período informado',type:'date',value:record?.to},
    {key:'issuedAt',label:'Fecha de emisión del informe',type:'date',value:record?.issuedAt},{key:'deliverableId',label:'Entregable relacionado',type:'select',value:record?.deliverableId || '',options:[{value:'',label:'Informe general del contrato'},...contract.deliverables.map(d => ({value:d.id,label:d.name}))]},
    {key:'summary',label:'Actividades ejecutadas y observaciones',type:'textarea',required:true,value:record?.summary,hint:'Declaración del proveedor o revisor; no implica conformidad automática.'},
  ]}); }
  addDocument(contract: ContractRecord,previous?: ContractDocument) { this.open({action:'document',title:previous ? 'Registrar nueva versión documental' : 'Registrar documento',contractId:contract.id,fields:[
    {key:'title',label:'Título del documento',required:true,value:previous?.title},{key:'kind',label:'Tipo de documento',type:'select',value:previous?.kind || 'Contrato',options:options(['Contrato','Adenda','Entregable','Informe de ejecución','Acta','Conformidad','Correspondencia','Otro'])},
    {key:'version',label:'Versión declarada',required:true,value:previous ? '' : '1'},{key:'supersedesId',label:'Versión previa relacionada',type:'select',value:previous?.id || '',options:[{value:'',label:'Primer registro / documento independiente'},...contract.documents.map(d => ({value:d.id,label:`${d.title} · v${d.version}`}))]},
    {key:'reference',label:'Referencia documental o ubicación (solo texto)',value:previous?.reference,hint:'Obligatoria si no seleccionas un archivo local. No se abren enlaces automáticamente.'},
    {key:'author',label:'Autor o emisor del documento',required:true,value:previous?.author},{key:'issuedAt',label:'Fecha de emisión declarada',type:'date'},
    {key:'deliverableId',label:'Entregable del documento',type:'select',value:previous?.deliverableId || '',options:[{value:'',label:'Documento general del contrato'},...contract.deliverables.map(d => ({value:d.id,label:d.name}))]},
    {key:'reportId',label:'Informe de ejecución relacionado',type:'select',value:previous?.reportId || '',options:[{value:'',label:'Sin informe vinculado'},...contract.reports.map(r => ({value:r.id,label:r.reference}))]},
  ]}); }
  selectFile(event: Event) { this.localFile.set((event.target as HTMLInputElement).files?.[0] || null); }
  fileSize(bytes: number|null) { return bytes === null ? 'Sin archivo local' : `${bytes.toLocaleString('es-PE')} bytes`; }
  async downloadDocument(document: ContractDocument) {
    let file:Blob|undefined;try{file=await this.store.downloadFile(document.id);}catch(e){this.store.error.set(e instanceof Error ? e.message : 'No se pudo descargar.');return;}if(!file)return;
    const url = URL.createObjectURL(file); const link = window.document.createElement('a');link.href=url;link.download=document.fileName;link.click();setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  async save(v: Record<string,string>) {
    try {
      const editor = this.editor()!; const id = editor.recordId || this.store.id(editor.action);
      if (editor.action === 'supplier') await this.store.saveSupplier({id,name:v['name'],reference:v['reference'],service:v['service'],contact:v['contact'],email:v['email'],events:[]},v['reason']);
      else if (editor.action === 'contract') await this.store.saveContract({id,reference:v['reference'],title:v['title'],supplierId:v['supplierId'],service:v['service'],scope:v['scope'],owner:v['owner'],status:v['status'] as ContractRecord['status'],signedAt:v['signedAt'],startsAt:v['startsAt'],endsAt:v['endsAt'],deliverables:[],reports:[],documents:[],events:[]},v['reason']);
      else if (editor.action === 'deliverable') await this.store.saveDeliverable(editor.contractId!,{id,name:v['name'],description:v['description'],owner:v['owner'],dueAt:v['dueAt'],status:v['status'] as ContractDeliverable['status'],receivedAt:v['receivedAt'],reviewer:v['reviewer'],acceptedAt:v['acceptedAt'],observations:v['observations']},v['reason']);
      else if (editor.action === 'report') await this.store.saveExecutionReport(editor.contractId!,{id,reference:v['reference'],title:v['title'],author:v['author'],from:v['from'],to:v['to'],issuedAt:v['issuedAt'],deliverableId:v['deliverableId'],summary:v['summary']},v['reason']);
      else await this.store.addContractDocument(editor.contractId!,{id,title:v['title'],kind:v['kind'],version:v['version'],supersedesId:v['supersedesId'],reference:v['reference'],author:v['author'],issuedAt:v['issuedAt'],deliverableId:v['deliverableId'],reportId:v['reportId'],fileName:'',bytes:null,mime:''},v['reason'],this.localFile() || undefined);
      this.closeEditor();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo registrar el cambio.'); }
  }
}
