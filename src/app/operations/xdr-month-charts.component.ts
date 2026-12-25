import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { OperationStore } from './operation.store';
import { displayDate } from './operation.model';
import { equipmentGroups, monthLabel, validMonth, XdrMonthRecord, yearMonths } from './xdr-month.model';
import { EditorField, RecordEditorComponent } from './record-editor.component';
import { TraceComponent } from './trace.component';
@Component({selector:'app-xdr-month-charts',imports:[RecordEditorComponent,TraceComponent],changeDetection:ChangeDetectionStrategy.OnPush,templateUrl:'./xdr-month-charts.component.html',styleUrl:'./xdr-month-charts.component.scss'})
export class XdrMonthChartsComponent {
  readonly store = inject(OperationStore); private readonly router = inject(Router); private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap,{initialValue:this.route.snapshot.queryParamMap});
  readonly years = computed(() => [...new Set(this.store.xdrMonths().map(r => r.month.slice(0,4)))].sort().reverse());
  readonly year = computed(() => /^(?!0000)\d{4}$/.test(this.params().get('year') || '') ? this.params().get('year')! : this.years()[0] || new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric'}).format(new Date()));
  readonly yearOptions = computed(() => [...new Set([...this.years(),this.year()])].sort().reverse());
  readonly months = computed(() => yearMonths(this.year(),this.store.xdrMonths()));
  readonly recordedMonths = computed(() => this.months().filter(m => m.record));
  readonly activeMonth = computed(() => { const requested = this.params().get('month') || ''; return validMonth(requested) && requested.startsWith(this.year()+'-') ? requested : this.recordedMonths().at(-1)?.month || `${this.year()}-01`; });
  readonly selected = computed(() => this.store.xdrMonths().find(r => r.month === this.activeMonth()));
  readonly scale = computed(() => Math.max(1,...this.recordedMonths().map(m => m.count!)));
  readonly groups = computed(() => equipmentGroups(this.store.endpoints()));
  readonly selectedEquipment = signal(new Set<string>()); readonly equipmentQuery = signal(''); readonly equipmentPage = signal(1);
  readonly filteredEquipment = computed(() => this.groups().filter(g => [g.assetId,g.source,...g.hostnames].join(' ').toLowerCase().includes(this.equipmentQuery().toLowerCase())));
  readonly equipmentPages = computed(() => Math.max(1,Math.ceil(this.filteredEquipment().length/8)));
  readonly visibleEquipment = computed(() => this.filteredEquipment().slice((Math.min(this.equipmentPage(),this.equipmentPages())-1)*8,Math.min(this.equipmentPage(),this.equipmentPages())*8));
  readonly editor = signal<{title:string;fields:EditorField[];mode:XdrMonthRecord['mode'];record?:XdrMonthRecord}|null>(null);
  readonly error = signal(''); readonly declared = signal(false); readonly date = displayDate; readonly label = monthLabel;
  readonly listPage = signal(1); readonly listPages = computed(() => Math.max(1,Math.ceil((this.selected()?.equipment.length || 0)/8)));
  readonly visibleSnapshot = computed(() => { const start = (Math.min(this.listPage(),this.listPages())-1)*8; return this.selected()?.equipment.slice(start,start+8) || []; });
  changeYear(year: string) { this.listPage.set(1);void this.router.navigate([],{relativeTo:this.route,queryParams:{year,month:null},queryParamsHandling:'merge'}); }
  chooseMonth(month: string) { this.listPage.set(1);void this.router.navigate([],{relativeTo:this.route,queryParams:{year:month.slice(0,4),month},queryParamsHandling:'merge'}); }
  width(count: number|null) { return count === null ? 0 : count/this.scale()*100; }
  quantity(value: number) { return value.toLocaleString('es-PE'); }
  edit(mode:XdrMonthRecord['mode'],record?:XdrMonthRecord,prefill='') {
    this.error.set('');this.declared.set(false);this.equipmentQuery.set('');this.equipmentPage.set(1);
    this.selectedEquipment.set(new Set(record?.equipment.map(e => e.key) || []));
    const fields:EditorField[]=[];
    if (!record) fields.push({key:'month',label:'Mes del período',type:'month',required:true,value:prefill});
    if (mode === 'reported-total') fields.push({key:'installedCount',label:'Cantidad de equipos con instalación reportada',type:'number',required:true,value:record ? String(record.installedCount) : '',hint:'Total de equipos del mes según tu reporte. No ingreses filas de CSV ni cantidad de agentes duplicados.'});
    fields.push({key:'source',label:'Fuente o referencia del conteo',required:true,value:record?.source,hint:'Indica el reporte, exportación o evidencia que respalda el total mensual.'},{key:'reportDate',label:'Fecha de emisión del reporte, si se conoce',type:'date',value:record?.reportDate},{key:'notes',label:'Alcance y observaciones del período',type:'textarea',value:record?.notes});
    this.editor.set({title:record ? `Actualizar ${monthLabel(record.month)}` : 'Registrar período mensual',fields,mode,record});
  }
  toggleEquipment(key:string,checked:boolean) { this.selectedEquipment.update(current => { const next=new Set(current);if(checked)next.add(key);else next.delete(key);return next; }); }
  async save(values:Record<string,string>) {
    try {
      const editor=this.editor()!;
      if (!this.declared()) throw new Error('Confirma que el conteo corresponde a equipos con instalación reportada en el mes.');
      if (editor.mode === 'reported-total' && !/^\d+$/.test(values['installedCount'])) throw new Error('Ingresa una cantidad entera igual o mayor que cero.');
      const month=editor.record?.month || values['month'];
      await this.store.saveXdrMonth({id:editor.record?.id || this.store.id('xdr-month'),month,mode:editor.mode,installedCount:editor.mode === 'reported-total' ? Number(values['installedCount']) : 0,source:values['source'],reportDate:values['reportDate'],notes:values['notes']},values['reason'],[...this.selectedEquipment()]);
      this.editor.set(null);this.chooseMonth(month);
    } catch(error) { this.error.set(error instanceof Error ? error.message : 'No se pudo registrar el período.'); }
  }
}
