import { ChangeDetectionStrategy, Component, inject, input, signal, ViewEncapsulation } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { OperationStore } from './operation.store';
@Component({
  selector: 'app-prototype-shell', imports: [RouterLink, RouterLinkActive], changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl:'./prototype-shell.component.scss',encapsulation:ViewEncapsulation.None,
  template: `
    <div class="prototype-notice"><i class="pi pi-database" aria-hidden="true"></i><div><strong>{{ store.backend ? 'Registros compartidos del equipo' : noticeTitle() }}</strong><p>{{ store.backend ? 'Los cambios se guardan en el servidor con usuario, fecha e historial. Los permisos y estados declarados requieren su evidencia de origen.' : notice() }}</p></div>@if(store.backend){<button class="text-button" [disabled]="store.loading() || store.busy()" (click)="store.load()">Actualizar datos</button>}@else{<button class="text-button" (click)="confirmReset.set(!confirmReset())">Restablecer ejemplos</button>}</div>
    @if (confirmReset()) {<div class="prototype-confirm"><p>Se descartarán los cambios, archivos locales y lotes de prueba de todos los módulos.</p><button class="button danger-outline" (click)="store.reset(); confirmReset.set(false)">Confirmar restablecimiento</button><button class="button secondary" (click)="confirmReset.set(false)">Conservar cambios</button></div>}
    <div class="page-heading"><div><span class="eyebrow">OPERACIÓN DE CIBERSEGURIDAD / {{ code() }}</span><h1>{{ title() }}</h1><p>{{ description() }}</p></div><span class="badge" data-tone="blue">{{store.backend ? 'Registro operativo' : 'Prototipo'}}</span></div>
    @if(store.loading()){<p role="status">Cargando registros del servidor…</p>}
    @if(store.busy()){<p role="status">Procesando operación…</p>}
    @if(store.error()){<p class="inline-error" role="alert">{{store.error()}}</p>}
    <nav class="operation-nav" aria-label="Módulos de operación"><a routerLink="/access" routerLinkActive="active"><i class="pi pi-key" aria-hidden="true"></i>Accesos</a><a routerLink="/applications" routerLinkActive="active"><i class="pi pi-box" aria-hidden="true"></i>Aplicaciones</a><a routerLink="/tools" routerLinkActive="active"><i class="pi pi-sliders-h" aria-hidden="true"></i>Herramientas CSV</a><a routerLink="/endpoints" routerLinkActive="active"><i class="pi pi-desktop" aria-hidden="true"></i>Inventario XDR</a><a routerLink="/contracts" routerLinkActive="active"><i class="pi pi-briefcase" aria-hidden="true"></i>Contratos</a><a routerLink="/services" routerLinkActive="active"><i class="pi pi-server" aria-hidden="true"></i>Servicios</a></nav>
    @if (store.message()) {<div class="prototype-message" role="status"><i class="pi pi-check-circle" aria-hidden="true"></i>{{ store.message() }}<button class="icon-button" aria-label="Cerrar mensaje del prototipo" (click)="store.message.set('')"><i class="pi pi-times" aria-hidden="true"></i></button></div>}
    <ng-content />`,
})
export class PrototypeShellComponent {
  readonly store = inject(OperationStore); readonly title = input.required<string>(); readonly code = input.required<string>();
  readonly description = input.required<string>(); readonly confirmReset = signal(false);
  readonly noticeTitle=input('Prototipo frontend · Datos de ejemplo');
  readonly notice=input('Cambios temporales en esta pestaña. Se restablecen al recargar o cerrar sesión. Sin conexiones a VPN, Cortex, firewall o WAF.');
}
