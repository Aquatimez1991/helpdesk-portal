import { Component, EventEmitter, inject, Input, OnChanges, Output, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { DialogComponent } from '../shared/dialog.component';
import { BadgeComponent } from '../shared/badge.component';
import { PRIORITIES, Ticket, TicketStatus, allowedStatuses, fromLimaInput, isActive, slaLabel, slaState, toLimaInput, waitLabel } from './ticket.model';
import { TicketStore } from './ticket.store';
import { TicketLinksComponent } from './ticket-links.component';
import { TicketSummaryComponent } from '../ai/ticket-summary.component';
import { NoteDraftComponent } from '../ai/note-draft.component';

@Component({
  selector: 'app-ticket-detail', imports: [DialogComponent, BadgeComponent, ReactiveFormsModule, DatePipe, TicketLinksComponent, TicketSummaryComponent, NoteDraftComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <app-dialog [title]="ticket.id + ': ' + ticket.title" [drawer]="true" (closed)="closed.emit()">
      <div class="detail-top"><span class="eyebrow">{{ ticket.kind }} <span>/</span> {{ ticket.id }}</span><h2>{{ ticket.title }}</h2><div class="detail-badges"><app-badge [value]="ticket.status" /><app-badge [value]="ticket.priority" /><span class="category-tag">{{ ticket.category }}</span></div></div>
      <div class="detail-tabs" role="tablist" aria-label="Información del ticket"><button role="tab" id="context-tab" aria-controls="context-panel" [attr.aria-selected]="tab() === 'context'" [attr.tabindex]="tab() === 'context' ? 0 : -1" (click)="tab.set('context')" (keydown.arrowright)="switchTab($event, 'history')" [class.active]="tab() === 'context'">Contexto y seguimiento</button><button role="tab" id="history-tab" aria-controls="history-panel" [attr.aria-selected]="tab() === 'history'" [attr.tabindex]="tab() === 'history' ? 0 : -1" (click)="tab.set('history')" (keydown.arrowleft)="switchTab($event, 'context')" [class.active]="tab() === 'history'">Trazabilidad <span>{{ ticket.events.length }}</span></button></div>
      @if (tab() === 'context') {
        <div role="tabpanel" id="context-panel" aria-labelledby="context-tab">
          <app-ticket-summary [ticketId]="ticket.id" [version]="ticket.version" />
          <div class="detail-context"><h3>Descripción del caso</h3><p class="preserve-lines">{{ ticket.description }}</p><div class="context-grid"><div><small>Solicitante</small><strong>{{ ticket.requester }}</strong><span>{{ ticket.requesterEmail || 'Sin correo' }}</span></div><div><small>Activo o servicio</small><strong>{{ ticket.asset || 'No especificado' }}</strong><span>Registrado {{ ticket.createdAt | date:'dd MMM yyyy, HH:mm':'-0500' }}</span></div><div><small>Recepción</small><strong>{{ ticket.channel || 'Canal sin registrar' }}</strong><span>{{ ticket.receivedAt ? 'Recibido ' + (ticket.receivedAt | date:'dd MMM yyyy, HH:mm':'-0500') : 'Hora de recepción sin registrar' }}</span></div><div><small>Ticket oficial</small><strong>{{ ticket.officialTicket || 'Aún sin vincular' }}</strong></div><div><small>Primera atención</small><strong>{{ ticket.firstActionAt ? (ticket.firstActionAt | date:'dd MMM yyyy, HH:mm':'-0500') : 'Aún sin marcar' }}</strong>@if (waitLabel(ticket); as wait) {<span>{{ wait }}</span>}</div></div>
          @if (isActive(ticket)) {<div class="next-step" [class.missing]="!ticket.nextAction || !ticket.assigneeId"><i class="pi pi-directions" aria-hidden="true"></i><div><strong>Siguiente acción</strong><span>{{ ticket.nextAction || 'Sin definir. Indica qué falta para que otro turno pueda continuar.' }}</span><small>{{ ticket.assigneeId ? 'A cargo de ' + (store.analyst(ticket.assigneeId)?.name ?? 'Usuario no disponible') : 'Sin responsable asignado' }}</small></div></div>}
          @if (ticket.evidence) {<h3>Indicadores y referencias</h3><pre class="evidence-text">{{ ticket.evidence }}</pre>}
          <div class="detail-sla"><i class="pi pi-clock" aria-hidden="true"></i><div><strong>Objetivo de atención</strong><span class="sla" [attr.data-state]="slaState(ticket, store.now())">{{ slaLabel(ticket, store.now()) }}</span></div><span>{{ ticket.dueAt | date:'dd MMM, HH:mm':'-0500' }} · Lima</span></div></div>
          <app-ticket-links [ticket]="ticket" />
          @if (store.canWrite()) {<form [formGroup]="form" (ngSubmit)="save()" class="detail-edit"><h3>Actualizar seguimiento</h3><div class="form-grid"><label>Estado<select formControlName="status">@for (s of nextStatuses; track s) {<option [value]="s">{{ s }}</option>}</select></label><label>Prioridad<select formControlName="priority">@for (p of priorities; track p) {<option [value]="p">{{ p }}</option>}</select></label></div><label>Responsable<select formControlName="assigneeId"><option value="">Sin asignar</option>@if (unavailableAssignee; as a) {<option [value]="a.id">{{ a.name }} · no disponible para nuevas asignaciones</option>}@for (a of analysts(); track a.id) {<option [value]="a.id">{{ a.name }}</option>}</select></label>@if (!finishing) {<label>Siguiente acción<input formControlName="nextAction" maxlength="300" placeholder="Qué falta hacer y con quién"></label>}<label>Ticket oficial<input formControlName="officialTicket" maxlength="40" placeholder="Número de Mesa de Ayuda, cuando exista"></label><div class="with-action"><label>Primera atención (hora de Lima)<input type="datetime-local" formControlName="firstActionAt" [min]="earliest" [max]="latest" aria-describedby="first-action-hint"></label>@if (!ticket.firstActionAt) {<button class="button secondary" type="button" aria-label="Marcar la primera atención con la hora actual" (click)="attendNow()">Ahora</button>}</div><p class="form-hint" id="first-action-hint">La primera gestión real de una persona. Abrir el ticket o un acuse automático no cuentan. {{ ticket.firstActionAt ? 'Si la corriges, explica el motivo en la nota.' : 'Describe en la nota qué se hizo.' }}</p><label>Nota de seguimiento<textarea formControlName="note" rows="3" maxlength="3000" placeholder="Documenta el análisis, las acciones realizadas o el siguiente paso."></textarea></label><app-note-draft [ticketId]="ticket.id" [status]="form.controls.status.value" [note]="form.controls.note" /><p class="form-hint">Para resolver o cerrar, documenta el resultado con al menos 12 caracteres. Todo cambio se guarda en el historial del servidor.</p>@if (finishing && !form.controls.firstActionAt.value) {<p class="form-hint missing-first"><i class="pi pi-info-circle" aria-hidden="true"></i>Falta marcar la primera atención. Sin ella no se podrá saber cuánto esperó el solicitante.</p>}@if (error()) {<p class="inline-error" role="alert">{{ error() }}</p>}<button class="button primary" type="submit" [disabled]="busy()"><i class="pi pi-check" aria-hidden="true"></i>Guardar seguimiento</button></form>} @else {<p class="info-box">Tu rol permite consultar el seguimiento.</p>}
        </div>
      } @else {
        <div class="detail-history" role="tabpanel" id="history-panel" aria-labelledby="history-tab"><div class="section-intro"><h3>Cada paso, en un solo lugar.</h3><p>Historial del servidor ordenado del más reciente al más antiguo.</p></div><ol class="timeline">@for (event of reversedEvents; track event.id) {<li><span class="timeline-dot"><i class="pi pi-history" aria-hidden="true"></i></span><div><div class="timeline-heading"><strong>{{ event.action }}</strong><time>{{ event.at | date:'dd MMM, HH:mm':'-0500' }}</time></div><p class="preserve-lines">{{ event.detail }}</p><small>{{ event.actor }}</small></div></li>}</ol></div>
      }
      <div class="detail-footnote"><i class="pi pi-info-circle" aria-hidden="true"></i>El servidor registra el usuario autenticado y la fecha de cada acción. El historial no puede editarse desde la aplicación.</div>
    </app-dialog>`,
})
export class TicketDetailComponent implements OnChanges {
  @Input({ required: true }) ticket!: Ticket;
  @Output() closed = new EventEmitter<void>();
  readonly store = inject(TicketStore);
  private readonly fb = inject(FormBuilder);
  readonly analysts = this.store.analysts;
  readonly busy = signal(false);
  readonly priorities = PRIORITIES;
  readonly tab = signal<'context' | 'history'>('context');
  readonly error = signal('');
  readonly isActive = isActive;
  readonly slaLabel = slaLabel;
  readonly slaState = slaState;
  readonly waitLabel = waitLabel;
  nextStatuses: readonly TicketStatus[] = [];
  readonly form = this.fb.nonNullable.group({ status: this.fb.nonNullable.control<TicketStatus>('Nueva'), priority: this.fb.nonNullable.control<typeof PRIORITIES[number]>('Media'), assigneeId: [''], officialTicket: [''], nextAction: [''], firstActionAt: [''], note: [''] });
  private loadedId = '';
  get unavailableAssignee() {
    const owner = this.store.analyst(this.ticket.assigneeId);
    return owner && !this.analysts().some(a => a.id === owner.id) ? owner : undefined;
  }
  ngOnChanges() {
    const sameTicket = this.loadedId === this.ticket.id;
    const pending = this.form.getRawValue();
    const dirty = (Object.keys(this.form.controls) as (keyof typeof this.form.controls)[]).filter(key => sameTicket && this.form.controls[key].dirty);
    this.loadedId = this.ticket.id;
    this.nextStatuses = allowedStatuses(this.ticket.status);
    this.form.reset({ status: this.ticket.status, priority: this.ticket.priority, assigneeId: this.ticket.assigneeId, officialTicket: this.ticket.officialTicket, nextAction: this.ticket.nextAction, firstActionAt: this.savedFirstAction, note: '' });
    for (const key of dirty) {
      this.form.patchValue({ [key]: pending[key] }); this.form.controls[key].markAsDirty();
    }
    if (!this.nextStatuses.includes(this.form.controls.status.value)) this.nextStatuses = [...this.nextStatuses, this.form.controls.status.value];
    if (dirty.length) {
      this.error.set('Datos actualizados. Se conservaron tus cambios pendientes; revisa los campos antes de guardar.');
    }
  }
  /** Al resolver o cerrar, el servidor retira la siguiente acción: ya no hay nada pendiente. */
  get finishing() { return ['Resuelta', 'Cerrada'].includes(this.form.controls.status.value); }
  private get savedFirstAction() { return this.ticket.firstActionAt ? toLimaInput(Date.parse(this.ticket.firstActionAt)) : ''; }
  get earliest() { return this.ticket.receivedAt ? toLimaInput(Date.parse(this.ticket.receivedAt)) : ''; }
  get latest() { return toLimaInput(this.store.now()); }
  attendNow() { const field = this.form.controls.firstActionAt; field.setValue(toLimaInput(Date.now())); field.markAsDirty(); }
  get reversedEvents() { return [...this.ticket.events].reverse(); }
  switchTab(event: Event, tab: 'context' | 'history') { event.preventDefault(); this.tab.set(tab); const target = (event.target as HTMLElement).parentElement?.querySelector<HTMLElement>(tab === 'context' ? '#context-tab' : '#history-tab'); target?.focus(); }
  async save() {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    try {
      const value = this.form.getRawValue();
      // El campo muestra minutos: si no cambió, se devuelve la hora guardada con sus segundos.
      const firstActionAt = value.firstActionAt === this.savedFirstAction ? this.ticket.firstActionAt ?? '' : value.firstActionAt && fromLimaInput(value.firstActionAt);
      await this.store.update(this.ticket.id, { ...value, firstActionAt, version: this.ticket.version });
      this.form.controls.note.reset(''); this.form.markAsPristine(); this.error.set('');
    }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo guardar el cambio.'); }
    finally { this.busy.set(false); }
  }
}
