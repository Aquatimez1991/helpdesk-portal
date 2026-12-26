import { TestBed } from '@angular/core/testing';
import { TicketStore } from './ticket.store';
import { ApiClient } from '../core/api-client';
import { SessionState, WorkspaceUser } from '../core/session-state';
import { Ticket, TicketDraft, csvCell, allowedStatuses, slaLabel, slaState } from './ticket.model';

const person: WorkspaceUser = { id: 'user-1', name: 'Persona de prueba', email: 'persona@cyberdesk.example', role: 'ANALYST', active: true, mustChangePassword: false, initials: 'PP', color: 'teal' };
const at = '2026-11-01T12:00:00Z';
const ticket: Ticket = { id: 'CYB-1', title: 'Investigar correo reportado', description: 'Se reporta un correo con solicitud inusual de acceso.',
  kind: 'Incidente', category: 'Phishing', priority: 'Alta', status: 'Nueva', requester: 'Persona de laboratorio', requesterEmail: 'solicitante@cyberdesk.example', assigneeId: person.id, asset: '', evidence: '',
  createdAt: at, updatedAt: at, dueAt: '2026-11-02T00:00:00Z', resolvedAt: null, channel: 'Correo', receivedAt: '2026-11-01T11:40:00Z', officialTicket: '', nextAction: '', firstActionAt: null, version: 1,
  events: [{ id: 'event-1', at, actor: person.name, actorId: person.id, action: 'Ticket registrado', detail: 'Creación de laboratorio' }] };
const draft: TicketDraft = { title: ticket.title, description: ticket.description, kind: ticket.kind, category: ticket.category, priority: ticket.priority, requester: ticket.requester, requesterEmail: ticket.requesterEmail, assigneeId: ticket.assigneeId, asset: '', evidence: '', channel: 'Correo', receivedAt: '2026-11-01T11:40:00Z', officialTicket: '', nextAction: '' };
async function settle() { TestBed.tick(); await Promise.resolve(); await Promise.resolve(); TestBed.tick(); }
describe('Workspace backed by the API', () => {
  let api: { request: ReturnType<typeof vi.fn> }; let store: TicketStore; let session: SessionState;
  beforeEach(async () => {
    api = { request: vi.fn() };
    api.request.mockResolvedValue({ tickets: [ticket], users: [person] });
    TestBed.configureTestingModule({ providers: [{ provide: ApiClient, useValue: api }] });
    session = TestBed.inject(SessionState); session.user.set(person); store = TestBed.inject(TicketStore); await settle();
  });
  it('loads tickets and actual people from the server and derives assignments', () => {
    expect(api.request).toHaveBeenCalledWith('GET', '/workspace'); expect(store.mine().length).toBe(1);
    expect(store.analyst(person.id)?.name).toBe(person.name); expect(store.events()[0].actorId).toBe(person.id);
  });
  it('does not manufacture synthetic tickets when a database is empty', async () => {
    api.request.mockResolvedValue({ tickets: [], users: [person] }); await store.refresh(); expect(store.tickets()).toEqual([]);
  });
  it('only adds a created ticket after server confirmation', async () => {
    let confirm!: (value: Ticket) => void;
    api.request.mockReturnValue(new Promise(resolve => { confirm = resolve; }));
    const operation = store.create(draft); expect(store.tickets().length).toBe(1);
    confirm({ ...ticket, id: 'CYB-2' }); expect((await operation).id).toBe('CYB-2'); expect(store.tickets().length).toBe(2);
  });
  it('keeps existing data and reports a rejected write without local fallback', async () => {
    api.request.mockRejectedValue(new Error('Servidor no disponible'));
    await expect(store.create(draft)).rejects.toThrow('Servidor no disponible'); expect(store.tickets()).toEqual([ticket]);
  });
  it('submits the version for concurrency control and keeps a conflict visible', async () => {
    api.request.mockRejectedValue(new Error('Otra persona actualizó este ticket.'));
    const change = { status: 'En análisis' as const, priority: 'Alta' as const, assigneeId: person.id, officialTicket: '', nextAction: '', firstActionAt: '', note: 'Análisis inicial' };
    await expect(store.update(ticket.id, change)).rejects.toThrow(/Otra persona/);
    expect(api.request).toHaveBeenCalledWith('PATCH', '/tickets/CYB-1', { ...change, version: 1 }); expect(store.find(ticket.id)?.version).toBe(1);
  });
  it('replaces a ticket with the server result after updating', async () => {
    api.request.mockResolvedValue({ ...ticket, status: 'En análisis', version: 2 });
    await store.update(ticket.id, { status: 'En análisis', priority: 'Alta', assigneeId: person.id, officialTicket: '', nextAction: '', firstActionAt: '', note: 'Análisis' });
    expect(store.find(ticket.id)?.version).toBe(2); expect(store.find(ticket.id)?.status).toBe('En análisis');
  });
  it('keeps a confirmed relationship newer than an earlier workspace snapshot', async () => {
    let resolve!: (value: unknown) => void;
    api.request.mockReturnValue(new Promise(accept => { resolve = accept; }));
    const refresh = store.refresh();
    expect(store.acceptLinkedTicket({ ...ticket, version: 2 }, person)).toBe(true);
    resolve({ tickets: [ticket], users: [person] }); await refresh;
    expect(store.find(ticket.id)?.version).toBe(2); expect(store.loading()).toBe(false);
    store.acceptLinkedTicket({ ...ticket, version: 1 }, person);
    expect(store.find(ticket.id)?.version).toBe(2);
  });
  it('rejects relationship responses from a previous session, including the same account', async () => {
    session.user.set({ ...person }); await settle();
    expect(store.acceptLinkedTicket({ ...ticket, version: 2 }, person)).toBe(false);
    expect(store.find(ticket.id)?.version).toBe(1);
  });
  it('clears tickets and people on logout', async () => {
    session.user.set(null); await settle(); expect(store.tickets()).toEqual([]); expect(store.users()).toEqual([]);
  });
  it('does not request ticket data before an initial password change', async () => {
    api.request.mockClear(); session.user.set({ ...person, mustChangePassword: true }); await settle(); expect(api.request).not.toHaveBeenCalled(); expect(store.tickets()).toEqual([]);
  });
  it('retains the last loaded data when refresh fails and reports the error', async () => {
    api.request.mockRejectedValue(new Error('Sin conexión')); await store.refresh(); expect(store.storageError()).toBe('Sin conexión'); expect(store.tickets()).toEqual([ticket]); expect(store.loading()).toBe(false);
  });
  it('does not allow write controls for a viewer', async () => {
    session.user.set({ ...person, role: 'VIEWER' }); await settle(); expect(store.canWrite()).toBe(false);
  });
});
describe('Ticket presentation rules', () => {
  it('retains the permitted status transitions', () => { expect(allowedStatuses('Nueva')).not.toContain('Cerrada'); expect(allowedStatuses('Resuelta')).toContain('En análisis'); });
  it('distinguishes elapsed and completed objectives', () => { const now = Date.parse(ticket.dueAt) + 1000; expect(slaState(ticket, now)).toBe('overdue'); expect(slaLabel({ ...ticket, status: 'Resuelta' }, now)).toBe('Finalizado'); });
  it('escapes CSV quotes and neutralizes formulas', () => { expect(csvCell('=SUM(1)')).toBe('"\'=SUM(1)"'); expect(csvCell('texto "citado"')).toBe('"texto ""citado"""'); });
});
