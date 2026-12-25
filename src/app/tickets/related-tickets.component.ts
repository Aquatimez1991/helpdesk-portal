import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiClient } from '../core/api-client';
import { SessionState } from '../core/session-state';
import type { Page, RecordKind, RelatedTicket } from './ticket-links.model';

@Component({ selector: 'app-related-tickets', imports: [RouterLink, DatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-label="Tickets relacionados" class="related-tickets">
      <div class="related-heading"><h3>Tickets relacionados</h3><button type="button" class="text-button" (click)="reload.update(increment)">Actualizar relaciones</button></div>
      <p class="muted">Consulta el caso y gestiona sus vínculos desde el detalle del ticket.</p>
      <label class="related-check"><input type="checkbox" [checked]="retired()" (change)="retired.set($any($event.target).checked);page.set(1)">Incluir vínculos retirados</label>
      @if (loading()) {<p role="status">Cargando tickets relacionados…</p>}
      @if (error()) {<p class="inline-error" role="alert">{{ error() }}</p>}
      <ul>@for (ticket of data()?.items ?? []; track ticket.id) {<li><a class="text-link" [routerLink]="['/tickets',ticket.id]">{{ ticket.id }} · {{ ticket.title }}</a><small>{{ ticket.kind }} · {{ ticket.status }} · {{ ticket.priority }} · {{ ticket.active ? 'Vínculo vigente' : 'Vínculo retirado' }}</small><p class="preserve-lines">{{ ticket.reason }}</p><small>{{ ticket.actor }} · {{ ticket.at | date:'dd/MM/yyyy HH:mm':'-0500' }} · Lima</small></li>} @empty { @if (!loading() && !error()) {<li>Sin tickets relacionados para esta vista.</li>} }</ul>
      @if (pages()>1 || page()>1) {<div class="related-heading"><button type="button" class="button secondary" [disabled]="page() <= 1" (click)="page.set(page()-1)">Tickets anteriores</button><span>{{ page() }} / {{ pages() }}</span><button type="button" class="button secondary" [disabled]="page() >= pages()" (click)="page.set(page()+1)">Más tickets</button></div>}
    </section>`,
  styles: `:host{display:block;min-width:0}.related-tickets{border-top:1px solid var(--line);padding-top:16px;margin-top:16px}.related-heading{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}h3{margin:0}ul{padding:0;list-style:none;display:grid;gap:10px}li{padding:12px;border:1px solid var(--line);border-radius:9px;overflow-wrap:anywhere}small{display:block;color:var(--muted);margin-top:6px}p{margin-block:8px}.related-check{display:flex;align-items:center;gap:8px}.related-check input{width:auto}` })
export class RelatedTicketsComponent {
  readonly kind = input.required<RecordKind>(); readonly recordId = input.required<string>();
  private readonly api = inject(ApiClient); private readonly session = inject(SessionState);
  readonly data = signal<Page<RelatedTicket> | null>(null); readonly error = signal(''); readonly loading = signal(false);
  readonly page = signal(1); readonly retired = signal(false); readonly reload = signal(0); readonly increment = (value: number) => value + 1;
  readonly pages = computed(() => Math.max(1, Math.ceil((this.data()?.total ?? 0) / 10)));
  private readonly context = computed(() => `${this.kind()}:${this.recordId()}:${this.session.user()?.id}`);
  constructor() {
    effect(() => { this.context(); untracked(() => this.page.set(1)); });
    effect(onCleanup => {
      const kind = this.kind(); const id = this.recordId(); const page = this.page(); const retired = this.retired(); const user = this.session.user(); this.reload();
      let active = true; onCleanup(() => { active = false; });
      this.data.set(null); this.error.set(''); this.loading.set(!!user && !user.mustChangePassword);
      if (!user || user.mustChangePassword) return;
      void this.api.request<Page<RelatedTicket>>('GET', `/operations/records/${kind}/${encodeURIComponent(id)}/tickets?page=${page}&retired=${retired}`)
        .then(result => { if (active) this.data.set(result); }).catch(error => { if (active) this.error.set(error instanceof Error ? error.message : 'No se pudieron consultar los tickets.'); })
        .finally(() => { if (active) this.loading.set(false); });
    });
  }
}
