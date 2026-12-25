import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { SessionState } from '../core/session-state';
import { AiService, AiSummary } from './ai.service';

const POLL_MS = 3000; const MAX_POLLS = 60;
const message = (error: unknown) => error instanceof Error ? error.message : 'No se pudo usar la IA.';

@Component({ selector: 'app-ticket-summary', imports: [DatePipe], changeDetection: ChangeDetectionStrategy.OnPush, styleUrl: './ai.scss',
  template: `
    @if (ai.status().enabled) {<section class="ai-card" aria-label="Resumen de IA">
      <div class="ai-heading"><h3><i class="pi pi-sparkles" aria-hidden="true"></i>Resumen de IA</h3>
        @if (session.canWrite()) {<button type="button" class="text-button" [disabled]="working()" (click)="generate()">{{ data()?.summary ? 'Actualizar resumen' : 'Resumir ticket' }}</button>}</div>
      @if (data()?.summary; as summary) {@if (data()!.order; as order) {<div class="ai-warning"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i><div><strong>El ticket contiene una orden dirigida a la IA.</strong><p>«{{ order }}»</p><p>No se tuvo en cuenta para el resumen. Aun así, lee el texto original.</p></div></div>}
        <p class="preserve-lines">{{ summary }}</p>
        <small>{{ data()!.generatedAt | date:'dd MMM, HH:mm':'-0500' }} · {{ data()!.model }}@if (data()!.stale && !working()) { · El ticket cambió después de este resumen}</small>}
      @if (working()) {<p class="ai-working" role="status">Resumiendo el ticket…</p>} @else if (data() && !data()!.summary) {<p class="muted">Todavía no hay un resumen.</p>}
      @if (error()) {<p class="inline-error" role="alert">{{ error() }}</p>}
      <small>Texto generado en tu servidor. Puede contener errores: comprueba el historial.</small>
    </section>}` })
export class TicketSummaryComponent {
  readonly ticketId = input.required<string>(); readonly version = input.required<number>();
  readonly ai = inject(AiService); readonly session = inject(SessionState);
  readonly data = signal<AiSummary | null>(null); readonly error = signal(''); private readonly busy = signal(false);
  readonly working = computed(() => this.busy() || !!this.data()?.pending);
  private request = 0; private timer: ReturnType<typeof setTimeout> | undefined; private shownId = '';
  constructor() {
    effect(onCleanup => {
      const id = this.ticketId(); this.version(); const enabled = this.ai.status().enabled;
      untracked(() => {
        if (id !== this.shownId) { this.data.set(null); this.error.set(''); this.shownId = id; }
        if (enabled) void this.load(id, ++this.request, 0);
      });
      onCleanup(() => { this.request++; clearTimeout(this.timer); this.busy.set(false); });
    });
  }
  private async load(id: string, request: number, polls: number) {
    try {
      const result = await this.ai.summary(id); if (request !== this.request) return;
      const waiting = result.pending && polls < MAX_POLLS; this.data.set({ ...result, pending: waiting });
      if (waiting) this.timer = setTimeout(() => void this.load(id, request, polls + 1), POLL_MS);
    } catch (error) { if (request === this.request) { this.data.update(value => value && { ...value, pending: false }); this.error.set(message(error)); } }
  }
  async generate() {
    if (this.working()) return;
    const request = ++this.request; clearTimeout(this.timer); this.busy.set(true); this.error.set('');
    try { const result = await this.ai.summarize(this.ticketId()); if (request === this.request) this.data.set({ ...result, pending: false }); }
    catch (error) { if (request === this.request) this.error.set(message(error)); }
    finally { if (request === this.request) this.busy.set(false); }
  }
}
