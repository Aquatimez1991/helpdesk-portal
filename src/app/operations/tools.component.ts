import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { PrototypeShellComponent } from './prototype-shell.component';
import { OperationStore } from './operation.store';
import { CanonicalField, ColumnMap, ComparisonReference, ComparisonResult, CsvOperation, CsvRow, displayDate, ImportBatch, ResultCategory } from './operation.model';
import { csvCell, normalizeTimestamp } from './csv-engine';
interface WorkerReply { type: string; headers: string[]; sample: CsvRow[]; total: number; processed: number; phase: string; results: ComparisonResult[]; message: string; }
@Component({ selector: 'app-tools', imports: [PrototypeShellComponent, RouterLink], changeDetection: ChangeDetectionStrategy.OnPush, templateUrl: './tools.component.html' })
export class ToolsComponent {
  readonly emptySelection = new Set<number>();
  readonly store = inject(OperationStore); private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly tab = computed(() => this.params().get('tab') || 'compare');
  readonly operation = signal<CsvOperation>(this.route.snapshot.queryParamMap.get('operation') === 'xdr' ? 'xdr' : 'vpn');
  readonly source = signal(''); readonly observedAt = signal('');
  readonly delimiter = signal(';'); readonly encoding = signal('utf-8'); readonly fileName = signal('');
  readonly headers = signal<string[]>([]); readonly sample = signal<CsvRow[]>([]); readonly total = signal(0);
  readonly mapping = signal<ColumnMap>({}); readonly reference = signal<ComparisonReference | null>(null);
  readonly results = signal<ComparisonResult[]>([]); readonly compared = signal(false); readonly preview = signal(false); readonly confirmed = signal(false);
  readonly busy = signal(false); readonly progress = signal({ phase: '', processed: 0, total: 0 }); readonly error = signal('');
  readonly selected = signal<Set<number>>(new Set()); readonly category = signal(''); readonly page = signal(1); readonly expanded = signal<number | null>(null);
  readonly reason = signal(''); readonly acknowledged = signal(false); readonly date = displayDate;
  readonly fields = computed<{ key: CanonicalField; label: string }[]>(() => this.operation() === 'vpn' ? [
    { key: 'sourceId', label: 'ID de identidad en la fuente' }, { key: 'username', label: 'Usuario' }, { key: 'domain', label: 'Dominio / proveedor' }, { key: 'email', label: 'Correo' }, { key: 'name', label: 'Nombre (solo candidatos)' },
  ] : [
    { key: 'agentId', label: 'ID de agente *' }, { key: 'assetId', label: 'ID de activo' }, { key: 'hostname', label: 'Hostname *' }, { key: 'domain', label: 'Dominio' }, { key: 'username', label: 'Usuario observado' }, { key: 'platform', label: 'Plataforma y versión de SO' }, { key: 'version', label: 'Versión de agente' }, { key: 'connection', label: 'Conexión informada' }, { key: 'health', label: 'Salud informada' }, { key: 'ip', label: 'IP observada' }, { key: 'observedAt', label: 'Fecha observada con zona *' }, { key: 'lastSeen', label: 'Última conexión con zona' },
  ]);
  readonly counts = computed(() => { const counts: Partial<Record<ResultCategory, number>> = {}; for (const r of this.results()) counts[r.category] = (counts[r.category] || 0) + 1; return counts; });
  readonly categories = computed(() => Object.entries(this.counts()));
  readonly filtered = computed(() => this.results().filter(r => !this.category() || r.category === this.category()));
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / 10)));
  readonly visible = computed(() => this.filtered().slice((this.page()-1)*10, this.page()*10));
  readonly eligible = computed(() => this.results().filter(r => r.eligible));
  readonly proposals = computed(() => this.results().filter(r => r.eligible && this.selected().has(r.line)));
  private worker: Worker | null = null;
  constructor() { inject(DestroyRef).onDestroy(() => this.worker?.terminate()); }
  invalidate() { this.results.set([]); this.compared.set(false); this.preview.set(false); this.confirmed.set(false); this.selected.set(new Set()); this.error.set(''); this.page.set(1); this.category.set(''); this.expanded.set(null); this.reason.set(''); this.acknowledged.set(false); }
  resetFile() { this.worker?.terminate(); this.worker = null; this.headers.set([]); this.sample.set([]); this.fileName.set(''); this.total.set(0); this.busy.set(false); this.reference.set(null); this.mapping.set({}); this.invalidate(); }
  chooseOperation(operation: string) { this.resetFile(); this.operation.set(operation === 'xdr' ? 'xdr' : 'vpn'); }
  chooseFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0]; this.resetFile();
    if (!file) return;
    this.fileName.set(file.name); this.busy.set(true); this.progress.set({ phase: 'parse', processed: 0, total: 0 });
    try {
      this.worker = new Worker(new URL('./csv.worker', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.type === 'progress') this.progress.set({ phase: data.phase, processed: data.processed, total: data.total });
        else if (data.type === 'error') { this.busy.set(false); this.error.set(data.message); }
        else if (data.type === 'parsed') { this.headers.set(data.headers); this.sample.set(data.sample); this.total.set(data.total); this.reference.set(this.store.reference()); this.busy.set(false); }
        else if (data.type === 'compared') { this.results.set(data.results); this.compared.set(true); this.busy.set(false); this.selected.set(new Set()); }
      };
      this.worker.onerror = () => { this.busy.set(false); this.error.set('El proceso de CSV no pudo completarse. No se modificó el inventario.'); };
      this.worker.postMessage({ type: 'parse', file, delimiter: this.delimiter(), encoding: this.encoding() });
    } catch { this.busy.set(false); this.error.set('El navegador no permite iniciar el procesamiento local del CSV. No se modificó el inventario.'); }
  }
  cancel() { this.resetFile(); this.error.set('Proceso cancelado. No se aplicó ningún cambio al inventario.'); }
  map(key: CanonicalField, value: string) { this.mapping.update(m => ({ ...m, [key]: Number(value) })); this.invalidate(); }
  async refreshReference() { await this.store.load();this.reference.set(this.store.reference()); this.invalidate(); }
  compare() {
    this.invalidate(); const map = this.mapping(); const mapped = Object.values(map).filter(i => i !== undefined && i >= 0);
    const has = (key: CanonicalField) => map[key] !== undefined && map[key]! >= 0;
    if (new Set(mapped).size !== mapped.length) { this.error.set('Una columna no puede representar dos campos distintos. Revisa el mapeo.'); return; }
    if (!this.source().trim()) { this.error.set('Indica la fuente del archivo; sus identificadores dependen de ese contexto.'); return; }
    if (this.operation() === 'vpn' && !(has('sourceId') || has('email') || has('name') || (has('username') && has('domain')))) { this.error.set('Mapea un ID, correo, nombre para revisión o usuario y dominio.'); return; }
    if (this.operation() === 'xdr' && (!has('agentId') || !has('hostname') || (!has('observedAt') && !normalizeTimestamp(this.observedAt())))) { this.error.set('Mapea ID de agente, hostname y fecha observada; o declara una fecha ISO con zona para todo el lote.'); return; }
    if (!this.worker || !this.reference()) return;
    this.busy.set(true); this.progress.set({ phase: 'compare', processed: 0, total: this.total() });
    this.worker.postMessage({ type: 'compare', input: { operation: this.operation(), mapping: map, source: this.source().trim(), observedAt: this.observedAt().trim(), reference: this.reference() } });
  }
  select(line: number, checked: boolean) { this.selected.update(current => { const next = new Set(current); if (checked) next.add(line); else next.delete(line); return next; }); this.preview.set(false); }
  selectEligible() { this.selected.set(new Set(this.eligible().map(r => r.line))); this.preview.set(false); }
  async confirm() {
    if(this.store.busy())return;
    if (!this.preview() || this.confirmed() || !this.acknowledged() || this.reason().trim().length < 8 || !this.proposals().length) { this.error.set('Revisa la vista previa, explica el motivo y confirma los cambios seleccionados.'); return; }
    try {
      const batch: ImportBatch = { id: this.store.id('batch'), file: this.fileName(), source: this.source().trim(), observedAt: this.observedAt().trim(), receivedAt: new Date().toISOString(), referenceRevision: this.reference()!.revision, mapping: { ...this.mapping() }, operation: this.operation(), total: this.total(), counts: this.counts(), applied: 0, actor: this.store.actor, reason: this.reason().trim(), status: this.store.backend ? 'Confirmado en servidor' : 'Confirmado en prototipo' };
      await this.store.confirmBatch(batch, this.proposals()); this.confirmed.set(true); this.error.set('');
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo confirmar.'); }
  }
  download(content: string, name: string) { const url = URL.createObjectURL(new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  exportResults() {
    const headers = ['Fila', 'Resultado', 'Criterio', 'Destino', ...this.headers().map(h => 'Original: ' + h)];
    this.download([headers, ...this.results().map(r => [r.line, r.category, r.reason, r.targetId, ...r.original])].map(row => row.map(csvCell).join(';')).join('\r\n'), 'cyberdesk-comparacion.csv');
  }
  sampleFile() {
    const content = this.operation() === 'vpn' ? 'id;usuario;dominio;correo;nombre\n001;pdemo;laboratorio.example;pdemo@laboratorio.example;Persona Demo\n002;pdemo2;laboratorio.example;pdemo2@laboratorio.example;Persona Demo\n;;;;Persona Demo\n099;nuevo;laboratorio.example;nuevo@laboratorio.example;Persona Nueva' : 'agente;activo;host;usuario;plataforma;version;conexion;salud;ip;observado\nAG-DEMO-001;ACTIVO-DEMO-01;HOST-DEMO-01;pdemo;Windows 11;8.10.0;Conectado;;192.0.2.40;2026-10-30T15:00:00Z\nAG-DEMO-NUEVO;ACTIVO-DEMO-NUEVO;HOST-DEMO-NUEVO;aejemplo;Windows 11;8.10.0;Conectado;;192.0.2.41;2026-10-30T15:00:00Z\nAG-DEMO-001;ACTIVO-DEMO-01;HOST-DEMO-01;pdemo;Windows 11;8.8.0;Desconectado;;192.0.2.5;2026-10-01T15:00:00Z\nAG-REVISAR;;HOST-DEMO-01;;Windows 11;;;;192.0.2.42;2026-10-30T15:00:00Z';
    this.download(content, `cyberdesk-${this.operation()}-ejemplo.csv`);
  }
  mappingText(mapping: ColumnMap) { return Object.entries(mapping).filter(([, index]) => index! >= 0).map(([field, index]) => `${field} → columna ${index! + 1}`).join(' · '); }
  valuesText(result: ComparisonResult) { return Object.entries(result.values).map(([key, value]) => `${key}: ${value || 'No informado'}`).join(' · '); }
}
