import { RelatedTicketsComponent } from '../tickets/related-tickets.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { PrototypeShellComponent } from './prototype-shell.component';
import { OperationStore } from './operation.store';
import { AccessKind, AccessRecord, displayDate, Subject } from './operation.model';
import { EditorField, RecordEditorComponent } from './record-editor.component';
import { TraceComponent } from './trace.component';
import { DetailFocusDirective } from './detail-focus.directive';
const opts = (values: string[]) => values.map(value => ({ value, label: value }));
@Component({ selector: 'app-access', imports: [PrototypeShellComponent, RouterLink, RecordEditorComponent, TraceComponent, DetailFocusDirective, RelatedTicketsComponent], changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './access.component.html',
})
export class AccessComponent {
  readonly store = inject(OperationStore); private readonly router = inject(Router); private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly tab = computed(() => this.params().get('tab') || 'VPN'); readonly query = computed(() => this.params().get('q') || '');
  readonly status = computed(() => this.params().get('status') || ''); readonly group = computed(() => this.params().get('group') || '');
  readonly selected = computed(() => this.store.access().find(r => r.id === this.params().get('record')));
  readonly linkedIdentity = computed(() => this.tab() === 'Identidades' ? this.store.identities().find(item => item.id === this.params().get('identityRecord')) : undefined);
  readonly linkedGroup = computed(() => this.tab() === 'Grupos' ? this.store.groups().find(item => item.id === this.params().get('groupRecord')) : undefined);
  readonly rows = computed(() => this.store.access().filter(r => r.kind === this.tab() && (!this.status() || r.status === this.status()) && (!this.group() || r.groupId === this.group()) && [r.name, r.owner, r.resource, r.policy, r.scope, ...r.subjects.map(s => s.value)].join(' ').toLocaleLowerCase().includes(this.query().toLocaleLowerCase())));
  readonly editor = signal<{ title: string; fields: EditorField[]; kind: 'access' | 'group'|'identity'; record?: AccessRecord } | null>(null);
  readonly date = displayDate; readonly tabs = ['VPN', 'Cortex', 'Firewall', 'Grupos', 'Identidades']; readonly identities = this.store.identities;
  readonly filterLinks = ['Registrado', 'Solicitado', 'Retirado'];
  readonly membershipCount = computed(() => this.store.access().filter(a => a.kind === 'VPN' && a.status === 'Registrado').length);
  readonly otherCount = computed(() => this.store.access().filter(a => a.kind !== 'VPN').length);
  constructor() { this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => this.editor.set(null)); }
  filter(key: string, value: string) { void this.router.navigate([], { relativeTo: this.route, queryParams: { [key]: value || null, record: null }, queryParamsHandling: 'merge' }); }
  members(id: string) { return this.store.access().filter(a => a.kind === 'VPN' && a.groupId === id); }
  startIdentity() {this.error.set('');this.editor.set({kind:'identity',title:'Registrar identidad inventariada',fields:[{key:'name',label:'Nombre completo',required:true},{key:'username',label:'Nombre de usuario',required:true},{key:'domain',label:'Dominio o proveedor de identidad',required:true},{key:'source',label:'Fuente de la identidad',required:true},{key:'sourceId',label:'Identificador en la fuente'},{key:'email',label:'Correo'}]});}
  startGroup() { this.editor.set({ kind: 'group', title: 'Nuevo grupo VPN', fields: [{ key: 'name', label: 'Nombre del grupo', required: true }, { key: 'description', label: 'Descripción', type: 'textarea' }] }); }
  edit(record?: AccessRecord) {
    const kind: AccessKind = record?.kind ?? (this.tab() === 'Cortex' ? 'Cortex' : this.tab() === 'Firewall' ? 'Firewall' : 'VPN');
    const fields: EditorField[] = [{ key: 'name', label: 'Nombre del registro', required: true, value: record?.name }, { key: 'owner', label: 'Responsable', value: record?.owner }, { key: 'policy', label: 'Referencia de regla, política o asignación', value: record?.policy }, { key: 'scope', label: 'Ámbito o tipo de permiso', value: record?.scope, hint: kind === 'Cortex' ? 'USB, lectora (tipo por confirmar), ejecución permitida u otro.' : 'La nomenclatura Internet/externo requiere validación.' }];
    if (kind === 'VPN') fields.push({ key: 'groupId', label: 'Grupo VPN', type: 'select', required: true, value: record?.groupId || this.store.groups()[0]?.id, options: this.store.groups().map(g => ({ value: g.id, label: g.name })) }, { key: 'identityId', label: 'Identidad inventariada (no cuenta de Cyberdesk)', type: 'select', required: true, value: record?.subjects[0]?.ref || this.identities()[0]?.id, options: this.identities().map(p => ({ value: p.id, label: `${p.name} · ${p.username}@${p.domain}` })) });
    else fields.push({ key: 'subjects', label: 'Sujetos · uno por línea, tipo|valor|referencia opcional', type: 'textarea', required: true, value: record?.subjects.map(s => `${s.type}|${s.value}${s.ref ? '|' + s.ref : ''}`).join('\n') || '', hint: 'Tipos: Identidad, Grupo, IP/CIDR, Entidad, Aplicación, Host. No se resuelven nombres automáticamente.' });
    fields.push({ key: 'resource', label: 'Recurso y alcance de configuración', type: 'textarea', value: record?.resource, hint: 'Firewall: origen, destino, servicio, puerto/protocolo y acción registrada. Cortex: dispositivo, ejecutable e identificadores aportados.' }, { key: 'status', label: 'Estado registrado', type: 'select', value: record?.status || 'Solicitado', options: opts(['Solicitado', 'Registrado', 'Retirado']) }, { key: 'approval', label: 'Aprobación administrativa', value: record?.approval || 'No informada' }, { key: 'justification', label: 'Justificación del acceso', type: 'textarea', value: record?.justification }, { key: 'source', label: 'Fuente o evidencia (texto)', value: record?.source || 'Registro manual', required: true }, { key: 'observedAt', label: 'Fecha observada, si se conoce', type: 'datetime-local', hint: 'Fecha declarada en Lima; vacía si no se conoce.' });
    this.error.set(''); this.editor.set({ kind: 'access', title: `${record ? 'Editar' : 'Registrar'} ${kind}`, fields, record: record ?? { id: this.store.id('access'), kind } as AccessRecord });
  }
  readonly error = signal('');
  async save(v: Record<string, string>) {
    try {
      const editor = this.editor()!;
      if (editor.kind === 'identity') await this.store.saveIdentity({name:v['name'],username:v['username'],domain:v['domain'],source:v['source'],sourceId:v['sourceId'],email:v['email']},v['reason']);
      else if (editor.kind === 'group') await this.store.addGroup(v['name'], v['description'], v['reason']);
      else {
        const base = editor.record!;
        const identity = this.identities().find(p => p.id === v['identityId']);
        const subjects: Subject[] = identity ? [{ type: 'Identidad', value: `${identity.username} · ${identity.domain}`, ref: identity.id }] : v['subjects'].split('\n').filter(s => s.trim()).map(s => {
          const [type, value, ref] = s.split('|').map(x => x.trim());
          if (!['Identidad', 'Grupo', 'IP/CIDR', 'Entidad', 'Aplicación', 'Host'].includes(type) || !value) throw new Error('Revisa los sujetos: usa un tipo válido y un valor por línea.');
          return { type: type as Subject['type'], value, ref };
        });
        await this.store.saveAccess({ ...base, name: v['name'], owner: v['owner'], groupId: v['groupId'] || '', subjects, scope: v['scope'], resource: v['resource'], policy: v['policy'], justification: v['justification'], status: v['status'] as AccessRecord['status'], approval: v['approval'], effective: 'No comprobado', source: v['source'], observedAt: v['observedAt'] ? new Date(v['observedAt'] + '-05:00').toISOString() : base.observedAt || '', events: base.events || [] }, v['reason']);
      }
      this.editor.set(null);
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo registrar el cambio.'); }
  }
}
