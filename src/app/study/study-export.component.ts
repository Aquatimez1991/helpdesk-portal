import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiClient } from '../core/api-client';
import { TicketStore } from '../tickets/ticket.store';
import { saveCsv } from '../tickets/ticket-export';
import { SHEET_LIMIT, StudyResult, studySheet } from './study-export';

const STORAGE = 'cyberdesk.study.v1';
@Component({
  selector: 'app-study-export', imports: [ReactiveFormsModule], changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <span class="settings-icon"><i class="pi pi-lock" aria-hidden="true"></i></span><h2>Exportación con códigos</h2>
    <p>Prepara los datos para la ficha de medición. Cada ticket lleva un código al azar y no se incluyen nombres, correos, textos, activos ni números de ticket.</p>
    <form [formGroup]="form" (ngSubmit)="exportRows()" class="ticket-form study-form">
      <div class="form-grid"><label>Recibidas desde<input type="date" formControlName="from"></label><label>Hasta<input type="date" formControlName="to"></label></div>
      <fieldset><legend>Inicio de cada turno (hora de Lima)</legend><div class="shift-grid"><label>Mañana<input type="time" formControlName="morning"></label><label>Tarde<input type="time" formControlName="afternoon"></label><label>Madrugada<input type="time" formControlName="night"></label></div></fieldset>
      <label>Seguimiento por caso (horas)<input type="number" formControlName="horizonHours" min="72" max="2160"></label>
      <p class="form-hint">Usa los mismos turnos y el mismo seguimiento en los dos periodos, como los fijaste en la guía de la ficha.</p>
      @if (error()) {<p class="inline-error" role="alert">{{ error() }}</p>}
      @if (notice().length) {<div class="info-box" role="status"><i class="pi pi-info-circle" aria-hidden="true"></i><div>@for (n of notice(); track n) {<p>{{ n }}</p>}</div></div>}
      <div class="study-actions"><button class="button primary" type="submit" [disabled]="busy()"><i class="pi pi-download" aria-hidden="true"></i>Descargar datos con códigos</button><button class="button secondary" type="button" [disabled]="busy()" (click)="exportEquivalences()">Descargar equivalencias</button></div>
    </form>
    <p class="form-hint">Las equivalencias dicen qué ticket corresponde a cada código. Guárdalas dentro de la entidad y separadas de los datos. Cada descarga queda en la auditoría.</p>`,
  styles: `
    .study-form { padding: 0; }
    fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
    legend { padding: 0; margin-bottom: 10px; font-size: 12px; font-weight: 500; color: var(--text-strong); }
    .shift-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .shift-grid label { font-weight: 400; min-width: 0; }
    .info-box { margin-bottom: 16px; }
    .info-box p + p { margin-top: 6px; }
    .study-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
    @media (max-width: 480px) { .shift-grid { grid-template-columns: 1fr; gap: 0; } .study-actions .button { width: 100%; } }`,
})
export class StudyExportComponent {
  private readonly api = inject(ApiClient); private readonly store = inject(TicketStore); private readonly fb = inject(FormBuilder);
  readonly busy = signal(false); readonly error = signal(''); readonly notice = signal<string[]>([]);
  readonly form = this.fb.nonNullable.group({
    from: ['', Validators.required], to: ['', Validators.required], morning: ['', Validators.required], afternoon: ['', Validators.required], night: ['', Validators.required],
    horizonHours: [72, [Validators.required, Validators.min(72), Validators.max(2160)]],
  });
  constructor() {
    // Los turnos y el seguimiento deben ser iguales en ambos periodos: se recuerdan en este equipo.
    try { const saved = JSON.parse(localStorage.getItem(STORAGE) ?? 'null'); if (saved) this.form.patchValue(saved); } catch { /* Almacenamiento restringido o dañado. */ }
  }
  async exportRows() {
    const value = this.form.getRawValue();
    if (this.form.invalid) { this.fail('Completa las fechas, el inicio de los tres turnos y un seguimiento de 72 a 2160 horas.'); return; }
    await this.run(async () => {
      const result = await this.api.request<StudyResult>('POST', '/study/export', value);
      const { from, to, ...fixed } = value; try { localStorage.setItem(STORAGE, JSON.stringify(fixed)); } catch { /* Almacenamiento restringido. */ }
      const n = result.rows.length, notes = ['Solo aparecen las solicitudes registradas en el sistema. Revisa los canales y agrega en la ficha las que falten.'];
      if (result.unfinished) notes.push(`${result.unfinished} de ${n} todavía no completan ${value.horizonHours} horas de seguimiento. Vuelve a exportar cuando terminen.`);
      if (result.withoutReception) notes.push(`${result.withoutReception} tickets registrados en esas fechas no tienen hora de recepción y no se incluyen.`);
      if (n > SHEET_LIMIT) notes.push(`La ficha calcula ${SHEET_LIMIT} solicitudes por periodo y hay ${n}. Amplía sus rangos antes de copiar.`);
      if (n) { saveCsv(studySheet(result, value), `datos-con-codigos-${from}-a-${to}.csv`); this.store.toast.set(`${n} solicitudes exportadas con códigos.`); this.notice.set(notes); }
      else this.notice.set(['No hay solicitudes recibidas en esas fechas.', ...notes.slice(1)]);
    });
  }
  async exportEquivalences() {
    const { from, to } = this.form.getRawValue();
    if (!from || !to) { this.fail('Indica las fechas del periodo.'); return; }
    await this.run(async () => {
      const { items } = await this.api.request<{ items: { code: string; id: string; officialTicket: string }[] }>('POST', '/study/equivalences', { from, to });
      if (!items.length) { this.notice.set(['No hay solicitudes recibidas en esas fechas.']); return; }
      saveCsv([['Código de estudio', 'Ticket', 'Ticket oficial'], ...items.map(i => [i.code, i.id, i.officialTicket])], `equivalencias-uso-interno-${from}-a-${to}.csv`);
      this.store.toast.set('Equivalencias descargadas. No las compartas fuera de la entidad.');
    });
  }
  private fail(message: string) { this.notice.set([]); this.error.set(message); }
  private async run(work: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.notice.set([]);
    try { await work(); } catch (e) { this.fail(e instanceof Error ? e.message : 'No se pudo preparar la exportación.'); } finally { this.busy.set(false); }
  }
}
