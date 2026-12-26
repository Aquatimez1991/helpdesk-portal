import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TicketStore } from '../tickets/ticket.store';
import { BadgeComponent } from '../shared/badge.component';
import { TicketDetailComponent } from '../tickets/ticket-detail.component';
import { PRIORITY_ORDER, Ticket, slaLabel } from '../tickets/ticket.model';

type View = 'all' | 'missing' | 'ready';
/** Un pendiente está listo cuando alguien disponible lo tiene a cargo y se sabe qué sigue. Es lo que mide el indicador I5. */
@Component({
  selector: 'app-handover', imports: [DatePipe, BadgeComponent, TicketDetailComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-heading"><div><span class="eyebrow">CONTINUIDAD ENTRE TURNOS</span><h1>Relevo de turno<span class="heading-count">{{ store.active().length }}</span></h1><p>Lo que sigue pendiente y lo que falta para que el siguiente turno pueda continuar.</p></div></div>
    <section class="panel tickets-panel" aria-label="Pendientes para el relevo">
      <div class="panel-tabs"><div class="tabs" aria-label="Filtrar pendientes">@for (v of views; track v.key) {<button [class.active]="view() === v.key" [attr.aria-pressed]="view() === v.key" (click)="view.set(v.key)">{{ v.label }}<span>{{ lists()[v.key].length }}</span></button>}</div></div>
      @if (store.active().length) {<p class="handover-summary" role="status">@if (lists().missing.length) {<i class="pi pi-exclamation-circle" aria-hidden="true"></i>{{ lists().ready.length }} de {{ store.active().length }} pendientes tienen responsable y siguiente acción. Completa los demás antes de entregar el turno.} @else {<i class="pi pi-check-circle" aria-hidden="true"></i>Todos los pendientes tienen responsable y siguiente acción.}</p>}
      <ul class="handover-list">
        @for (t of lists()[view()]; track t.id) {
          <li>
            <div class="handover-main">
              <div class="handover-meta"><span class="ticket-id">{{ t.id }}</span><app-badge [value]="t.priority" /><app-badge [value]="t.status" /><span class="sla"><i class="pi pi-clock" aria-hidden="true"></i>{{ slaLabel(t, store.now()) }}</span></div>
              <h2>{{ t.title }}</h2>
              <dl>
                <div><dt>Siguiente acción</dt><dd [class.missing]="!t.nextAction">{{ t.nextAction || 'Falta definirla' }}</dd></div>
                <div><dt>Responsable</dt><dd [class.missing]="!available(t)">{{ owner(t) }}</dd></div>
                @if (t.events.at(-1); as last) {<div><dt>Última novedad</dt><dd>{{ last.action }} · {{ last.at | date:'dd MMM, HH:mm':'-0500' }} · {{ last.actor }}</dd></div>}
              </dl>
              @if (!t.firstActionAt || !t.officialTicket) {<p class="handover-notes">{{ notes(t) }}</p>}
            </div>
            <button class="button secondary" [attr.aria-label]="(canComplete(t) ? 'Completar ' : 'Ver ') + t.id" (click)="selected.set(t.id)">{{ canComplete(t) ? 'Completar' : 'Ver' }}</button>
          </li>
        } @empty {<li class="empty-state"><h3>{{ store.active().length ? 'Nada en esta lista' : 'No hay pendientes para entregar' }}</h3><p>{{ view() === 'missing' ? 'Todos los pendientes tienen responsable y siguiente acción.' : store.active().length ? 'Aún falta completar los pendientes.' : 'Los tickets nuevos aparecerán aquí.' }}</p></li>}
      </ul>
    </section>
    @if (ticket(); as t) {<app-ticket-detail [ticket]="t" (closed)="selected.set('')" />}`,
  styles: `
    .handover-summary { display: flex; gap: 9px; align-items: baseline; padding: 15px 23px; border-bottom: 1px solid var(--line); font-size: 12px; line-height: 1.7; color: var(--text-strong); }
    .handover-summary .pi { font-size: 12px; color: var(--primary); }
    .handover-list { list-style: none; margin: 0; padding: 0; }
    .handover-list > li:not(.empty-state) { display: flex; align-items: flex-start; gap: 18px; padding: 20px 23px; }
    .handover-list > li + li { border-top: 1px solid var(--line); }
    .handover-main { flex: 1; min-width: 0; }
    .handover-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; }
    h2 { margin: 11px 0 12px; font-size: 14px; line-height: 1.5; letter-spacing: 0; overflow-wrap: anywhere; }
    dl { margin: 0; display: grid; grid-template-columns: 1.4fr 1fr 1.2fr; gap: 12px 24px; }
    dt { font-size: 11px; color: var(--muted); }
    dd { margin: 5px 0 0; font-size: 12px; line-height: 1.6; color: var(--text-strong); overflow-wrap: anywhere; }
    dd.missing { color: var(--tone-red-ink); font-weight: 550; }
    .handover-notes { margin-top: 12px; font-size: 12px; color: var(--muted); }
    @media (max-width: 800px) { dl { grid-template-columns: 1fr; } .handover-list > li:not(.empty-state) { flex-direction: column; padding: 18px; } .handover-list .button { width: 100%; } .handover-summary { padding: 14px 18px; } }`,
})
export class HandoverComponent implements OnInit {
  readonly store = inject(TicketStore);
  readonly slaLabel = slaLabel;
  readonly views: { key: View; label: string }[] = [{ key: 'all', label: 'Pendientes' }, { key: 'missing', label: 'Por completar' }, { key: 'ready', label: 'Listos' }];
  readonly view = signal<View>('all');
  readonly selected = signal('');
  readonly ticket = computed(() => this.store.find(this.selected()));
  readonly lists = computed<Record<View, Ticket[]>>(() => {
    const order = (a: Ticket, b: Ticket) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || Date.parse(a.dueAt) - Date.parse(b.dueAt);
    const missing = this.store.active().filter(t => !this.ready(t)).sort(order), ready = this.store.active().filter(t => this.ready(t)).sort(order);
    return { all: [...missing, ...ready], missing, ready };
  });
  /** Entregar un turno con datos viejos sería engañoso: se piden al abrir la vista. */
  ngOnInit() { if (!this.store.loading()) void this.store.refresh(); }
  available(t: Ticket) { return this.store.analysts().some(a => a.id === t.assigneeId); }
  ready(t: Ticket) { return !!t.nextAction && this.available(t); }
  canComplete(t: Ticket) { return this.store.canWrite() && !this.ready(t); }
  owner(t: Ticket) { const name = this.store.analyst(t.assigneeId)?.name; return !t.assigneeId ? 'Falta asignarlo' : this.available(t) ? name : (name ?? 'Usuario') + ' ya no está disponible'; }
  notes(t: Ticket) { return [!t.firstActionAt && 'Sin primera atención marcada', !t.officialTicket && 'Sin ticket oficial'].filter(Boolean).join(' · '); }
}
