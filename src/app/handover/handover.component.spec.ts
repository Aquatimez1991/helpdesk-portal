import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { HandoverComponent } from './handover.component';
import { TicketStore } from '../tickets/ticket.store';
import { Ticket } from '../tickets/ticket.model';

const base: Ticket = { id: 'CYB-1', title: 'Caso de laboratorio', description: 'Contexto del caso de laboratorio.', kind: 'Solicitud', category: 'Phishing', priority: 'Media', status: 'En análisis', assigneeId: 'ana', requester: 'Persona', requesterEmail: '', asset: '', evidence: '', createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z', dueAt: '2026-11-02T12:00:00Z', resolvedAt: null, channel: 'Teléfono', receivedAt: null, officialTicket: 'MDA-1', nextAction: 'Llamar al área', firstActionAt: '2026-11-01T12:10:00Z', version: 1,
  events: [{ id: 'a', at: '2026-11-01T12:00:00Z', actor: 'Ana', action: 'Ticket registrado', detail: '' }, { id: 'b', at: '2026-11-01T13:00:00Z', actor: 'Luis', action: 'Nota de seguimiento', detail: '' }] };
describe('Shift handover', () => {
  const tickets = signal<Ticket[]>([]); const canWrite = signal(true); let refresh: ReturnType<typeof vi.fn>;
  const open = () => { const f = TestBed.createComponent(HandoverComponent); f.detectChanges(); return f; };
  beforeEach(() => {
    canWrite.set(true); refresh = vi.fn().mockResolvedValue(undefined);
    tickets.set([base, { ...base, id: 'CYB-2', nextAction: '' }, { ...base, id: 'CYB-3', assigneeId: '', priority: 'Crítica' }, { ...base, id: 'CYB-4', assigneeId: 'inactiva' }]);
    const users = [{ id: 'ana', name: 'Ana' }, { id: 'inactiva', name: 'Rosa' }];
    TestBed.configureTestingModule({ providers: [{ provide: TicketStore, useValue: { active: tickets, canWrite, refresh, loading: signal(false), now: signal(Date.parse('2026-11-01T14:00:00Z')), analysts: computed(() => [users[0]]), analyst: (id: string) => users.find(u => u.id === id), find: () => undefined } }] });
  });
  it('separates what the next shift can continue from what is missing, with the most urgent first', () => {
    const view = open().componentInstance;
    expect(view.lists().missing.map(t => t.id)).toEqual(['CYB-3', 'CYB-2', 'CYB-4']); expect(view.lists().ready.map(t => t.id)).toEqual(['CYB-1']); expect(view.lists().all[0].id).toBe('CYB-3');
    expect(view.owner(tickets()[3])).toBe('Rosa ya no está disponible'); expect(refresh).toHaveBeenCalledOnce();
  });
  it('shows what is missing and the latest news of each case', () => {
    const text = (open().nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('1 de 4 pendientes tienen responsable y siguiente acción'); expect(text).toContain('Falta asignarlo'); expect(text).toContain('Falta definirla'); expect(text).toMatch(/Nota de seguimiento · 01 .*08:00 · Luis/);
  });
  it('only offers to complete cases to people who can edit', () => {
    const labels = () => [...(open().nativeElement as HTMLElement).querySelectorAll('li button')].map(b => b.getAttribute('aria-label'));
    expect(labels()).toEqual(['Completar CYB-3', 'Completar CYB-2', 'Completar CYB-4', 'Ver CYB-1']); canWrite.set(false); expect(labels().every(l => l?.startsWith('Ver'))).toBe(true);
  });
  it('explains an empty shift and a complete one', () => {
    tickets.set([base]); expect(open().nativeElement.textContent).toContain('Todos los pendientes tienen responsable y siguiente acción.');
    tickets.set([]); expect(open().nativeElement.textContent).toContain('No hay pendientes para entregar');
  });
});
