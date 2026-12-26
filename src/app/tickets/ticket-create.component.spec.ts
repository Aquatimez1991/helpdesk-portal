import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TicketCreateComponent } from './ticket-create.component';
import { TicketStore } from './ticket.store';
import { fromLimaInput, toLimaInput } from './ticket.model';

describe('Ticket intake', () => {
  let form: TicketCreateComponent; let create: ReturnType<typeof vi.fn>;
  const filled = { title: 'Consulta por teléfono', description: 'Pide revisar el acceso a una aplicación.', requester: 'Persona de pruebas' };
  beforeEach(() => {
    create = vi.fn().mockResolvedValue({ id: 'CYB-9' });
    TestBed.configureTestingModule({ providers: [{ provide: TicketStore, useValue: { analysts: signal([]), create } }] });
    form = TestBed.runInInjectionContext(() => new TicketCreateComponent());
  });
  it('requires the channel instead of assuming one', async () => {
    form.form.patchValue(filled); await form.submit();
    expect(form.invalid('channel')).toBe(true); expect(create).not.toHaveBeenCalled();
  });
  it('registers a phone call without an address and keeps the time it was received', async () => {
    form.form.patchValue({ ...filled, channel: 'Teléfono', receivedAt: '2026-11-01T05:40', nextAction: 'Confirmar el permiso' }); await form.submit();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ channel: 'Teléfono', requesterEmail: '', receivedAt: '2026-11-01T10:40:00.000Z', nextAction: 'Confirmar el permiso', officialTicket: '' }));
  });
  it('asks for the address only when the request came by mail', () => {
    form.form.patchValue({ ...filled, channel: 'Correo' }); expect(form.form.controls.requesterEmail.valid).toBe(false);
    form.form.controls.channel.setValue('Mesa de Ayuda'); expect(form.form.controls.requesterEmail.valid).toBe(true);
  });
  it('reads and writes the reception in Lima time', () => {
    expect(toLimaInput(Date.parse('2026-11-01T04:59:30Z'))).toBe('2026-10-31T23:59'); expect(fromLimaInput('2026-10-31T23:59')).toBe('2026-11-01T04:59:00.000Z');
  });
});
