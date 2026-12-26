import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { ApiClient } from '../core/api-client';
import { SessionState } from '../core/session-state';
import { Priority, TicketStatus } from '../tickets/ticket.model';

export interface AiStatus { enabled: boolean; automatic: boolean; model: string; }
/** Si inScope es falso, el texto parece ajeno a la ciberseguridad. order es una frase del ticket dirigida a la IA, o vacío. */
export interface AiSuggestion { inScope: boolean; category: string; priority: Priority; reason: string; order: string; }
export interface AiCriticalCheck { possible: boolean; fact: string; }
export interface AiSuggestionInput { title: string; description: string; asset: string; evidence: string; }
export interface AiSummary { summary: string | null; stale: boolean; pending: boolean; automatic: boolean; model: string; generatedAt: string | null; order: string; }
const OFF: AiStatus = { enabled: false, automatic: false, model: '' };

@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly api = inject(ApiClient);
  private readonly session = inject(SessionState);
  readonly status = signal<AiStatus>(OFF);
  constructor() {
    effect(() => {
      const user = this.session.user();
      untracked(() => {
        this.status.set(OFF);
        // Sin estado disponible la aplicación funciona igual, solo que sin IA.
        if (user && !user.mustChangePassword) void this.api.request<AiStatus>('GET', '/ai/status')
          .then(status => { if (this.session.user() === user) this.status.set(status); }).catch(() => undefined);
      });
    });
  }
  suggest(input: AiSuggestionInput) { return this.api.request<AiSuggestion>('POST', '/ai/suggestion', input); }
  criticalCheck(input: AiSuggestionInput) { return this.api.request<AiCriticalCheck>('POST', '/ai/critical-check', input); }
  match(input: { question: string; skip: string[] }) { return this.api.request<{ id: string | null }>('POST', '/ai/match', input); }
  summary(id: string) { return this.api.request<AiSummary>('GET', `/tickets/${encodeURIComponent(id)}/summary`); }
  summarize(id: string) { return this.api.request<AiSummary>('POST', `/tickets/${encodeURIComponent(id)}/summary`); }
  draft(id: string, status: TicketStatus, points: string) { return this.api.request<{ note: string }>('POST', `/tickets/${encodeURIComponent(id)}/note-draft`, { status, points }); }
}
