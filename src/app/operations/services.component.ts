import { RelatedTicketsComponent } from '../tickets/related-tickets.component';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { PrototypeShellComponent } from './prototype-shell.component';
import { OperationStore } from './operation.store';
import { RecordEditorComponent, EditorField } from './record-editor.component';
import { ServiceCommand, ServiceWindowComponent } from './service-window.component';
import { ServiceRecord, validInterval } from './service.model';
import { TraceComponent } from './trace.component';
import { DetailFocusDirective } from './detail-focus.directive';
@Component({selector:'app-services',imports:[PrototypeShellComponent,RecordEditorComponent,ServiceWindowComponent,TraceComponent,DetailFocusDirective, RelatedTicketsComponent],changeDetection:ChangeDetectionStrategy.OnPush,templateUrl:'./services.component.html',styleUrl:'./services.component.scss'})
export class ServicesComponent {
  readonly store=inject(OperationStore);private readonly route=inject(ActivatedRoute);private readonly router=inject(Router);private readonly document=inject(DOCUMENT);
  private readonly params=toSignal(this.route.queryParamMap,{initialValue:this.route.snapshot.queryParamMap});
  readonly query=computed(()=>this.params().get('q') || '');readonly status=computed(()=>this.params().get('status') || 'Registrado');
  readonly rows=computed(()=>this.store.services().filter(s=>(this.status()==='all' || s.status===this.status()) && [s.name,s.owner,s.group,s.environment,s.url].join(' ').toLowerCase().includes(this.query().toLowerCase())));
  readonly selected=computed(()=>this.store.services().find(s=>s.id===this.params().get('history')));
  readonly now=signal(Date.now());readonly visible=signal(!this.document.hidden);readonly command=signal<ServiceCommand|null>(null);private sequence=0;
  readonly bulkMinutes=signal('5');readonly error=signal('');readonly editor=signal<{title:string;fields:EditorField[];kind:'service'|'review';record?:ServiceRecord}|null>(null);
  constructor(){const timer=setInterval(()=>this.now.set(Date.now()),1000);inject(DestroyRef).onDestroy(()=>clearInterval(timer));}
  @HostListener('document:visibilitychange') visibility(){this.visible.set(!this.document.hidden);this.now.set(Date.now());}
  filter(key:string,value:string){void this.router.navigate([],{relativeTo:this.route,queryParams:{[key]:value || null},queryParamsHandling:'merge'});}
  async check(id:string){this.error.set('');try{await this.store.checkService(id);}catch(e){this.error.set(e instanceof Error ? e.message : 'No se pudo comprobar el servicio.');}}
  send(action:ServiceCommand['action']){this.now.set(Date.now());this.command.set({action,sequence:++this.sequence});}
  async interval(id:string,minutes:number){try{await this.store.setServiceInterval(id,minutes);this.error.set('');}catch(error){this.error.set(error instanceof Error ? error.message:'No se pudo cambiar el intervalo.');}}
  async applyInterval(){
    const text=this.bulkMinutes();const minutes=Number(text);
    if(!/^\d+$/.test(text) || !validInterval(minutes)){this.error.set('Indica minutos enteros: 0 para manual o un valor positivo válido.');return;}
    try{for(const service of this.rows())await this.store.setServiceInterval(service.id,minutes);this.error.set('');}catch(error){this.error.set(error instanceof Error ? error.message : 'No se pudo aplicar el intervalo.');}
  }
  edit(record?:ServiceRecord){
    this.error.set('');const options=(items:string[])=>items.map(value=>({value,label:value}));
    this.editor.set({kind:'service',title:record ? 'Editar servicio' : 'Agregar servicio',record,fields:[
      {key:'name',label:'Nombre del servicio',required:true,value:record?.name},{key:'url',label:'URL del servicio',required:true,value:record?.url,hint:'URL absoluta HTTP o HTTPS. Se cargará desde tu navegador al iniciar la vista.'},
      {key:'owner',label:'Responsable del servicio',required:true,value:record?.owner},{key:'group',label:'Agrupación',value:record?.group},{key:'environment',label:'Entorno',value:record?.environment},
      {key:'mode',label:'Tipo de vista',type:'select',value:record?.mode || 'url',options:[{value:'url',label:'Cargar URL del servicio'},{value:'demo',label:'Ejemplo local sin cargar la URL'}]},
      {key:'intervalMinutes',label:'Intervalo de recarga en minutos',type:'number',required:true,value:String(record?.intervalMinutes ?? 5),hint:'0 = solo manual. Puedes configurar 1, 5, 10 u otros minutos enteros.'},
      {key:'position',label:'Posición en el panel',type:'number',required:true,value:String(record?.position ?? Math.max(0,...this.store.services().map(s=>s.position))+1)},
      {key:'status',label:'Estado del registro',type:'select',value:record?.status || 'Registrado',options:options(['Registrado','Retirado'])},{key:'notes',label:'Notas del servicio',type:'textarea',value:record?.notes},
    ]});
  }
  review(record:ServiceRecord){this.error.set('');this.editor.set({kind:'review',title:'Registrar revisión visual',record,fields:[{key:'status',label:'Resultado observado manualmente',type:'select',required:true,value:'Inconcluso',options:['Accesible observado','No accesible observado','Inconcluso'].map(value=>({value,label:value}))},{key:'notes',label:'Descripción de lo observado',type:'textarea',required:true,hint:'Describe lo que viste. Un marco bloqueado, autenticación pendiente o una carga finalizada no verifican por sí solos disponibilidad.'}]});}
  async save(values:Record<string,string>){
    try{
      const editor=this.editor()!;
      if(editor.kind==='review')await this.store.observeService(editor.record!.id,values['status'] as 'Inconcluso',values['notes'],values['reason']);
      else{
        if(!/^\d+$/.test(values['intervalMinutes']) || !/^\d+$/.test(values['position']))throw new Error('Usa números enteros iguales o mayores que cero para el intervalo y la posición.');
        await this.store.saveService({id:editor.record?.id || this.store.id('service'),name:values['name'],url:values['url'],owner:values['owner'],group:values['group'],environment:values['environment'],notes:values['notes'],mode:values['mode'] as ServiceRecord['mode'],status:values['status'] as ServiceRecord['status'],intervalMinutes:Number(values['intervalMinutes']),position:Number(values['position']),observation:null,events:[]},values['reason']);
      }
      this.editor.set(null);
    }catch(error){this.error.set(error instanceof Error ? error.message:'No se pudo guardar el registro.');}
  }
}
