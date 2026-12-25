import { Routes } from '@angular/router';
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: 'overview', title: 'Visión general | Cyberdesk', loadComponent: () => import('./overview/overview.component').then(m => m.OverviewComponent) },
  { path: 'tickets', title: 'Bandeja de tickets | Cyberdesk', loadComponent: () => import('./tickets/tickets.component').then(m => m.TicketsComponent) },
  { path: 'tickets/:id', title: 'Seguimiento del ticket | Cyberdesk', loadComponent: () => import('./tickets/tickets.component').then(m => m.TicketsComponent) },
  { path: 'mine', title: 'Mis asignaciones | Cyberdesk', data: { mine: true }, loadComponent: () => import('./tickets/tickets.component').then(m => m.TicketsComponent) },
  { path: 'activity', title: 'Actividad | Cyberdesk', loadComponent: () => import('./workspace/activity.component').then(m => m.ActivityComponent) },
  { path: 'team', title: 'Equipo | Cyberdesk', loadComponent: () => import('./workspace/team.component').then(m => m.TeamComponent) },
  { path: 'settings', title: 'Configuración | Cyberdesk', loadComponent: () => import('./workspace/settings.component').then(m => m.SettingsComponent) },
  { path: 'access', title: 'Accesos | Cyberdesk', loadComponent: () => import('./operations/access.component').then(m => m.AccessComponent) },
  { path: 'applications', title: 'Aplicaciones | Cyberdesk', loadComponent: () => import('./operations/applications.component').then(m => m.ApplicationsComponent) },
  { path: 'tools', title: 'Herramientas CSV | Cyberdesk', loadComponent: () => import('./operations/tools.component').then(m => m.ToolsComponent) },
  { path: 'endpoints', title: 'Inventario XDR | Cyberdesk', loadComponent: () => import('./operations/endpoints.component').then(m => m.EndpointsComponent) },
  { path: 'contracts', title: 'Contratos y proveedores | Cyberdesk', loadComponent: () => import('./operations/contracts.component').then(m => m.ContractsComponent) },
  { path: 'services', title: 'Administración de servicios | Cyberdesk', loadComponent: () => import('./operations/services.component').then(m => m.ServicesComponent) },
  { path: 'dashboard', redirectTo: 'overview' },
  { path: '**', redirectTo: 'overview' },
];
