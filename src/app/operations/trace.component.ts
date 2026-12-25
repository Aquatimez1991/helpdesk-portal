import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { displayDate, TraceEvent } from './operation.model';
@Component({ selector: 'app-operation-trace', changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl:'./trace.component.scss',encapsulation:ViewEncapsulation.None,
  template: `<h3>Historial de cambios</h3><ol class="operation-timeline">@for (event of events().slice().reverse(); track event.id) {<li><strong>{{ event.action }}</strong><time>{{ date(event.at) }} · Lima</time><p>{{ event.reason }}</p><small>{{ event.actor }} · {{ event.source }}</small>@if (event.before || event.after) {<details><summary>Valores anteriores y registrados</summary><pre class="preserve-lines">Anterior: {{ json(event.before) }}\nRegistrado: {{ json(event.after) }}</pre></details>}</li>} @empty {<li>Sin movimientos registrados.</li>}</ol>` })
export class TraceComponent { readonly events = input.required<TraceEvent[]>(); readonly date = displayDate; json(value: unknown) { return value === undefined ? 'No había registro' : JSON.stringify(value, null, 2); } }
