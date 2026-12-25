import { RelatedTicketsComponent } from '../tickets/related-tickets.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { PrototypeShellComponent } from './prototype-shell.component';
import { OperationStore } from './operation.store';
import { ApplicationRecord, displayDate, Finding, latestReports, Publication } from './operation.model';
import { EditorField, RecordEditorComponent } from './record-editor.component';
import { TraceComponent } from './trace.component';
import { DetailFocusDirective } from './detail-focus.directive';
const options = (values: string[]) => values.map(value => ({ value, label: value }));
@Component({ selector: 'app-applications', imports: [PrototypeShellComponent, RouterLink, RecordEditorComponent, TraceComponent, DetailFocusDirective, RelatedTicketsComponent], changeDetection: ChangeDetectionStrategy.OnPush, templateUrl: './applications.component.html' })
export class ApplicationsComponent {
  readonly store = inject(OperationStore); private readonly router = inject(Router); private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly query = computed(() => this.params().get('q') || ''); readonly tab = computed(() => this.params().get('tab') || 'applications');
  readonly exposure = computed(() => this.params().get('exposure') || '');
  readonly selected = computed(() => this.store.applications().find(a => a.id === this.params().get('record')));
  readonly linkedServer = computed(() => this.tab() === 'servers' ? this.store.servers().find(item => item.id === this.params().get('serverRecord')) : undefined);
  readonly rows = computed(() => this.store.applications().filter(a => (!this.exposure() || this.publicationScopes(a).some(scope => scope === this.exposure())) && [a.name, a.owner, a.technicalOwner, a.environment, ...a.serverIds.map(id => this.serverName(id))].join(' ').toLowerCase().includes(this.query().toLowerCase())));
  readonly editor = signal<{ title: string; fields: EditorField[]; action: 'application' | 'server' | 'publication' | 'retire' | 'report'; app?: ApplicationRecord; publication?: Publication } | null>(null);
  readonly error = signal(''); readonly date = displayDate; readonly latest = latestReports;
  readonly reportScope = signal(''); readonly reportId = signal('');
  readonly chosenScope = computed(() => this.reportScope() || this.selected()?.reports[0]?.scope || '');
  readonly latestForScope = computed(() => this.latest(this.selected()?.reports || [], this.chosenScope()));
  readonly uncertainLatest = computed(() => this.latestForScope().length !== 1 || this.latestForScope().some(r => !r.analyzedAt || Number.isNaN(Date.parse(r.analyzedAt))));
  readonly shownReport = computed<import('./operation.model').AnalysisReport | undefined>(() => this.selected()?.reports.find(r => r.id === this.reportId() && r.scope === this.chosenScope()) || this.latestForScope()[0]);
  filter(key: string, value: string) { void this.router.navigate([], { relativeTo: this.route, queryParams: { [key]: value || null }, queryParamsHandling: 'merge' }); }
  serverName(id: string) { return this.store.servers().find(s => s.id === id)?.name || 'Servidor no identificado'; }
  hosted(id: string) { return this.store.applications().filter(a => a.serverIds.includes(id)); }
  publicationScopes(app: ApplicationRecord) { return [...new Set(app.publications.filter(p => p.status === 'Registrada').map(p => p.scope))]; }
  scopes(app: ApplicationRecord) { return [...new Set(app.reports.map(r => r.scope))]; }
  edit(app?: ApplicationRecord) {
    this.error.set(''); this.editor.set({ title: app ? 'Editar aplicación' : 'Registrar aplicación', action: 'application', app, fields: [
      { key: 'name', label: 'Nombre de la aplicación', required: true, value: app?.name }, { key: 'description', label: 'Descripción', type: 'textarea', value: app?.description },
      { key: 'owner', label: 'Responsable funcional', value: app?.owner }, { key: 'technicalOwner', label: 'Responsable técnico', value: app?.technicalOwner }, { key: 'environment', label: 'Entorno', required: true, value: app?.environment },
      { key: 'status', label: 'Estado de la aplicación', type: 'select', value: app?.status || 'Registrada', options: options(['Registrada', 'Baja registrada']), hint: 'Una baja registrada no retira automáticamente sus publicaciones. Revisa cada alcance.' },
      { key: 'serverIds', label: 'Identificadores de servidores · uno por línea', type: 'textarea', value: app?.serverIds.join('\n'), hint: this.store.servers().map(s => `${s.id}: ${s.name}`).join(' · ') },
    ] });
  }
  addServer() { this.error.set(''); this.editor.set({ title: 'Registrar servidor', action: 'server', fields: [{ key: 'name', label: 'Hostname o referencia de servidor', required: true }, { key: 'owner', label: 'Responsable del servidor', required: true }, { key: 'ip', label: 'IP observada, si se conoce', hint: 'No identifica por sí sola un host XDR.' }] }); }
  addPublication(app: ApplicationRecord) { this.error.set(''); this.editor.set({ title: 'Registrar publicación', action: 'publication', app, fields: [{ key: 'scope', label: 'Alcance', type: 'select', required: true, value: 'Interna', options: options(['Interna', 'Internet']) }, { key: 'location', label: 'Ubicación o URL (solo texto)', required: true }, { key: 'protection', label: 'Protección registrada', type: 'select', value: 'No informado', options: options(['No informado', 'WAF', 'Cloud WAF', 'WAF y Cloud WAF']) }, { key: 'publishedAt', label: 'Fecha de publicación conocida', type: 'date' }, { key: 'wafAt', label: 'Fecha de incorporación al WAF conocida', type: 'date' }, { key: 'source', label: 'Fuente o evidencia', required: true, value: 'Registro manual' }] }); }
  retire(app: ApplicationRecord, publication: Publication) { this.error.set(''); this.editor.set({ title: `Retirar publicación ${publication.scope}`, action: 'retire', app, publication, fields: [{ key: 'retiredAt', label: 'Fecha declarada de retiro', type: 'date', required: true, hint: 'Solo afecta esta publicación. El resto y la aplicación conservan su estado.' }] }); }
  addReport(app: ApplicationRecord) { this.error.set(''); this.editor.set({ title: 'Registrar reporte de análisis', action: 'report', app, fields: [
    { key: 'reference', label: 'Referencia del reporte', required: true }, { key: 'scope', label: 'Alcance exacto (entorno y versión)', required: true, value: app.reports[0]?.scope || app.environment },
    { key: 'analyst', label: 'Persona o equipo que analizó', required: true }, { key: 'analyzedAt', label: 'Fecha declarada del análisis (Lima)', type: 'datetime-local' },
    { key: 'findings', label: 'Hallazgos · uno por línea: severidad|título|evidencia', type: 'textarea', required: true, hint: 'Severidades: Crítica, Alta, Media, Baja, No informada. Registro de hallazgos; no se procesan PDF. Para un reporte sin hallazgos, escribe SIN HALLAZGOS INFORMADOS.' },
  ] }); }
  async save(v: Record<string, string>) {
    try {
      const e = this.editor()!;
      if (e.action === 'application') {
        const serverIds = [...new Set(v['serverIds'].split('\n').map(s => s.trim()).filter(Boolean))];
        if (serverIds.some(id => !this.store.servers().some(s => s.id === id))) throw new Error('Usa identificadores de servidores existentes. Registra primero el servidor que falte.');
        await this.store.saveApplication({ id: e.app?.id || this.store.id('app'), name: v['name'], description: v['description'], owner: v['owner'], technicalOwner: v['technicalOwner'], environment: v['environment'], status: v['status'] as ApplicationRecord['status'], serverIds, publications: e.app?.publications || [], reports: e.app?.reports || [], events: e.app?.events || [] }, v['reason']);
      } else if (e.action === 'server') await this.store.addServer(v['name'], v['owner'], v['ip'], v['reason']);
      else if (e.action === 'publication') await this.store.publication(e.app!.id, { id: this.store.id('publication'), scope: v['scope'] as Publication['scope'], location: v['location'], protection: v['protection'], publishedAt: v['publishedAt'], wafAt: v['wafAt'], retiredAt: '', status: 'Registrada', source: v['source'] }, v['reason']);
      else if (e.action === 'report') {
        const findings: Finding[] = v['findings'] === 'SIN HALLAZGOS INFORMADOS' ? [] : v['findings'].split('\n').filter(Boolean).map(line => {
          const [severity, title, evidence] = line.split('|').map(x => x.trim());
          if (!['Crítica', 'Alta', 'Media', 'Baja', 'No informada'].includes(severity) || !title || !evidence) throw new Error('Revisa los hallazgos: usa severidad|título|evidencia en cada línea.');
          return { id: this.store.id('finding'), severity: severity as Finding['severity'], title, evidence };
        });
        await this.store.addReport(e.app!.id, { id: this.store.id('report'), reference: v['reference'], scope: v['scope'], analyst: v['analyst'], analyzedAt: v['analyzedAt'] ? new Date(v['analyzedAt'] + '-05:00').toISOString() : '', findings }, v['reason']);
      } else {
        if (e.publication!.publishedAt && v['retiredAt'] < e.publication!.publishedAt) throw new Error('El retiro no puede ser anterior a la publicación registrada.');
        await this.store.retirePublication(e.app!.id, e.publication!.id, v['retiredAt'], v['reason']);
      }
      this.editor.set(null);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo guardar.'); }
  }
}
