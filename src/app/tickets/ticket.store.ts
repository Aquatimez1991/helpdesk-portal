import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { ApiClient } from '../core/api-client';
import { SessionState, WorkspaceUser } from '../core/session-state';
import { Ticket, TicketDraft, TicketUpdate, isActive } from './ticket.model';

@Injectable({ providedIn: 'root' })
export class TicketStore {
  private readonly api = inject(ApiClient);
  readonly session = inject(SessionState);
  private readonly records = signal<Ticket[]>([]);
  readonly tickets = this.records.asReadonly();
  readonly users = signal<WorkspaceUser[]>([]);
  readonly analysts = computed(() => this.users().filter(u => u.active && u.role !== 'VIEWER'));
  readonly current = this.session.user;
  readonly canWrite = this.session.canWrite;
  readonly now = signal(Date.now());
  readonly loading = signal(false);
  readonly storageError = signal('');
  readonly toast = signal('');
  private generation = 0;
  readonly active = computed(() => this.tickets().filter(isActive));
  readonly critical = computed(() => this.active().filter(t => t.priority === 'Crítica'));
  readonly overdue = computed(() => this.active().filter(t => Date.parse(t.dueAt) <= this.now()));
  readonly dueSoon = computed(() => this.active().filter(t => Date.parse(t.dueAt) > this.now() && Date.parse(t.dueAt) <= this.now() + 4 * 3600000));
  readonly resolved = computed(() => this.tickets().filter(t => !isActive(t)));
  readonly events = computed(() => this.tickets().flatMap(t => t.events.map(e => ({ ...e, ticketId: t.id, title: t.title }))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)));
  readonly mine = computed(() => this.active().filter(t => t.assigneeId === this.current()?.id));
  constructor() {
    effect(() => {
      const user = this.current(); this.generation++;
      this.records.set([]); this.users.set([]); this.storageError.set(''); this.toast.set(''); this.loading.set(false);
      if (user && !user.mustChangePassword) void this.refresh();
    });
  }
  analyst(id: string) { return this.users().find(a => a.id === id); }
  find(id: string) { return this.tickets().find(t => t.id === id); }
  async refresh(): Promise<void> {
    if (!this.current() || this.current()!.mustChangePassword) return;
    const generation = ++this.generation; this.loading.set(true); this.storageError.set('');
    try {
      const result = await this.api.request<{ tickets: Ticket[]; users: WorkspaceUser[] }>('GET', '/workspace');
      if (generation !== this.generation || !this.current()) return;
      this.records.set(result.tickets); this.users.set(result.users); this.now.set(Date.now());
    } catch (e) {
      if (generation === this.generation) this.storageError.set(e instanceof Error ? e.message : 'No se pudieron cargar los datos del servidor.');
    } finally { if (generation === this.generation) this.loading.set(false); }
  }
  async create(draft: TicketDraft): Promise<Ticket> {
    const ticket = await this.api.request<Ticket>('POST', '/tickets', draft);
    this.records.update(tickets => [ticket, ...tickets]); this.now.set(Date.now()); this.toast.set(`${ticket.id} registrado correctamente.`); return ticket;
  }
  async update(id: string, change: TicketUpdate): Promise<void> {
    const ticket = this.find(id);
    if (!ticket) throw new Error('El ticket ya no está disponible. Actualiza la bandeja.');
    const updated = await this.api.request<Ticket>('PATCH', '/tickets/' + encodeURIComponent(id), { ...change, version: change.version ?? ticket.version });
    this.records.update(tickets => tickets.map(t => t.id === id ? updated : t));
    this.now.set(Date.now());
    this.toast.set(`${id} actualizado. Cambio registrado en la trazabilidad.`);
  }
  acceptLinkedTicket(updated: Ticket, actor: WorkspaceUser): boolean {
    if (this.current() !== actor) return false;
    // Invalida snapshots anteriores a la escritura confirmada.
    this.generation++; this.loading.set(false);
    this.records.update(tickets => tickets.map(ticket => ticket.id === updated.id && ticket.version <= updated.version ? updated : ticket));
    return true;
  }
}
