import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { BadgeComponent } from '../shared/badge.component';
import { TicketDetailComponent } from '../tickets/ticket-detail.component';
import { TicketStore } from '../tickets/ticket.store';
import { FoundTicket, SearchService } from './search.service';

/** Separa el extracto en trozos normales y coincidencias, sin interpretar nada como HTML. */
export function pieces(excerpt: string): { text: string; match: boolean }[] {
  return excerpt.split(/(\uE000[^\uE001]*\uE001)/).filter(Boolean).map(part => part.startsWith('\uE000') ? { text: part.slice(1, -1), match: true } : { text: part, match: false });
}
@Component({
  selector: 'app-search', imports: [DatePipe, BadgeComponent, TicketDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-heading"><div><span class="eyebrow">ENCUENTRA UN CASO</span><h1>Buscar con tus palabras</h1><p>Cuenta qué pasó, cuándo llegó o quién lo atiende. No hace falta recordar el asunto exacto.</p></div></div>
    <section class="panel ask" aria-label="Buscar un caso">
      <form (submit)="$event.preventDefault(); search.ask(query.value)">
        <label class="search-input"><i class="pi pi-search" aria-hidden="true"></i><input #query type="search" maxlength="300" aria-label="Qué caso buscas" placeholder="Por ejemplo: la persona que abrió un adjunto y se reinició su equipo" [value]="search.question()"></label>
        <button class="button primary" type="submit" [disabled]="search.loading()">Buscar</button>
      </form>
      @if (!search.result() && !search.error()) {<div class="examples"><span>Prueba con:</span>@for (example of examples; track example) {<button type="button" class="text-button" (click)="search.ask(example)">{{ example }}</button>}</div>}
      @if (search.error()) {<p class="inline-error" role="alert">{{ search.error() }}</p>}
      @if (search.result(); as r) {
        @if (r.filters.length || r.words.length || r.exact.length) {<div class="reading"><span>Entendí:</span>
          @for (filter of r.filters; track filter.key) {<button type="button" class="chip" [class.off]="r.ignored.includes('filters')" [attr.aria-label]="'Quitar el filtro ' + filter.label" (click)="search.without(filter.key)">{{ filter.label }}<i class="pi pi-times" aria-hidden="true"></i></button>}
          @for (value of r.exact; track value) {<span class="chip fixed">{{ value }}</span>}
          @if (r.words.length) {<span>{{ r.filters.length || r.exact.length ? 'y las palabras' : 'estas palabras:' }} {{ r.words.join(', ') }}</span>}
        </div>}
        <p class="outcome" role="status">{{ outcome() }}</p>
        @switch (search.pick().state) {
          @case ('working') {<p class="ai-line" role="status"><i class="pi pi-sparkles" aria-hidden="true"></i>La IA local está comparando tu pregunta con estos resultados…</p>}
          @case ('found') {@if (picked(); as t) {<p class="ai-line" role="status"><i class="pi pi-sparkles" aria-hidden="true"></i><span>La IA cree que buscas <button type="button" class="text-button" (click)="open(t.id)">{{ t.id }}: {{ t.title }}</button>. Compruébalo antes de usarlo.</span></p>}}
          @case ('none') {<p class="ai-line" role="status"><i class="pi pi-sparkles" aria-hidden="true"></i>La IA no reconoce el caso con seguridad. Revisa la lista o prueba con otras palabras.</p>}
          @case ('error') {<p class="ai-line" role="status"><i class="pi pi-sparkles" aria-hidden="true"></i>La IA no pudo ayudar esta vez. Los resultados no dependen de ella.</p>}
        }
      }
    </section>
    @if (search.result()?.results?.length) {<section class="panel" aria-label="Resultados"><ol class="found">
      @for (t of search.result()!.results; track t.id) {<li [class.picked]="t.id === picked()?.id">
        <div class="found-main">
          <div class="found-meta"><span class="ticket-id">{{ t.id }}</span><app-badge [value]="t.priority" /><app-badge [value]="t.status" />@if (t.id === picked()?.id) {<span class="picked-label"><i class="pi pi-sparkles" aria-hidden="true"></i>Señalado por la IA</span>}</div>
          <h2>{{ t.title }}</h2>
          <p class="excerpt">@for (part of pieces(t.excerpt); track $index) {@if (part.match) {<mark>{{ part.text }}</mark>} @else {{{ part.text }}}}</p>
          <p class="facts">{{ t.category }} · {{ t.receivedAt ? 'Recibido' : 'Registrado' }} el {{ t.receivedAt || t.createdAt | date:'dd/MM/yyyy, HH:mm':'-0500' }} · {{ store.analyst(t.assigneeId)?.name || 'Sin responsable' }}@if (t.officialTicket) { · Ticket oficial {{ t.officialTicket }}}@if (t.matches.length) { · Coincide en: {{ t.matches.join(', ') }}}</p>
        </div>
        <button type="button" class="button secondary" [attr.aria-label]="'Ver ' + t.id" (click)="open(t.id)">Ver</button>
      </li>}
    </ol></section>}
    @if (ticket(); as t) {<app-ticket-detail [ticket]="t" (closed)="selected.set('')" />}`,
  styles: `
    .ask { padding: 20px 23px; margin-bottom: 18px; }
    form { display: flex; gap: 10px; }
    form .search-input { flex: 1; }
    .search-input input { font-size: 13px; padding: 12px 0; }
    .examples, .reading { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 15px; font-size: 12px; line-height: 1.6; color: var(--muted); }
    .examples .text-button { text-align: left; }
    .reading { gap: 8px; }
    .reading > span:not(.chip) { overflow-wrap: anywhere; }
    .chip { display: inline-flex; align-items: center; gap: 7px; padding: 5px 10px; border: 1px solid var(--tone-blue-line); border-radius: 20px; background: var(--tone-blue-bg); color: var(--tone-blue-ink); font-size: 12px; overflow-wrap: anywhere; text-align: left; }
    .chip .pi { font-size: 9px; }
    .chip.off { text-decoration: line-through; border-color: var(--tone-gray-line); background: var(--tone-gray-bg); color: var(--muted); }
    .outcome { margin-top: 14px; font-size: 13px; line-height: 1.6; color: var(--text-strong); overflow-wrap: anywhere; }
    .ai-line { display: flex; gap: 9px; align-items: baseline; margin-top: 12px; padding: 11px 13px; border: 1px solid var(--tone-teal-line); border-radius: 8px; background: var(--mint); font-size: 12px; line-height: 1.6; color: var(--ink); overflow-wrap: anywhere; }
    .ai-line .pi { font-size: 12px; color: var(--primary); }
    .ai-line .text-button { display: inline; padding: 0; text-align: left; }
    .inline-error { margin: 15px 0 0; }
    .found { list-style: none; margin: 0; padding: 0; }
    .found > li { display: flex; align-items: flex-start; gap: 18px; padding: 19px 23px; }
    .found > li + li { border-top: 1px solid var(--line); }
    .found > li.picked { box-shadow: inset 3px 0 var(--primary); }
    .found-main { flex: 1; min-width: 0; }
    .found-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; }
    .picked-label { display: inline-flex; gap: 6px; align-items: center; font-size: 11px; font-weight: 550; color: var(--primary); }
    .picked-label .pi { font-size: 11px; }
    h2 { margin: 10px 0 7px; font-size: 14px; line-height: 1.5; letter-spacing: 0; overflow-wrap: anywhere; }
    .excerpt { font-size: 12px; line-height: 1.7; color: var(--text-strong); overflow-wrap: anywhere; }
    mark { background: var(--tone-amber-bg); color: var(--tone-amber-ink); border-radius: 3px; padding: 0 2px; }
    .facts { margin-top: 8px; font-size: 11px; line-height: 1.7; color: var(--muted); overflow-wrap: anywhere; }
    @media (max-width: 800px) { .ask { padding: 18px; } .found > li { flex-direction: column; padding: 18px; } .found .button { width: 100%; } }
    @media (max-width: 480px) { form { flex-direction: column; } form .button { width: 100%; } }`,
})
export class SearchComponent {
  readonly search = inject(SearchService);
  readonly store = inject(TicketStore);
  readonly pieces = pieces;
  readonly examples = ['incidentes críticos sin responsable', 'mis casos que llegaron esta semana', 'el correo falso que pedía cambiar la cuenta de un proveedor'];
  readonly selected = signal('');
  readonly ticket = computed(() => this.store.find(this.selected()));
  readonly picked = computed<FoundTicket | undefined>(() => { const pick = this.search.pick(); return pick.state === 'found' ? this.search.result()?.results.find(t => t.id === pick.id) : undefined; });
  readonly outcome = computed(() => {
    const r = this.search.result(); if (!r) return '';
    const missing = r.missing.length ? `Ningún ticket contiene ${r.missing.join(' ni ')}. ` : '', n = r.total;
    if (!r.filters.length && !r.words.length && !r.exact.length) return missing || 'No reconocí qué buscar. Escribe alguna palabra del caso, una fecha, un estado o un identificador.';
    if (!n) return missing + 'No hay casos que coincidan. Prueba con otras palabras.';
    if (r.ignored.includes('filters')) return missing + 'Ningún caso cumple también los filtros, así que no se aplicaron. ' + this.shown(n, r.results.length, r.words.length > 0 && !r.exact.length);
    if (r.ignored.includes('words')) return missing + `Ningún caso contiene ${r.words.length === 1 ? 'esa palabra' : 'esas palabras'}. Se muestran los que cumplen los filtros: ${n}.`;
    return missing + this.shown(n, r.results.length, r.words.length > 0 && !r.exact.length);
  });
  private shown(total: number, listed: number, closest: boolean) {
    return total > listed ? closest ? `${total} casos comparten alguna palabra. Estos son los ${listed} más parecidos.` : `${total} casos. Se muestran los ${listed} más recientes.` : total === 1 ? '1 caso.' : closest ? `${total} casos, del más al menos parecido.` : `${total} casos.`;
  }
  /** El caso puede ser más nuevo que los datos cargados. */
  async open(id: string) { if (!this.store.find(id)) await this.store.refresh(); this.selected.set(id); }
}
