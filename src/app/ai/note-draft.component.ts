import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { TicketStatus } from '../tickets/ticket.model';
import { AiService } from './ai.service';

/** Escribe en el campo de nota, sin guardar: la persona lo corrige y lo envía. */
@Component({ selector: 'app-note-draft', changeDetection: ChangeDetectionStrategy.OnPush, styleUrl: './ai.scss',
  template: `
    @if (ai.status().enabled) {<div class="ai-hint"><button type="button" class="text-button" [disabled]="busy()" (click)="write()"><i class="pi pi-sparkles" aria-hidden="true"></i>{{ busy() ? 'Redactando…' : 'Redactar borrador con IA' }}</button>
      @if (previous() !== null) {<button type="button" class="text-button" (click)="undo()">Recuperar mi texto</button><span role="status">Revisa el borrador y completa lo marcado antes de guardar.</span>}
      @else {<span class="muted">Usa tus apuntes si ya escribiste algo.</span>}</div>
    @if (error()) {<p class="inline-error" role="alert">{{ error() }}</p>}}` })
export class NoteDraftComponent {
  readonly ticketId = input.required<string>(); readonly status = input.required<TicketStatus>(); readonly note = input.required<FormControl<string>>();
  readonly ai = inject(AiService); readonly busy = signal(false); readonly error = signal(''); readonly previous = signal<string | null>(null);
  constructor() {
    // Al guardar, el formulario vacía la nota: ya no hay borrador que deshacer.
    effect(onCleanup => { const changes = this.note().valueChanges.subscribe(value => { if (!value) this.previous.set(null); }); onCleanup(() => changes.unsubscribe()); });
  }
  async write() {
    if (this.busy()) return;
    const id = this.ticketId(); const note = this.note(); const points = note.value; this.busy.set(true); this.error.set('');
    try {
      const draft = await this.ai.draft(id, this.status(), points);
      if (id !== this.ticketId()) return;
      if (note.value !== points) { this.error.set('Cambiaste la nota mientras se redactaba. Se conservó tu texto; vuelve a pedir el borrador si lo necesitas.'); return; }
      this.previous.set(points); this.set(draft.note);
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'No se pudo usar la IA.'); }
    finally { this.busy.set(false); }
  }
  undo() { const text = this.previous() ?? ''; this.previous.set(null); this.set(text); }
  private set(value: string) { this.note().setValue(value); this.note().markAsDirty(); }
}
