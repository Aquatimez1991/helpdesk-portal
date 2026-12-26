import { TestBed } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { TicketDetailComponent } from './ticket-detail.component';
import { TicketStore } from './ticket.store';
import { Ticket, waitLabel } from './ticket.model';

describe('Ticket detail continuity', () => {
  const ticket: Ticket = { id: 'CYB-1', title: 'Caso de laboratorio', description: 'Contexto del incidente de laboratorio.', kind: 'Incidente', category: 'Phishing', priority: 'Alta', status: 'Nueva', assigneeId: 'inactive', requester: 'Persona de pruebas', requesterEmail: 'persona@cyberdesk.example', asset: '', evidence: '', createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z', dueAt: '2026-11-02T00:00:00Z', resolvedAt: null, channel: 'Correo', receivedAt: '2026-11-01T11:40:00Z', officialTicket: '', nextAction: '', firstActionAt: null, version: 1, events: [] };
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
  it('marks the first action in Lima time and keeps the saved seconds when it does not change', async () => {
    detail.form.patchValue({ firstActionAt: '2026-11-01T06:50', note: 'Se llamó a la persona.' }); await detail.save();
    expect(update).toHaveBeenLastCalledWith('CYB-1', expect.objectContaining({ firstActionAt: '2026-11-01T11:50:00.000Z' }));
    detail.ticket = { ...ticket, firstActionAt: '2026-11-01T11:50:42Z', version: 2 }; detail.form.markAsPristine(); detail.ngOnChanges(); expect(detail.form.controls.firstActionAt.value).toBe('2026-11-01T06:50');
    await detail.save(); expect(update).toHaveBeenLastCalledWith('CYB-1', expect.objectContaining({ firstActionAt: '2026-11-01T11:50:42Z' }));
    detail.form.controls.firstActionAt.setValue(''); await detail.save(); expect(update).toHaveBeenLastCalledWith('CYB-1', expect.objectContaining({ firstActionAt: '' }));
  });
  it('tells how long the person waited only when both times are known', () => {
    expect(waitLabel(ticket)).toBe(''); expect(waitLabel({ ...ticket, receivedAt: null, firstActionAt: '2026-11-01T11:50:00Z' })).toBe('');
    expect(waitLabel({ ...ticket, firstActionAt: '2026-11-01T11:50:00Z' })).toBe('10 min después de la recepción'); expect(waitLabel({ ...ticket, firstActionAt: '2026-11-01T13:45:00Z' })).toBe('2 h 5 min después de la recepción'); expect(waitLabel({ ...ticket, firstActionAt: '2026-11-03T14:40:00Z' })).toBe('2 d 3 h después de la recepción');
  });
  it('offers the current time only while the first action is unmarked, so it is not overwritten by mistake', () => {
    TestBed.resetTestingModule(); TestBed.overrideComponent(TicketDetailComponent, { set: { imports: [ReactiveFormsModule, DatePipe], schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
    TestBed.configureTestingModule({ providers: [{ provide: TicketStore, useValue: { analysts: signal([]), analyst: () => undefined, now: signal(Date.parse('2026-11-01T14:00:00Z')), canWrite: signal(true) } }] });
    const shortcut = (value: Ticket) => { const f = TestBed.createComponent(TicketDetailComponent); f.componentRef.setInput('ticket', value); f.detectChanges(); return f.nativeElement.querySelector('.with-action button'); };
    expect(shortcut(ticket)).not.toBeNull(); expect(shortcut({ ...ticket, firstActionAt: '2026-11-01T11:50:00Z' })).toBeNull();
  });
});
