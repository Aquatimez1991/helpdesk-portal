import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, OnInit, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { debounceTime, merge } from 'rxjs';
import { Priority, PRIORITY_ORDER } from '../tickets/ticket.model';
import { AiService, AiSuggestion } from './ai.service';

export interface SuggestionControls {
  title: FormControl<string>; description: FormControl<string>; asset: FormControl<string>; evidence: FormControl<string>;
  category: FormControl<string>; priority: FormControl<Priority>;
}
export const SUGGESTION_DELAY = 1200;

/**
 * Se activa al dejar de escribir. Solo rellena los campos que la persona no ha tocado y nunca baja
 * la prioridad por sí sola: el texto del caso puede venir de un atacante e intentar restarle importancia.
 */
@Component({ selector: 'app-ticket-suggestion', changeDetection: ChangeDetectionStrategy.OnPush, styleUrl: './ai.scss',
  template: `
    <div class="ai-hint" aria-live="polite">@if (loading()) {<i class="pi pi-sparkles" aria-hidden="true"></i><span>Analizando el caso para sugerir categoría y prioridad…</span>}
      @else if (error()) {<span class="muted">{{ error() }}</span>}
      @else if (suggestion(); as s) {<i class="pi pi-sparkles" aria-hidden="true"></i><span><strong>Sugerencia de IA: {{ s.category }} · prioridad {{ s.priority }}.</strong> {{ s.reason }} @if (applied()) {Revísala antes de crear el ticket.} @else {<button type="button" class="text-button" (click)="apply(true)">Usar sugerencia</button>}</span>}</div>` })
export class TicketSuggestionComponent implements OnInit {
  readonly controls = input.required<SuggestionControls>();
  private readonly ai = inject(AiService); private readonly destroyed = inject(DestroyRef);
  readonly suggestion = signal<AiSuggestion | null>(null); readonly loading = signal(false); readonly error = signal(''); readonly applied = signal(false);
  private request = 0; private last = '';
  constructor() {
    effect(() => { if (this.ai.status().enabled) untracked(() => void this.analyze()); });
    this.destroyed.onDestroy(() => this.request++);
  }
  ngOnInit() {
    const { title, description, asset, evidence, category, priority } = this.controls();
    merge(title.valueChanges, description.valueChanges, asset.valueChanges, evidence.valueChanges).pipe(debounceTime(SUGGESTION_DELAY), takeUntilDestroyed(this.destroyed)).subscribe(() => void this.analyze());
    merge(category.valueChanges, priority.valueChanges).pipe(takeUntilDestroyed(this.destroyed)).subscribe(() => this.check());
  }
  private check() { const s = this.suggestion(); const c = this.controls(); this.applied.set(!!s && c.category.value === s.category && c.priority.value === s.priority); }
  async analyze() {
    const { title, description, asset, evidence } = this.controls();
    if (!this.ai.status().enabled || title.invalid || description.invalid || asset.invalid || evidence.invalid) return;
    const data = { title: title.value.trim(), description: description.value.trim(), asset: asset.value.trim(), evidence: evidence.value.trim() };
    const key = JSON.stringify(data); if (key === this.last || data.title.length < 6 || data.description.length < 12) return;
    this.last = key; const request = ++this.request; this.loading.set(true); this.error.set('');
    try { const result = await this.ai.suggest(data); if (request !== this.request) return; this.suggestion.set(result); this.apply(false); }
    catch (error) { if (request === this.request) { this.last = ''; this.suggestion.set(null); this.error.set(error instanceof Error ? error.message : 'No se pudo usar la IA.'); } }
    finally { if (request === this.request) this.loading.set(false); }
  }
  apply(force: boolean) {
    const s = this.suggestion(); if (!s) return; const { category, priority } = this.controls();
    if (force || category.pristine) category.setValue(s.category);
    if (force || (priority.pristine && PRIORITY_ORDER[s.priority] < PRIORITY_ORDER[priority.value])) priority.setValue(s.priority);
    this.check();
  }
}
