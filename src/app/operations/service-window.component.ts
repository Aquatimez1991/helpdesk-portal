import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ServiceRecord, ServiceRefreshPlan, serviceUrl } from './service.model';
import { displayDate } from './operation.model';
export interface ServiceCommand {action:'start'|'stop'|'refresh';sequence:number;}
@Component({selector:'app-service-window',changeDetection:ChangeDetectionStrategy.OnPush,templateUrl:'./service-window.component.html',styleUrl:'./service-window.component.scss',host:{'[class.service-expanded]':'expanded()'}})
export class ServiceWindowComponent {
  readonly service=input.required<ServiceRecord>();readonly now=input.required<number>();readonly visible=input(true);readonly command=input<ServiceCommand|null>(null);
  readonly edited=output();readonly reviewed=output();readonly intervalChanged=output<number>();
  readonly checked=output();readonly canWrite=input(true);readonly checking=input(false);
  private readonly sanitizer=inject(DomSanitizer);private readonly plan=new ServiceRefreshPlan(0);private identity='';private minutes=-1;
  readonly running=signal(false);readonly generation=signal(0);readonly expanded=signal(false);readonly phase=signal('Vista detenida');readonly attemptedAt=signal('');readonly nextAt=signal<number|null>(null);
  private readonly url=computed(()=>serviceUrl(this.service().url));
  private readonly mode=computed(()=>this.service().mode);
  readonly resource=computed(() => this.mode()==='url' ? this.sanitizer.bypassSecurityTrustResourceUrl(this.url()) : null);
  readonly mixed=computed(() => location.protocol==='https:' && new URL(this.url()).protocol==='http:');
  readonly intervals=computed(() => [...new Set([0,1,5,10,15,this.service().intervalMinutes])].sort((a,b)=>a-b));
  readonly nextLabel=computed(()=>{const at=this.nextAt();return at===null ? 'Dato no disponible':displayDate(new Date(at).toISOString());});
  readonly date=displayDate;
  constructor() {
    effect(() => {
      const service=this.service();const identity=JSON.stringify([service.url,service.mode,service.status]);
      const now=untracked(this.now);
      if(identity!==this.identity){this.stop();this.attemptedAt.set('');this.identity=identity;}
      if(this.minutes!==service.intervalMinutes){this.plan.configure(service.intervalMinutes,now);this.minutes=service.intervalMinutes;this.sync();}
    });
    effect(() => {const command=this.command();if(command)untracked(() => {if(command.action==='stop')this.stop();else if(this.service().status==='Registrado')this.refresh();});});
    effect(() => {const now=this.now();const visible=this.visible();if(this.plan.tick(now,visible))this.navigate(now);this.sync();});
  }
  private sync() {this.running.set(this.plan.running);this.nextAt.set(this.plan.nextAt);}
  private navigate(now:number) {this.generation.update(n=>n+1);this.attemptedAt.set(new Date(now).toISOString());this.phase.set(this.service().mode==='demo' ? 'Ejemplo local actualizado' : 'Vista solicitada · sin verificación');}
  refresh() {
    if(this.service().status!=='Registrado' || this.mixed())return;
    const now=this.now();this.plan.start(now);this.sync();this.navigate(now);
  }
  stop() {this.plan.stop();this.sync();this.phase.set('Vista detenida');}
  loaded() {if(this.running())this.phase.set('Carga del marco finalizada · sin verificación');}
  error() {if(this.running())this.phase.set('No se pudo mostrar la vista · revisar en pestaña');}
}
