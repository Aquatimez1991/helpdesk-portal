import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TicketStore } from '../tickets/ticket.store';
import { ApiClient } from '../core/api-client';
import { WorkspaceUser, roleLabel } from '../core/session-state';
@Component({
  selector: 'app-team', imports: [RouterLink, ReactiveFormsModule], changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page-heading"><div><span class="eyebrow">PERSONAS Y RESPONSABILIDADES</span><h1>Un equipo. Un mismo objetivo.</h1><p>Asignaciones y acceso al espacio de ciberseguridad.</p></div><span class="neutral-chip"><i class="pi pi-users" aria-hidden="true"></i>{{ store.users().length }} usuarios</span></div>
    @if (error()) {<p class="inline-error" role="alert">{{ error() }}</p>}
    <div class="team-grid">@for (a of store.users(); track a.id) {<article class="panel team-card"><span class="avatar large" [attr.data-color]="a.color">{{ a.initials }}</span><h2>{{ a.name }}</h2><p>{{ roleLabel(a.role) }} · {{ a.active ? 'Activo' : 'Inactivo' }}</p><p>{{ a.email }}</p><div class="team-metrics"><div><strong>{{ active(a.id) }}</strong><span>Activos</span></div><div><strong>{{ critical(a.id) }}</strong><span>Críticos</span></div><div><strong>{{ finished(a.id) }}</strong><span>Finalizados</span></div></div><div class="team-task-title">En seguimiento</div>@for (t of assignments(a.id); track t.id) {<a class="team-ticket" [routerLink]="['/tickets', t.id]"><span class="ticket-id">{{ t.id }}</span><strong>{{ t.title }}</strong><i class="pi pi-angle-right" aria-hidden="true"></i></a>} @empty {<p class="muted">Sin tickets activos asignados.</p>}
    @if (store.session.isAdmin() && a.id !== store.current()?.id) {<div class="user-permissions"><label>Rol de {{ a.name }}<select #role [value]="a.role" [disabled]="busy()" (change)="permissions(a, role.value, a.active)"><option value="ADMIN">Administrador</option><option value="ANALYST">Analista</option><option value="VIEWER">Consulta</option></select></label><label class="active-control"><input #enabled type="checkbox" [checked]="a.active" [disabled]="busy()" (change)="permissions(a, a.role, enabled.checked)">Cuenta activa</label><details><summary>Restablecer contraseña</summary><label>Nueva contraseña temporal de {{ a.name }}<input #temporary type="password" autocomplete="new-password" minlength="12"></label><button class="button secondary" [disabled]="busy()" (click)="resetPassword(a, temporary)">Restablecer contraseña</button></details></div>}
    </article>}</div>
    @if (store.session.isAdmin()) {<section class="panel settings-card user-admin-form"><h2>Agregar una persona al equipo</h2><p>La nueva cuenta deberá cambiar su contraseña temporal al ingresar.</p><form [formGroup]="form" (ngSubmit)="create()" class="ticket-form"><div class="form-grid"><label>Nombre<input formControlName="name" maxlength="100" required></label><label>Correo<input type="email" formControlName="email" maxlength="254" required></label></div><div class="form-grid"><label>Rol<select formControlName="role"><option value="ANALYST">Analista</option><option value="ADMIN">Administrador</option><option value="VIEWER">Consulta</option></select></label><label>Contraseña temporal<input type="password" autocomplete="new-password" formControlName="password" minlength="12" required></label></div><p class="form-hint">Al menos 12 caracteres y máximo 72 bytes UTF-8. Entrega la contraseña a su destinatario por un canal seguro.</p><button class="button primary" type="submit" [disabled]="busy()">Crear usuario</button></form></section>}
    <p class="page-footnote"><i class="pi pi-info-circle" aria-hidden="true"></i>Administrador: usuarios y tickets. Analista: gestión de tickets. Consulta: lectura y exportación. Los cambios de acceso invalidan las sesiones anteriores.</p>`,
})
export class TeamComponent {
  readonly store = inject(TicketStore); private readonly api = inject(ApiClient); private readonly fb = inject(FormBuilder);
  readonly roleLabel = roleLabel; readonly error = signal(''); readonly busy = signal(false);
  readonly form = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.minLength(2)]], email: ['', [Validators.required, Validators.email]], role: ['ANALYST'], password: ['', [Validators.required, Validators.minLength(12)]] });
  active(id: string) { return this.store.active().filter(t => t.assigneeId === id).length; }
  critical(id: string) { return this.store.critical().filter(t => t.assigneeId === id).length; }
  finished(id: string) { return this.store.resolved().filter(t => t.assigneeId === id).length; }
  assignments(id: string) { return this.store.active().filter(t => t.assigneeId === id); }
  private async action(work: () => Promise<unknown>, message: string) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    try { await work(); await this.store.refresh(); this.store.toast.set(message); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo guardar el usuario.'); }
    finally { this.busy.set(false); }
  }
  async create() {
    if (this.form.invalid) { this.error.set('Completa el nombre, correo y contraseña temporal de al menos 12 caracteres.'); return; }
    await this.action(async () => { await this.api.request('POST', '/users', this.form.getRawValue()); this.form.reset({ role: 'ANALYST' }); }, 'Usuario creado.');
  }
  async permissions(user: WorkspaceUser, role: string, active: boolean) { await this.action(() => this.api.request('PATCH', '/users/' + user.id, { role, active }), 'Permisos actualizados.'); }
  async resetPassword(user: WorkspaceUser, field: HTMLInputElement) {
    await this.action(async () => { await this.api.request('POST', '/users/' + user.id + '/password', { password: field.value }); field.value = ''; }, 'Contraseña temporal actualizada.');
  }
}
