import { computed, Injectable, signal } from '@angular/core';

export interface WorkspaceUser {
  id: string; name: string; email: string; role: 'ADMIN' | 'ANALYST' | 'VIEWER';
  active: boolean; mustChangePassword: boolean; initials: string; color: string;
}
export const roleLabel = (role: string): string => ({ ADMIN: 'Administrador', ANALYST: 'Analista', VIEWER: 'Consulta' } as Record<string, string>)[role] ?? role;
@Injectable({ providedIn: 'root' })
export class SessionState {
  readonly user = signal<WorkspaceUser | null>(null);
  readonly error = signal('');
  readonly canWrite = computed(() => !!this.user() && this.user()!.role !== 'VIEWER' && !this.user()!.mustChangePassword);
  readonly isAdmin = computed(() => this.user()?.role === 'ADMIN' && !this.user()?.mustChangePassword);
}
