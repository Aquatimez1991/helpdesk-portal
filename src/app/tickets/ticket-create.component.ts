import { Component, EventEmitter, inject, Output, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DialogComponent } from '../shared/dialog.component';
import { CATEGORIES, CHANNELS, Channel, PRIORITIES, PRIORITY_HOURS, fromLimaInput, toLimaInput } from './ticket.model';
import { TicketStore } from './ticket.store';
import { TicketSuggestionComponent } from '../ai/ticket-suggestion.component';

@Component({
  selector: 'app-ticket-create', imports: [ReactiveFormsModule, DialogComponent, TicketSuggestionComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <app-dialog title="Registrar nuevo ticket" (closed)="closed.emit()">
      <div class="dialog-heading"><span class="eyebrow"><i class="pi pi-plus-circle" aria-hidden="true"></i> NUEVO REGISTRO</span><h2>Todo comienza con un ticket.</h2><p>Registra el contexto. El equipo se encarga del siguiente paso.</p></div>
      <form [formGroup]="form" (ngSubmit)="submit()" class="ticket-form">
        <fieldset class="kind-options"><legend>Tipo de ticket</legend>
          <label [class.selected]="form.controls.kind.value === 'Incidente'"><input type="radio" formControlName="kind" value="Incidente"><i class="pi pi-shield" aria-hidden="true"></i><span><strong>Incidente</strong><small>Investigar una posible amenaza</small></span></label>
          <label [class.selected]="form.controls.kind.value === 'Solicitud'"><input type="radio" formControlName="kind" value="Solicitud"><i class="pi pi-file-edit" aria-hidden="true"></i><span><strong>Solicitud</strong><small>Gestionar un requerimiento</small></span></label>
        </fieldset>
        <div class="form-grid"><label>Canal de ingreso <span class="required">*</span><select formControlName="channel" [attr.aria-invalid]="invalid('channel')"><option value="">Selecciona</option>@for (c of channels; track c) {<option [value]="c">{{ c }}</option>}</select></label><label>Recibido (hora de Lima) <span class="required">*</span><input type="datetime-local" formControlName="receivedAt" [max]="now" [attr.aria-invalid]="invalid('receivedAt')"></label></div>
        @if (invalid('channel') || invalid('receivedAt')) {<small class="field-error">Indica por dónde llegó y cuándo se recibió, aunque lo registres después.</small>}
        <label>Asunto <span class="required">*</span><input formControlName="title" maxlength="140" placeholder="Describe brevemente qué necesitas atender" [attr.aria-invalid]="invalid('title')" aria-describedby="title-error"></label>
        @if (invalid('title')) {<small id="title-error" class="field-error">Escribe un asunto de 6 a 140 caracteres.</small>}
        <label>Descripción <span class="required">*</span><textarea formControlName="description" rows="3" maxlength="5000" placeholder="¿Qué ocurrió? ¿Qué impacto tiene? ¿Qué acciones se han realizado?" [attr.aria-invalid]="invalid('description')" aria-describedby="description-error"></textarea></label>
        @if (invalid('description')) {<small id="description-error" class="field-error">Describe el contexto con al menos 12 caracteres.</small>}
        <div class="form-grid"><label>Categoría <span class="required">*</span><select formControlName="category">@for (c of categories; track c) {<option [value]="c">{{ c }}</option>}</select></label><label>Prioridad <span class="required">*</span><select formControlName="priority">@for (p of priorities; track p) {<option [value]="p">{{ p }}</option>}</select></label></div>
        <app-ticket-suggestion [controls]="form.controls" />
        <p class="form-hint"><i class="pi pi-clock" aria-hidden="true"></i>Objetivo provisional: {{ hours[form.controls.priority.value] }} horas desde el registro. No representa un SLA institucional.</p>
        <div class="form-grid"><label>Solicitante <span class="required">*</span><input formControlName="requester" maxlength="100" placeholder="Nombre y apellido" [attr.aria-invalid]="invalid('requester')"></label><label>Correo del solicitante @if (form.controls.channel.value === 'Correo') {<span class="required">*</span>} @else {<span class="optional">opcional</span>}<input type="email" formControlName="requesterEmail" maxlength="254" placeholder="nombre@organizacion.example" [attr.aria-invalid]="invalid('requesterEmail')"></label></div>
        @if (invalid('requester') || invalid('requesterEmail')) {<small class="field-error">Indica un nombre de al menos 2 caracteres y un correo válido. El correo es obligatorio si la solicitud llegó por ese medio.</small>}
        <div class="form-grid"><label>Responsable<select formControlName="assigneeId"><option value="">Sin asignar</option>@for (a of analysts(); track a.id) {<option [value]="a.id">{{ a.name }}</option>}</select></label><label>Activo o servicio afectado<input formControlName="asset" maxlength="200" placeholder="Ej. servidor, cuenta, aplicación"></label></div>
        <div class="form-grid"><label>Siguiente acción <span class="optional">opcional</span><input formControlName="nextAction" maxlength="300" placeholder="Qué falta hacer y con quién"></label><label>Ticket oficial <span class="optional">si ya existe</span><input formControlName="officialTicket" maxlength="40" placeholder="Número de Mesa de Ayuda"></label></div>
        <label>Indicadores y referencias <span class="optional">opcional</span><textarea formControlName="evidence" maxlength="2000" rows="2" placeholder="Registra indicadores como texto. No incluyas contraseñas ni secretos."></textarea></label>
        <p class="form-hint">Las referencias se guardan como texto; no se consultan ni se abren automáticamente.</p>
        @if (error()) {<p class="inline-error" role="alert">{{ error() }}</p>}
        <div class="dialog-footer"><span class="muted"><i class="pi pi-info-circle" aria-hidden="true"></i> Registro compartido con el equipo</span><div><button type="button" class="button secondary" (click)="closed.emit()">Cancelar</button><button type="submit" class="button primary" [disabled]="busy()"><i class="pi pi-plus" aria-hidden="true"></i>Crear ticket</button></div></div>
      </form>
    </app-dialog>`,
})
export class TicketCreateComponent {
  readonly store = inject(TicketStore);
  private readonly fb = inject(FormBuilder);
  @Output() closed = new EventEmitter<void>();
  @Output() created = new EventEmitter<string>();
  readonly categories = CATEGORIES;
  readonly priorities = PRIORITIES;
  readonly hours = PRIORITY_HOURS;
  readonly channels = CHANNELS;
  readonly now = toLimaInput(Date.now());
  readonly analysts = this.store.analysts;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly form = this.fb.nonNullable.group({
    kind: this.fb.nonNullable.control<'Incidente' | 'Solicitud'>('Incidente'),
    title: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(140)]],
    description: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(5000)]],
    category: this.fb.nonNullable.control<string>(CATEGORIES[0]),
    priority: this.fb.nonNullable.control<typeof PRIORITIES[number]>('Media'),
    requester: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    requesterEmail: ['', [Validators.email, Validators.maxLength(254)]],
    channel: this.fb.nonNullable.control<Channel | ''>('', Validators.required),
    receivedAt: [this.now, Validators.required],
    officialTicket: ['', Validators.maxLength(40)], nextAction: ['', Validators.maxLength(300)],
    assigneeId: [''], asset: ['', Validators.maxLength(200)], evidence: ['', Validators.maxLength(2000)],
  });
  constructor() {
    this.form.controls.channel.valueChanges.pipe(takeUntilDestroyed()).subscribe(channel => {
      const email = this.form.controls.requesterEmail;
      if (channel === 'Correo') email.addValidators(Validators.required); else email.removeValidators(Validators.required);
      email.updateValueAndValidity();
    });
  }
  invalid(name: keyof typeof this.form.controls): boolean { const c = this.form.controls[name]; return c.invalid && c.touched; }
  async submit() {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) { this.error.set('Revisa los campos obligatorios antes de continuar.'); return; }
    this.busy.set(true); this.error.set('');
    const value = this.form.getRawValue();
    try { const ticket = await this.store.create({ ...value, channel: value.channel as Channel, receivedAt: fromLimaInput(value.receivedAt) }); this.created.emit(ticket.id); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo crear el ticket.'); }
    finally { this.busy.set(false); }
  }
}
