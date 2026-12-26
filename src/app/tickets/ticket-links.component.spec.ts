import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiClient } from '../core/api-client';
import { SessionState, WorkspaceUser } from '../core/session-state';
import { TicketLinksComponent } from './ticket-links.component';
import { RelatedTicketsComponent } from './related-tickets.component';
import { TicketStore } from './ticket.store';
import { Ticket } from './ticket.model';
import { RecordOption, recordLocation } from './ticket-links.model';

const person: WorkspaceUser = { id: 'analyst', name: 'Analista de prueba', email: 'analista@cyberdesk.example', role: 'ANALYST', active: true, mustChangePassword: false, initials: 'AP', color: 'teal' };
const ticket: Ticket = { id: 'CYB-1', title: 'Caso de laboratorio', description: 'Contexto del incidente de laboratorio.', kind: 'Incidente', category: 'Phishing', priority: 'Alta', status: 'Nueva', assigneeId: '', requester: 'Persona de pruebas', requesterEmail: 'persona@cyberdesk.example', asset: '', evidence: '', createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z', dueAt: '2026-11-02T00:00:00Z', resolvedAt: null, channel: 'Correo', receivedAt: '2026-11-01T11:40:00Z', officialTicket: '', nextAction: '', firstActionAt: null, version: 1, events: [] };
const record: RecordOption = { kind: 'service', id: 'service-1', label: 'Portal de laboratorio', detail: 'Equipo de prueba', category: '' };
const empty = () => ({ items: [], total: 0, page: 1, limit: 10, ticketVersion: 1 });
async function settle() { TestBed.tick(); await Promise.resolve(); await Promise.resolve(); TestBed.tick(); }

describe('Explicit ticket relationships', () => {
  let api: { request: ReturnType<typeof vi.fn> }; let session: SessionState;
  let store: { refresh: ReturnType<typeof vi.fn>; acceptLinkedTicket: ReturnType<typeof vi.fn>; loading: ReturnType<typeof signal<boolean>>; now: ReturnType<typeof signal<number>>; toast: ReturnType<typeof signal<string>> };
  beforeEach(() => {
    api = { request: vi.fn().mockResolvedValue(empty()) };
    store = { refresh: vi.fn().mockResolvedValue(undefined), acceptLinkedTicket: vi.fn((_ticket, actor) => session.user() === actor), loading: signal(false), now: signal(0), toast: signal('') };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiClient, useValue: api }, { provide: TicketStore, useValue: store }] });
    session = TestBed.inject(SessionState); session.user.set(person);
  });
  async function create() {
    const fixture = TestBed.createComponent(TicketLinksComponent); fixture.componentRef.setInput('ticket', ticket); fixture.detectChanges(); await settle(); return fixture;
  }
  it('keeps the selected record and reason after a server conflict and refresh', async () => {
    const fixture = await create(); const component = fixture.componentInstance;
    component.start(); component.chosen.set(record); component.reason.set('Evidencia pendiente de vincular.');
    api.request.mockImplementation((method: string) => method === 'PATCH' ? Promise.reject(new Error('Otra persona actualizó el ticket.')) : Promise.resolve(empty()));
    await component.save(); expect(component.error()).toMatch(/Otra persona/); expect(component.chosen()).toEqual(record);
    fixture.componentRef.setInput('ticket', { ...ticket, version: 2 }); await settle();
    expect(component.reason()).toBe('Evidencia pendiente de vincular.'); expect(component.chosen()).toEqual(record);
    expect(store.acceptLinkedTicket).not.toHaveBeenCalled();
  });
  it('shows the same initial record kind that is used to search the server', async () => {
    const fixture = await create(); fixture.componentInstance.start(); await settle();
    expect(fixture.nativeElement.querySelector('select[name=recordKind]').value).toBe('access');
  });
  it('sends a typed reference and ticket version, then waits for server confirmation', async () => {
    const fixture = await create(); const component = fixture.componentInstance;
    component.start(); component.chosen.set(record); component.reason.set('Relacionar el servicio afectado.');
    let confirm!: (value: Ticket) => void;
    api.request.mockImplementation((method: string) => method === 'PATCH' ? new Promise<Ticket>(resolve => { confirm = resolve; }) : Promise.resolve(empty()));
    const saving = component.save(); expect(store.acceptLinkedTicket).not.toHaveBeenCalled();
    expect(api.request).toHaveBeenCalledWith('PATCH', '/tickets/CYB-1/links', { action: 'link', kind: 'service', recordId: 'service-1', reason: 'Relacionar el servicio afectado.', version: 1 });
    confirm({ ...ticket, version: 2 }); await saving;
    expect(store.acceptLinkedTicket).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }), person); expect(component.adding()).toBe(false);
  });
  it('ignores a late list response after selecting another ticket', async () => {
    let release!: (value: unknown) => void;
    api.request.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
    const fixture = await create(); fixture.componentRef.setInput('ticket', { ...ticket, id: 'CYB-2' }); await settle();
    release({ ...empty(), items: [{ record, active: true }] }); await settle();
    expect(fixture.componentInstance.links()?.items).toEqual([]);
  });
  it('never offers mutation controls to a viewer', async () => {
    session.user.set({ ...person, role: 'VIEWER' }); const fixture = await create();
    expect(fixture.nativeElement.textContent).not.toContain('Relacionar registro');
    const component = fixture.componentInstance; component.chosen.set(record); component.reason.set('Intento desde consulta'); await component.save();
    expect(api.request.mock.calls.some(call => call[0] === 'PATCH')).toBe(false);
  });
  it('does not publish a confirmed write after logout', async () => {
    const fixture = await create(); const component = fixture.componentInstance;
    component.start(); component.chosen.set(record); component.reason.set('Relacionar servicio del incidente');
    let release!: (value: Ticket) => void;
    api.request.mockImplementation((method: string) => method === 'PATCH' ? new Promise<Ticket>(resolve => { release = resolve; }) : Promise.resolve(empty()));
    const saving = component.save(); session.user.set(null); await settle(); release({ ...ticket, version: 2 }); await saving;
    expect(store.toast()).toBe(''); expect(component.links()).toBeNull();
  });
  it('resets pending controls when a new session belongs to the same account', async () => {
    const fixture = await create(); const component = fixture.componentInstance;
    component.start(); component.reason.set('Motivo de la sesión anterior'); component.busy.set(true);
    session.user.set({ ...person }); await settle();
    expect(component.reason()).toBe(''); expect(component.busy()).toBe(false); expect(component.adding()).toBe(false);
  });
  it('routes references by type even when record identifiers coincide', () => {
    expect(recordLocation({ ...record, kind: 'identity' }).queryParams).toEqual({ identityRecord: 'service-1', tab: 'Identidades' });
    expect(recordLocation({ ...record, kind: 'supplier' }).path).toBe('/contracts');
    expect(recordLocation({ ...record, kind: 'server' }).queryParams).toEqual({ serverRecord: 'service-1', tab: 'servers' });
    expect(recordLocation({ ...record, kind: 'access', category: 'Cortex' }).queryParams).toEqual({ record: 'service-1', tab: 'Cortex' });
  });
  it('clears backlinks and resets pagination when switching inventory records', async () => {
    const fixture = TestBed.createComponent(RelatedTicketsComponent);
    fixture.componentRef.setInput('kind', 'service'); fixture.componentRef.setInput('recordId', 'service-1'); await settle();
    fixture.componentInstance.page.set(3); await settle(); fixture.componentRef.setInput('recordId', 'service-2'); await settle();
    expect(fixture.componentInstance.page()).toBe(1);
    expect(api.request).toHaveBeenLastCalledWith('GET', '/operations/records/service/service-2/tickets?page=1&retired=false');
  });
});
