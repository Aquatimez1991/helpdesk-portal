import { TraceEvent } from './operation.model';
export interface ServiceObservation { status:'Accesible observado'|'No accesible observado'|'Inconcluso'; at:string; notes:string; }
export interface ServiceRecord {
  id:string; name:string; url:string; owner:string; group:string; environment:string; notes:string;
  intervalMinutes:number; position:number; mode:'demo'|'url'; status:'Registrado'|'Retirado';
  observation:ServiceObservation|null; events:TraceEvent[];
  lastCheck?:{at:string;result:string;httpStatus:number|null;durationMs:number;detail:string};
}
export function serviceUrl(value:string):string {
  if (!/^https?:\/\//i.test(value.trim()) || /[\u0000-\u0020\u007f]/.test(value.trim())) throw new Error('Ingresa una URL absoluta http:// o https:// sin espacios.');
  let url:URL;try {url=new URL(value.trim());} catch {throw new Error('La URL del servicio no es válida.');}
  if (!['http:','https:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error('Usa HTTP o HTTPS sin credenciales incluidas en la URL.');
  return url.href;
}
export function validInterval(minutes:number):boolean { return Number.isSafeInteger(minutes) && minutes>=0 && Number.isSafeInteger(minutes*60000) && minutes*60000 < 8640000000000000-Date.now(); }
export function validateService(record:ServiceRecord) {
  if (!record.name.trim() || !record.owner.trim()) throw new Error('Completa el nombre del servicio y su responsable.');
  serviceUrl(record.url);
  if (!validInterval(record.intervalMinutes)) throw new Error('El intervalo debe ser una cantidad entera de minutos: 0 para manual, o un valor positivo válido.');
  if (!Number.isSafeInteger(record.position) || record.position<0) throw new Error('La posición debe ser un número entero igual o mayor que cero.');
  if (!['demo','url'].includes(record.mode) || !['Registrado','Retirado'].includes(record.status)) throw new Error('Revisa el modo de vista y el estado del servicio.');
}
export class ServiceRefreshPlan {
  running=false; nextAt:number|null=null; private hidden=false;
  constructor(private minutes:number) {}
  start(now:number) {this.running=true;this.hidden=false;this.schedule(now);}
  stop() {this.running=false;this.nextAt=null;this.hidden=false;}
  configure(minutes:number,now:number) {this.minutes=minutes;if(this.running)this.schedule(now);}
  private schedule(now:number) {this.nextAt=this.minutes>0 ? now+this.minutes*60000 : null;}
  tick(now:number,visible:boolean):boolean {
    if(!this.running)return false;
    if(!visible){this.hidden=true;return false;}
    if(this.hidden){this.hidden=false;this.schedule(now);return false;}
    if(this.nextAt===null || now<this.nextAt)return false;
    this.schedule(now);return true;
  }
}
export function createServiceExamples():ServiceRecord[] {
  return [
    {id:'service-demo-1',name:'Portal interno · ejemplo',url:'https://portal.interno.example/',owner:'Responsable del portal de ejemplo',group:'Aplicaciones internas',environment:'Laboratorio',notes:'Vista de ejemplo local. No carga la URL indicada.',intervalMinutes:1,position:1,mode:'demo',status:'Registrado',observation:null,events:[]},
    {id:'service-demo-2',name:'Consola de seguridad · ejemplo',url:'https://consola.interno.example/',owner:'Equipo de seguridad de ejemplo',group:'Herramientas del equipo',environment:'Laboratorio',notes:'Escenario sintético para revisar la distribución del panel.',intervalMinutes:5,position:2,mode:'demo',status:'Registrado',observation:null,events:[]},
  ];
}
