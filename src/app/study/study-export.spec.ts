import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { SHEET_COLUMNS, StudyRequest, StudyResult, StudyRow, limaTime, studySheet } from './study-export';
import { StudyExportComponent } from './study-export.component';
import { ApiClient } from '../core/api-client';
import { TicketStore } from '../tickets/ticket.store';

const request: StudyRequest = { from: '2027-01-10', to: '2027-02-20', morning: '07:00', afternoon: '15:00', night: '23:00', horizonHours: 72 };
const row: StudyRow = { code: 'E-ABC234', channel: 'Correo', shift: 'Madrugada', category: 'Phishing', receivedAt: '2027-01-10T10:40:00Z', handoverAt: '2027-01-10T12:00:00Z', registeredAtHandover: 'No', registeredAt: '2027-01-10T13:15:00Z',
  handover: { pending: 'Sí', owner: 'No', nextAction: 'No' }, observedUntil: '2027-01-13T10:40:00Z', status: 'Abierta', assignedAt: '2027-01-10T14:00:00Z', firstActionAt: null, resolvedAt: null, day: { pending: 'Sí', owner: 'Sí', nextAction: 'Sí' }, threeDays: { pending: 'Sí', owner: 'Sí', nextAction: 'No' } };
const result = (rows: StudyRow[], more: Partial<StudyResult> = {}): StudyResult => ({ rows, unfinished: 0, withoutReception: 0, generatedAt: '2027-02-21T15:00:00Z', ...more });
const at = (sheet: string[][], cell: string) => { const [, letters, line] = /^([A-Z]+)(\d+)$/.exec(cell)!; return sheet[+line - 1][[...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1]; };

describe('Coded export', () => {
  it('keeps every value under the same letter and row as the measuring sheet', () => {
    const sheet = studySheet(result([row]), request);
    expect(SHEET_COLUMNS.length).toBe(44); expect(sheet.every(line => line.length === 44)).toBe(true);
    const expected = { B7: 'Código de estudio', AP7: 'I3 Segunda revisión', B8: 'E-ABC234', D8: 'Madrugada', F8: '', G8: '2027-01-10 05:40:00', H8: '2027-01-10 07:00:00', I8: 'No', J8: '2027-01-10 08:15:00', K8: 'Sí', L8: 'No', M8: 'No', O8: '2027-01-13 05:40:00', P8: 'Abierta', Q8: '', X8: '', Y8: '2027-01-10 09:00:00', Z8: '', AA8: '', AB8: 'Historial del sistema; primera atención sin marcar; sin resolución al corte', AC8: '', AI8: '', AJ8: 'Sí', AL8: 'Sí', AO8: 'No', AP8: '', AR8: '' };
    for (const [cell, value] of Object.entries(expected)) expect(at(sheet, cell), cell).toBe(value);
    expect(at(sheet, 'B4')).toContain('mañana 07:00, tarde 15:00, madrugada 23:00. Seguimiento por caso: 72 horas');
  });
  it('says when a case is still being observed and leaves unknown times empty', () => {
    expect(at(studySheet(result([{ ...row, observedUntil: null, status: '' }]), request), 'AB8')).toBe('Historial del sistema; seguimiento en curso'); expect(limaTime(null)).toBe('');
  });
});
describe('Coded export form', () => {
  let form: StudyExportComponent; let api: ReturnType<typeof vi.fn>; let saved: string[];
  beforeEach(() => {
    localStorage.clear(); saved = []; api = vi.fn().mockResolvedValue(result([row], { unfinished: 1, withoutReception: 2 }));
    URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn(); vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
    TestBed.configureTestingModule({ providers: [{ provide: ApiClient, useValue: { request: api } }, { provide: TicketStore, useValue: { toast: signal('') } }] });
    form = TestBed.runInInjectionContext(() => new StudyExportComponent());
  });
  afterEach(() => vi.restoreAllMocks());
  it('does not assume the shifts and remembers them, without the dates, after exporting', async () => {
    form.form.patchValue({ from: request.from, to: request.to }); await form.exportRows(); expect(api).not.toHaveBeenCalled(); expect(form.error()).toContain('inicio de los tres turnos');
    form.form.setValue(request); await form.exportRows(); expect(api).toHaveBeenCalledWith('POST', '/study/export', request); expect(saved).toEqual(['datos-con-codigos-2027-01-10-a-2027-02-20.csv']);
    expect(form.notice().join(' ')).toMatch(/Revisa los canales.*1 de 1 todavía.*2 tickets/);
    const again = TestBed.runInInjectionContext(() => new StudyExportComponent()).form.getRawValue(); expect(again).toEqual({ ...request, from: '', to: '' });
  });
  it('downloads the equivalences in a separate file and shows server errors', async () => {
    form.form.patchValue({ from: request.from, to: request.to }); api.mockResolvedValue({ items: [{ code: 'E-ABC234', id: 'CYB-1', officialTicket: '' }] }); await form.exportEquivalences();
    expect(saved).toEqual(['equivalencias-uso-interno-2027-01-10-a-2027-02-20.csv']); api.mockRejectedValue(new Error('Sin permiso')); await form.exportEquivalences(); expect(form.error()).toBe('Sin permiso');
  });
});
