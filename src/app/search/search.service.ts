import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { ApiClient } from '../core/api-client';
import { SessionState } from '../core/session-state';
import { AiService } from '../ai/ai.service';
import { Priority, TicketKind, TicketStatus } from '../tickets/ticket.model';

export interface SearchFilter { key: string; label: string; }
/** matches son las palabras de la pregunta que contiene el ticket. En excerpt, U+E000 y U+E001 encierran cada coincidencia. */
export interface FoundTicket {
  id: string; title: string; kind: TicketKind; category: string; priority: Priority; status: TicketStatus; assigneeId: string;
  officialTicket: string; receivedAt: string | null; createdAt: string; matches: string[]; excerpt: string;
}
/** missing son los datos exactos que no contiene ningún ticket; ignored, la condición que se retiró para encontrar algo. */
export interface SearchResult {
  filters: SearchFilter[]; words: string[]; exact: string[]; missing: string[]; ignored: ('filters' | 'words')[]; total: number; results: FoundTicket[];
}
/** none: la IA no reconoce el caso entre los resultados. */
export type Pick = { state: 'idle' | 'working' | 'none' } | { state: 'found'; id: string } | { state: 'error'; message: string };
const IDLE: Pick = { state: 'idle' };
const message = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la búsqueda.';

/** Conserva la última búsqueda al salir de la página, pero solo en memoria y mientras dure la sesión. */
@Injectable({ providedIn: 'root' })
export class SearchService {
  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionState);
  private readonly ai = inject(AiService);
  readonly question = signal('');
  readonly skipped = signal<string[]>([]);
  readonly result = signal<SearchResult | null>(null);
  readonly pick = signal<Pick>(IDLE);
  readonly loading = signal(false);
  readonly error = signal('');
  private request = 0;
  constructor() { effect(() => { this.session.user(); untracked(() => this.clear()); }); }
  clear() { this.request++; this.question.set(''); this.skipped.set([]); this.result.set(null); this.pick.set(IDLE); this.loading.set(false); this.error.set(''); }
  /** Los resultados salen de la base y se muestran enseguida; después la IA señala uno, si puede. */
  async ask(question: string, skip: string[] = []) {
    const request = ++this.request, body = { question: question.trim(), skip };
    if (body.question.length < 2) return;
    this.question.set(body.question); this.skipped.set(skip); this.pick.set(IDLE); this.error.set(''); this.loading.set(true);
    try { const result = await this.api.request<SearchResult>('POST', '/search', body); if (request !== this.request) return; this.result.set(result); }
    catch (error) { if (request === this.request) { this.result.set(null); this.error.set(message(error)); } return; }
    finally { if (request === this.request) this.loading.set(false); }
    const { results, words, ignored } = this.result()!;
    if (!this.ai.status().enabled || !this.session.canWrite() || results.length < 2 || !words.length || ignored.includes('words')) return;
    this.pick.set({ state: 'working' });
    try { const { id } = await this.ai.match(body); if (request === this.request) this.pick.set(id && results.some(r => r.id === id) ? { state: 'found', id } : { state: 'none' }); }
    catch (error) { if (request === this.request) this.pick.set({ state: 'error', message: message(error) }); }
  }
  without(filter: string) { return this.ask(this.question(), [...this.skipped(), filter]); }
}
