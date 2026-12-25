import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { ApiClient } from './core/api-client';
import { SessionState } from './core/session-state';
describe('Cyberdesk access', () => {
  it('requires access before displaying private workspace data', async () => {
    await TestBed.configureTestingModule({ imports: [AppComponent], providers: [provideRouter([]), { provide: ApiClient, useValue: { request: () => Promise.resolve({ tickets: [], users: [] }) } }] }).compileComponents();
    const fixture = TestBed.createComponent(AppComponent); fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Iniciar sesión'); expect(element.querySelector('nav')).toBeNull(); fixture.destroy();
  });
  it('displays the authenticated identity and the shared workspace', async () => {
    await TestBed.configureTestingModule({ imports: [AppComponent], providers: [provideRouter([]), { provide: ApiClient, useValue: { request: () => Promise.resolve({ tickets: [], users: [] }) } }] }).compileComponents();
    TestBed.inject(SessionState).user.set({ id: 'test', name: 'Persona verificada', email: 'persona@cyberdesk.example', role: 'ADMIN', active: true, mustChangePassword: false, initials: 'PV', color: 'teal' });
    const fixture = TestBed.createComponent(AppComponent); fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('nav')?.textContent).toContain('Bandeja de tickets'); expect(element.textContent).toContain('Persona verificada'); expect(element.textContent).not.toContain('Ana Torres'); fixture.destroy();
  });
});
