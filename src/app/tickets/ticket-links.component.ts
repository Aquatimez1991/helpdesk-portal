import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiClient } from '../core/api-client';
import { SessionState } from '../core/session-state';
import { Ticket } from './ticket.model';
import { TicketStore } from './ticket.store';
import { Page, RECORD_KINDS, RecordKind, RecordOption, TicketLinksPage, recordKindLabel, recordLocation } from './ticket-links.model';

@Component({ selector: 'app-ticket-links', imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush, templateUrl: './ticket-links.component.html', styleUrl: './ticket-links.component.scss' })
export class TicketLinksComponent {
  readonly ticket = input.required<Ticket>();
  readonly session = inject(SessionState); readonly store = inject(TicketStore); private readonly api = inject(ApiClient);
  readonly links = signal<TicketLinksPage | null>(null); readonly loading = signal(false); readonly loadError = signal('');
  readonly page = signal(1); readonly retired = signal(false); private readonly reload = signal(0);
  readonly pages = computed(() => Math.max(1, Math.ceil((this.links()?.total ?? 0) / 10)));
  readonly adding = signal(false); readonly removing = signal<RecordOption | null>(null); readonly busy = signal(false);
  readonly kind = signal<RecordKind>('access'); readonly query = signal(''); readonly optionPage = signal(1);
  readonly options = signal<Page<RecordOption> | null>(null); readonly searching = signal(false); readonly searchError = signal('');
  readonly optionPages = computed(() => Math.max(1, Math.ceil((this.options()?.total ?? 0) / 12)));
  readonly chosen = signal<RecordOption | null>(null); readonly reason = signal(''); readonly error = signal('');
  private readonly context = computed(() => ({ id: this.ticket().id, user: this.session.user() }), { equal: (a, b) => a.id === b.id && a.user === b.user });
  private editGeneration = 0;
  readonly kinds = RECORD_KINDS; readonly kindLabel = recordKindLabel; readonly location = recordLocation;
  constructor() {
    inject(DestroyRef).onDestroy(() => { this.editGeneration++; });
    effect(() => {
      this.context();
      this.editGeneration++;
      untracked(() => { this.page.set(1); this.adding.set(false); this.removing.set(null); this.chosen.set(null); this.reason.set(''); this.error.set(''); this.busy.set(false); });
    });
    effect(onCleanup => {
      const ticket = this.ticket(); const user = this.session.user(); const page = this.page(); const retired = this.retired(); this.reload();
      let active = true; onCleanup(() => { active = false; });
      this.links.set(null); this.loadError.set(''); this.loading.set(!!user && !user.mustChangePassword);
      if (!user || user.mustChangePassword) return;
      void this.api.request<TicketLinksPage>('GET', `/tickets/${encodeURIComponent(ticket.id)}/links?page=${page}&retired=${retired}`)
        .then(result => { if (active) this.links.set(result); })
        .catch(error => { if (active) this.loadError.set(error instanceof Error ? error.message : 'No se pudieron consultar los vínculos.'); })
        .finally(() => { if (active) this.loading.set(false); });
    });
    effect(onCleanup => {
      const open = this.adding(); const kind = this.kind(); const query = this.query(); const page = this.optionPage(); const canWrite = this.session.canWrite();
      let active = true; let timer: ReturnType<typeof setTimeout> | undefined;
      onCleanup(() => { active = false; clearTimeout(timer); });
      this.options.set(null); this.searchError.set(''); this.searching.set(open && canWrite);
      if (!open || !canWrite) return;
      timer = setTimeout(() => {
        void this.api.request<Page<RecordOption>>('GET', `/operations/link-options?kind=${kind}&q=${encodeURIComponent(query)}&page=${page}`)
          .then(result => { if (active) this.options.set(result); })
          .catch(error => { if (active) this.searchError.set(error instanceof Error ? error.message : 'No se pudo buscar.'); })
          .finally(() => { if (active) this.searching.set(false); });
      }, 250);
    });
  }
  start() { this.adding.set(true); this.removing.set(null); this.chosen.set(null); this.reason.set(''); this.error.set(''); }
  remove(record: RecordOption) { this.adding.set(false); this.removing.set(record); this.reason.set(''); this.error.set(''); }
  cancel() { this.adding.set(false); this.removing.set(null); this.chosen.set(null); this.reason.set(''); this.error.set(''); }
  selectKind(value: string) { this.kind.set(value as RecordKind); this.optionPage.set(1); this.chosen.set(null); }
  search(value: string) { this.query.set(value); this.optionPage.set(1); }
  async refresh() { await this.store.refresh(); this.reload.update(value => value + 1); }
  async save() {
    const record = this.removing() ?? this.chosen();
    if (!record || this.busy() || !this.session.canWrite()) return;
    if (this.reason().trim().length < 8) { this.error.set('Explica el motivo con al menos 8 caracteres.'); return; }
    const ticket = this.ticket(); const actor = this.session.user()!; const generation = this.editGeneration; this.busy.set(true); this.error.set('');
    try {
      const updated = await this.api.request<Ticket>('PATCH', `/tickets/${encodeURIComponent(ticket.id)}/links`, { action: this.removing() ? 'unlink' : 'link', kind: record.kind, recordId: record.id, reason: this.reason().trim(), version: ticket.version });
      if (!this.store.acceptLinkedTicket(updated, actor)) return;
      this.store.now.set(Date.now()); this.store.toast.set(`${ticket.id}: vínculo actualizado con historial.`);
      if (generation === this.editGeneration && this.session.user() === actor) { this.cancel(); this.page.set(1); this.reload.update(value => value + 1); }
    } catch (error) { if (generation === this.editGeneration && this.session.user() === actor) this.error.set(error instanceof Error ? error.message : 'No se pudo actualizar el vínculo.'); }
    finally { if (generation === this.editGeneration && this.session.user() === actor) this.busy.set(false); }
  }
}
