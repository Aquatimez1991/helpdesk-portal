import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TicketDetailComponent } from './ticket-detail.component';
import { TicketStore } from './ticket.store';
import { Ticket } from './ticket.model';

describe('Ticket detail continuity', () => {
  const ticket: Ticket = { id: 'CYB-1', title: 'Caso de laboratorio', description: 'Contexto del incidente de laboratorio.', kind: 'Incidente', category: 'Phishing', priority: 'Alta', status: 'Nueva', assigneeId: 'inactive', requester: 'Persona de pruebas', requesterEmail: 'persona@cyberdesk.example', asset: '', evidence: '', createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z', dueAt: '2026-11-02T00:00:00Z', resolvedAt: null, channel: 'Correo', receivedAt: '2026-11-01T11:40:00Z', officialTicket: '', nextAction: '', version: 1, events: [] };
  let detail: TicketDetailComponent; let update: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    update = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({ providers: [{ provide: TicketStore, useValue: { analysts: signal([]), analyst: () => ({ id: 'inactive', name: 'Responsable anterior', active: false }), update } }] });
    detail = TestBed.runInInjectionContext(() => new TicketDetailComponent()); detail.ticket = ticket; detail.ngOnChanges();
  });
  it('preserves an unsaved note when refreshing a changed ticket', () => {
    detail.form.controls.note.setValue('Nota pendiente que no debe perderse.'); detail.form.controls.note.markAsDirty();
    detail.ticket = { ...ticket, status: 'En análisis', version: 2 }; detail.ngOnChanges();
    expect(detail.form.controls.status.value).toBe('En análisis'); expect(detail.form.controls.note.value).toBe('Nota pendiente que no debe perderse.');
  });
  it('clears a confirmed note and preserves the display of an inactive owner', async () => {
    expect(detail.unavailableAssignee?.name).toBe('Responsable anterior');
    detail.form.controls.note.setValue('Nota lista para guardar.'); detail.form.controls.note.markAsDirty(); await detail.save();
    detail.ticket = { ...ticket, version: 2 }; detail.ngOnChanges(); expect(detail.form.controls.note.value).toBe('');
  });
  it('preserves unsaved status and priority when a relationship updates the ticket version', () => {
    detail.form.controls.status.setValue('En análisis'); detail.form.controls.status.markAsDirty();
    detail.form.controls.priority.setValue('Crítica'); detail.form.controls.priority.markAsDirty();
    detail.ticket = { ...ticket, version: 2 }; detail.ngOnChanges();
    expect(detail.form.controls.status.value).toBe('En análisis');
    expect(detail.form.controls.priority.value).toBe('Crítica');
    expect(detail.form.controls.priority.dirty).toBe(true);
  });
  it('saves the next action and the official ticket, and stops asking for a next step when resolving', async () => {
    detail.form.patchValue({ nextAction: 'Llamar al área solicitante', officialTicket: 'MDA-100' }); await detail.save();
    expect(update).toHaveBeenCalledWith('CYB-1', expect.objectContaining({ nextAction: 'Llamar al área solicitante', officialTicket: 'MDA-100', version: 1 }));
    expect(detail.finishing).toBe(false); detail.form.controls.status.setValue('Resuelta'); expect(detail.finishing).toBe(true);
  });
});
