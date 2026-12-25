import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from './auth.service';
import { ThemeToggleComponent } from '../shared/theme-toggle.component';
@Component({
  selector: 'app-auth', imports: [ReactiveFormsModule, ThemeToggleComponent], changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <main class="auth-page"><section class="auth-intro"><span class="brand auth-brand"><span class="brand-mark"><i class="pi pi-shield" aria-hidden="true"></i></span><span>cyberdesk.</span></span><span class="eyebrow">ESPACIO DE CIBERSEGURIDAD</span><h1>Cada caso.<br> Cada paso.<br> Un mismo equipo.</h1><p>Registra solicitudes, investiga incidentes y conserva el contexto de cada decisión.</p><div><i class="pi pi-lock" aria-hidden="true"></i> Acceso del equipo</div></section>
    <section class="auth-card">
    <div class="auth-theme-controls"><app-theme-toggle [label]="true" /></div>
    @if (auth.session.user()?.mustChangePassword) {
      <span class="eyebrow">PROTEGE TU CUENTA</span><h2>Cambia tu contraseña inicial</h2><p>Define una contraseña personal antes de acceder al espacio.</p>
      <form [formGroup]="passwordForm" (ngSubmit)="changePassword()" class="ticket-form">
        <label>Contraseña actual<input type="password" autocomplete="current-password" formControlName="current" required></label>
        <label>Nueva contraseña<input type="password" autocomplete="new-password" formControlName="next" minlength="12" required></label>
        <label>Confirmar nueva contraseña<input type="password" autocomplete="new-password" formControlName="confirmation" minlength="12" required></label>
        <p class="form-hint">Usa una frase de al menos 12 caracteres (máximo 72 bytes UTF-8).</p>
        @if (error()) {<p role="alert" class="inline-error">{{ error() }}</p>}
        <button class="button primary" type="submit" [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Guardar y volver al acceso' }}</button>
        <button class="button secondary" type="button" (click)="logout()" [disabled]="busy()">Cerrar sesión</button>
      </form>
    } @else {
      <span class="eyebrow">BIENVENIDO A CYBERDESK</span><h2>Accede a tu espacio</h2><p>Utiliza la cuenta que te asignó el administrador.</p>
      <form [formGroup]="loginForm" (ngSubmit)="login()" class="ticket-form">
        <label>Correo electrónico<input type="email" autocomplete="username" formControlName="email" maxlength="254" placeholder="nombre@organizacion.example" required></label>
        <label>Contraseña<input type="password" autocomplete="current-password" formControlName="password" required></label>
        @if (message()) {<p role="status" class="info-box">{{ message() }}</p>}
        @if (error() || auth.session.error()) {<p role="alert" class="inline-error">{{ error() || auth.session.error() }}</p>}
        <button class="button primary" type="submit" [disabled]="busy()">{{ busy() ? 'Verificando…' : 'Iniciar sesión' }}<i class="pi pi-arrow-right" aria-hidden="true"></i></button>
      </form><p class="form-hint">Si no tienes cuenta o necesitas restablecer la contraseña, contacta al administrador del equipo.</p>
    }
    </section></main>`,
})
export class AuthComponent {
  readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  readonly busy = signal(false); readonly error = signal(''); readonly message = signal('');
  readonly loginForm = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });
  readonly passwordForm = this.fb.nonNullable.group({ current: ['', Validators.required], next: ['', [Validators.required, Validators.minLength(12)]], confirmation: ['', Validators.required] });
  async login() {
    if (this.busy()) return;
    this.loginForm.markAllAsTouched();
    if (this.loginForm.invalid) { this.error.set('Ingresa un correo y una contraseña válidos.'); return; }
    this.busy.set(true); this.error.set('');
    try { const v = this.loginForm.getRawValue(); await this.auth.login(v.email, v.password); this.loginForm.controls.password.reset(); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo iniciar sesión.'); }
    finally { this.busy.set(false); }
  }
  async changePassword() {
    if (this.busy()) return;
    const v = this.passwordForm.getRawValue();
    if (this.passwordForm.invalid || v.next !== v.confirmation) { this.error.set('Revisa la longitud y confirma la nueva contraseña.'); return; }
    this.busy.set(true); this.error.set('');
    try { await this.auth.password(v.current, v.next); this.passwordForm.reset(); this.message.set('Contraseña actualizada. Inicia sesión con tu nueva contraseña.'); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña.'); }
    finally { this.busy.set(false); }
  }
  async logout() { try { await this.auth.logout(); } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo cerrar sesión.'); } }
}
