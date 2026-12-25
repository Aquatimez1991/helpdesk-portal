import { RelatedTicketsComponent } from '../tickets/related-tickets.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { PrototypeShellComponent } from './prototype-shell.component';
import { OperationStore } from './operation.store';
import { compareVersions, displayDate, EndpointRecord, normalizeKey } from './operation.model';
import { EditorField, RecordEditorComponent } from './record-editor.component';
import { TraceComponent } from './trace.component';
import { DetailFocusDirective } from './detail-focus.directive';
import { XdrMonthChartsComponent } from './xdr-month-charts.component';
@Component({ selector: 'app-endpoints', imports: [PrototypeShellComponent, RouterLink, RecordEditorComponent, TraceComponent, DetailFocusDirective, XdrMonthChartsComponent, RelatedTicketsComponent], changeDetection: ChangeDetectionStrategy.OnPush, templateUrl: './endpoints.component.html' })
export class EndpointsComponent {
  readonly store = inject(OperationStore); private readonly router = inject(Router); private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly chartsView = computed(() => this.params().get('view') === 'charts');
  readonly query = computed(() => this.params().get('q') || ''); readonly platform = computed(() => this.params().get('platform') || '');
  readonly review = computed(() => this.params().get('review') || '');
  readonly selected = computed(() => this.store.endpoints().find(e => e.id === this.params().get('record')));
  readonly platforms = computed(() => [...new Set(this.store.endpoints().map(e => e.platform))].sort());
  readonly rows = computed(() => this.store.endpoints().filter(e => (!this.platform() || e.platform === this.platform()) && (!this.review() || (this.review() === 'duplicates' ? this.candidates(e).length > 0 : this.review() === 'offline' ? e.connection === 'Desconectado' : this.review() === 'health' ? e.health.includes('daño') : e.health === 'No determinado')) && [e.hostname, e.agentId, e.assetId, e.user, ...e.observations.map(o => o.ip)].join(' ').toLowerCase().includes(this.query().toLowerCase())));
  readonly page = computed(() => Math.max(1, Number(this.params().get('page')) || 1));
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.rows().length / 8)));
  readonly currentPage = computed(() => Math.min(this.page(), this.pageCount()));
  readonly visible = computed(() => this.rows().slice((this.currentPage() - 1) * 8, this.currentPage() * 8));
  readonly editor = signal<{ title: string; fields: EditorField[]; endpoint: EndpointRecord } | null>(null);
  readonly error = signal(''); readonly date = displayDate; readonly target = signal(''); readonly targetPlatform = signal('Windows 11');
  readonly lookupDate = signal('');
  readonly observations = computed(() => [...(this.selected()?.observations || [])].sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt)));
  readonly datedObservations = computed(() => this.observations().filter(o => o.observedAt && new Date(o.observedAt).toLocaleDateString('en-CA', { timeZone: 'America/Lima' }) === this.lookupDate()));
  originalEntries(fields: Record<string, string> | undefined) { return Object.entries(fields || {}); }
  filter(key: string, value: string) { void this.router.navigate([], { relativeTo: this.route, queryParams: { [key]: value || null, ...(key === 'page' ? {} : { page: null }) }, queryParamsHandling: 'merge' }); }
  candidates(endpoint: EndpointRecord) { return this.store.endpoints().filter(e => e.id !== endpoint.id && normalizeKey(e.hostname) === normalizeKey(endpoint.hostname)); }
  count(platform: string) { return this.store.endpoints().filter(e => e.platform === platform).length; }
  versionLabel(endpoint: EndpointRecord) {
    if (!this.target() || endpoint.platform !== this.targetPlatform()) return 'Versión sin evaluar';
    const result = compareVersions(endpoint.version, this.target());
    return result === null ? 'Formato no comparable' : result < 0 ? 'Inferior a referencia declarada' : result > 0 ? 'Superior a referencia declarada' : 'Coincide con referencia declarada';
  }
  startReview(endpoint: EndpointRecord) {
    this.error.set(''); this.editor.set({ title: 'Revisar ' + endpoint.agentId, endpoint, fields: [{ key: 'decision', label: 'Decisión de revisión', type: 'select', value: endpoint.decision, required: true, options: ['Pendiente', 'Evidencia insuficiente', 'Coexistencia legítima', 'Posible reinstalación', 'Reinstalación propuesta', 'Duplicado confirmado por revisión', 'Retiro propuesto'].map(value => ({ value, label: value })), hint: 'Conserva ambos registros y sus historiales. Una propuesta de retiro no ejecuta una depuración real.' }] });
  }
  async save(v: Record<string, string>) { try { await this.store.reviewEndpoint(this.editor()!.endpoint.id, v['decision'], v['reason']); this.editor.set(null); } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo registrar la revisión.'); } }
}
