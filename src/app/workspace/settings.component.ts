import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TicketStore } from '../tickets/ticket.store';
import { PRIORITIES, PRIORITY_HOURS } from '../tickets/ticket.model';
import { downloadTickets } from '../tickets/ticket-export';
import { AuthService } from '../core/auth.service';
import { roleLabel } from '../core/session-state';
import { StudyExportComponent } from '../study/study-export.component';
@Component({
  selector: 'app-settings', imports: [ReactiveFormsModule, StudyExportComponent], changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-heading"><div><span class="eyebrow">ESPACIO DE TRABAJO</span><h1>Configuración</h1><p>Tu cuenta, los objetivos de atención y los datos del equipo.</p></div><span class="neutral-chip"><i class="pi pi-database" aria-hidden="true"></i>PostgreSQL</span></div>
    <div class="settings-grid"><section class="panel settings-card"><span class="settings-icon"><i class="pi pi-user" aria-hidden="true"></i></span><h2>Tu cuenta</h2><dl class="settings-list"><div><dt>Nombre</dt><dd>{{ store.current()?.name }}</dd></div><div><dt>Correo</dt><dd>{{ store.current()?.email }}</dd></div><div><dt>Rol</dt><dd>{{ roleLabel(store.current()?.role || '') }}</dd></div><div><dt>Zona horaria</dt><dd>America/Lima (UTC−5)</dd></div></dl><p>Las sesiones se guardan en el servidor y vencen como máximo a las 8 horas. Cambiar la contraseña invalida las sesiones anteriores.</p>
    <form [formGroup]="form" (ngSubmit)="password()" class="ticket-form"><h3>Cambiar contraseña</h3><label>Contraseña actual<input type="password" autocomplete="current-password" formControlName="current" required></label><label>Nueva contraseña<input type="password" autocomplete="new-password" formControlName="next" minlength="12" required></label><label>Confirmar nueva contraseña<input type="password" autocomplete="new-password" formControlName="confirmation" required></label><p class="form-hint">Al menos 12 caracteres y máximo 72 bytes UTF-8.</p>@if (error()) {<p class="inline-error" role="alert">{{ error() }}</p>}<button class="button primary" type="submit" [disabled]="busy()">Guardar y cerrar sesión</button></form></section>
    <section class="panel settings-card"><span class="settings-icon"><i class="pi pi-clock" aria-hidden="true"></i></span><h2>Objetivos de atención</h2><p>Valores provisionales. El servidor calcula el objetivo desde el registro según la prioridad. Resolver detiene el cómputo; reabrir conserva el historial.</p><div class="objective-list">@for (p of priorities; track p) {<div><span>{{ p }}</span><strong>{{ hours[p] }} horas</strong></div>}</div><p class="form-hint">Estos valores necesitan aprobación del equipo antes de considerarse un SLA institucional.</p></section>
    <section class="panel settings-card"><span class="settings-icon"><i class="pi pi-database" aria-hidden="true"></i></span><h2>Datos compartidos</h2><p>Los tickets, responsables e historial se guardan en PostgreSQL. El navegador consulta la API con tu sesión autenticada.</p><p>La aplicación no permite borrar tickets ni editar eventos del historial. La cuenta de base de datos usada por la API tiene permisos limitados.</p><button class="button secondary" (click)="export()" [disabled]="store.loading() || !store.tickets().length"><i class="pi pi-download" aria-hidden="true"></i>Exportar todos los tickets</button><p class="form-hint">Se exportan los {{ store.tickets().length }} tickets cargados y su historial. Usa Actualizar para consultar cambios recientes.</p><div class="info-box"><i class="pi pi-info-circle" aria-hidden="true"></i><p>Las evidencias se registran como texto. Los archivos adjuntos, correo y la integración con identidad corporativa requieren configuración adicional.</p></div></section>@if (store.session.isAdmin()) {<app-study-export class="panel settings-card" />}</div>`,
})
export class SettingsComponent {
  readonly store = inject(TicketStore); readonly auth = inject(AuthService); private readonly fb = inject(FormBuilder);
  readonly priorities = PRIORITIES; readonly hours = PRIORITY_HOURS; readonly roleLabel = roleLabel;
  readonly busy = signal(false); readonly error = signal('');
  readonly form = this.fb.nonNullable.group({ current: ['', Validators.required], next: ['', [Validators.required, Validators.minLength(12)]], confirmation: ['', Validators.required] });
  export() { downloadTickets(this.store.tickets(), this.store.users()); this.store.toast.set('Exportación completa: tickets e historial.'); }
  async password() {
    if (this.busy()) return;
    const value = this.form.getRawValue();
    if (this.form.invalid || value.next !== value.confirmation) { this.error.set('Revisa la longitud y confirma la nueva contraseña.'); return; }
    this.busy.set(true); this.error.set('');
    try { await this.auth.password(value.current, value.next); this.form.reset(); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña.'); }
    finally { this.busy.set(false); }
  }
}
