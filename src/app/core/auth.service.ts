import { inject, Injectable } from '@angular/core';
import { ApiClient } from './api-client';
import { SessionState, WorkspaceUser } from './session-state';
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiClient);
  readonly session = inject(SessionState);
  async restore(): Promise<void> {
    try {
      await this.api.request('GET', '/csrf');
      const result = await this.api.request<{ user: WorkspaceUser }>('GET', '/auth/session');
      this.session.user.set(result.user); this.session.error.set('');
    } catch (error) {
      this.session.user.set(null);
      if (error instanceof Error && error.message.includes('conectar')) this.session.error.set(error.message);
    }
  }
  async login(email: string, password: string): Promise<void> {
    await this.api.request('GET', '/csrf');
    const result = await this.api.request<{ user: WorkspaceUser }>('POST', '/auth/login', { email: email.trim(), password });
    await this.api.request('GET', '/csrf');
    this.session.user.set(result.user); this.session.error.set('');
  }
  async logout(): Promise<void> {
    await this.api.request('POST', '/auth/logout'); this.session.user.set(null);
    await this.api.request('GET', '/csrf');
  }
  async password(currentPassword: string, newPassword: string): Promise<void> {
    await this.api.request('POST', '/auth/password', { currentPassword, newPassword }); this.session.user.set(null);
    await this.api.request('GET', '/csrf');
  }
}
