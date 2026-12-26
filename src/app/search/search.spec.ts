import { TestBed } from '@angular/core/testing';
import { ApiClient } from '../core/api-client';
import { SessionState, WorkspaceUser } from '../core/session-state';
import { SearchComponent, pieces } from './search.component';
import { FoundTicket, SearchResult, SearchService } from './search.service';

const user = (role: WorkspaceUser['role']): WorkspaceUser => ({ id: 'a', name: 'Analista', email: 'a@cyberdesk.example', role, active: true, mustChangePassword: false, initials: 'A', color: 'teal' });
const found = (id: string, change: Partial<FoundTicket> = {}): FoundTicket => ({ id, title: 'Asunto de ' + id, kind: 'Incidente', category: 'Malware', priority: 'Alta', status: 'Nueva', assigneeId: '', officialTicket: '', receivedAt: '2026-12-26T04:30:00Z', createdAt: '2026-12-26T04:30:00Z', matches: ['memoria'], excerpt: 'Abrió la \uE000memoria\uE001 <b>ajena</b>', ...change });
const result = (change: Partial<SearchResult> = {}): SearchResult => ({ filters: [], words: ['memoria'], exact: [], missing: [], ignored: [], total: 2, results: [found('CYB-1'), found('CYB-2')], ...change });

describe('Search in your own words', () => {
  let replies: Record<string, unknown>; let request: ReturnType<typeof vi.fn>;
  const calls = (path: string) => request.mock.calls.filter(call => call[1] === path);
  const settle = async () => { for (let i = 0; i < 4; i++) { TestBed.tick(); await new Promise(resolve => setTimeout(resolve)); } };
  beforeEach(() => {
    replies = { '/ai/status': { enabled: true, automatic: true, model: 'prueba' }, '/search': result(), '/ai/match': { id: 'CYB-2' }, '/workspace': { tickets: [], users: [] } };
    request = vi.fn(async (_method: string, path: string) => { const reply = await replies[path]; if (reply instanceof Error) throw reply; return reply; });
    TestBed.configureTestingModule({ providers: [{ provide: ApiClient, useValue: { request } }] });
  });
  async function open(role: WorkspaceUser['role'] = 'ANALYST') {
    TestBed.inject(SessionState).user.set(user(role)); const fixture = TestBed.createComponent(SearchComponent); fixture.detectChanges(); await settle(); fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const ask = async (question: string) => { element.querySelector('input')!.value = question; element.querySelector('form')!.dispatchEvent(new Event('submit')); await settle(); fixture.detectChanges(); };
    return { fixture, element, ask, text: () => element.textContent!.replace(/\s+/g, ' ') };
  }
  it('shows the results first and then the one the AI points to, without reordering them', async () => {
    let finish!: (value: unknown) => void; replies['/ai/match'] = new Promise(resolve => finish = resolve); const { fixture, element, ask, text } = await open(); await ask(' la memoria ajena ');
    expect(calls('/search')[0]).toEqual(['POST', '/search', { question: 'la memoria ajena', skip: [] }]); expect(text()).toContain('2 casos, del más al menos parecido.'); expect(text()).toContain('está comparando'); expect(element.querySelector('.picked')).toBeNull();
    finish({ id: 'CYB-2' }); await settle(); fixture.detectChanges(); expect(text()).toContain('La IA cree que buscas CYB-2: Asunto de CYB-2'); expect(element.querySelector('.picked')!.textContent).toContain('CYB-2');
    expect([...element.querySelectorAll('.found .ticket-id')].map(e => e.textContent)).toEqual(['CYB-1', 'CYB-2']);
  });
  it('marks the matching words and never renders the ticket text as HTML', async () => {
    const { element, ask } = await open(); await ask('la memoria'); expect(element.querySelector('mark')!.textContent).toBe('memoria'); expect(element.querySelector('.excerpt b')).toBeNull(); expect(element.querySelector('.excerpt')!.textContent).toContain('<b>ajena</b>');
    expect(pieces('sin marcas')).toEqual([{ text: 'sin marcas', match: false }]); expect(element.textContent).toContain('25/12/2026, 23:30');
  });
  it('repeats the search without a filter the person removes', async () => {
    replies['/search'] = result({ filters: [{ key: 'owner', label: 'Míos' }, { key: 'period', label: 'Recibidos el 24/12/2026' }] }); const { element, fixture, ask } = await open(); await ask('mis casos de ayer con memoria');
    element.querySelector<HTMLButtonElement>('[aria-label="Quitar el filtro Míos"]')!.click(); await settle(); fixture.detectChanges(); expect(calls('/search')[1][2]).toEqual({ question: 'mis casos de ayer con memoria', skip: ['owner'] });
    element.querySelector<HTMLButtonElement>('[aria-label^="Quitar el filtro Recibidos"]')!.click(); await settle(); expect(calls('/search')[2][2].skip).toEqual(['owner', 'period']); expect(calls('/ai/match')[2][2].skip).toEqual(['owner', 'period']);
    await ask('otra memoria'); expect(calls('/search')[3][2].skip).toEqual([]);
  });
  it('explains what could not be applied or found', async () => {
    const { ask, text } = await open(); const filters = [{ key: 'owner', label: 'Míos' }];
    replies['/search'] = result({ filters, ignored: ['filters'] }); await ask('mis casos de memoria'); expect(text()).toContain('Ningún caso cumple también los filtros, así que no se aplicaron. 2 casos');
    replies['/search'] = result({ filters, ignored: ['words'], total: 80 }); await ask('mis casos de memoria'); expect(text()).toContain('Ningún caso contiene esa palabra. Se muestran los que cumplen los filtros: 80.');
    replies['/search'] = result({ words: [], missing: ['CYB-9'], total: 0, results: [] }); await ask('CYB-9'); expect(text()).toContain('Ningún ticket contiene CYB-9.');
    replies['/search'] = result({ words: [], total: 0, results: [] }); await ask('??'); expect(text()).toContain('No reconocí qué buscar'); replies['/search'] = result({ total: 84 }); await ask('memoria'); expect(text()).toContain('84 casos comparten alguna palabra. Estos son los 2 más parecidos.');
  });
  it('works without the AI: disabled, for viewers, for lists or when it fails', async () => {
    const { ask, text, element } = await open(); replies['/search'] = result({ words: [], filters: [{ key: 'owner', label: 'Míos' }] }); await ask('mis casos'); expect(calls('/ai/match')).toHaveLength(0);
    replies['/search'] = result(); replies['/ai/match'] = new Error('ocupada'); await ask('la memoria'); expect(text()).toContain('Los resultados no dependen de ella'); expect(element.querySelectorAll('.found > li')).toHaveLength(2);
    replies['/ai/match'] = { id: null }; await ask('la memoria'); expect(text()).toContain('no reconoce el caso con seguridad'); replies['/ai/match'] = { id: 'CYB-77' }; await ask('la memoria'); expect(text()).toContain('no reconoce el caso con seguridad');
    TestBed.inject(SessionState).user.set(user('VIEWER')); await settle(); const before = calls('/ai/match').length; await ask('la memoria'); expect(calls('/ai/match')).toHaveLength(before); expect(element.querySelectorAll('.found > li')).toHaveLength(2);
  });
  it('ignores the answer to an earlier question and forgets everything when the session changes', async () => {
    let late!: (value: unknown) => void; replies['/search'] = new Promise(resolve => late = resolve); const { ask, fixture, element } = await open(); await ask('primera pregunta'); expect(element.querySelector<HTMLButtonElement>('form button')!.disabled).toBe(true);
    replies['/search'] = result({ results: [found('CYB-5'), found('CYB-6')] }); await TestBed.inject(SearchService).ask('segunda pregunta'); late(result()); await settle(); fixture.detectChanges(); expect(element.querySelector('.ticket-id')!.textContent).toBe('CYB-5');
    replies['/search'] = new Error('Sin conexión'); await ask('tercera'); expect(element.querySelector('[role=alert]')!.textContent).toContain('Sin conexión'); expect(element.querySelector('.found')).toBeNull();
    TestBed.inject(SessionState).user.set(null); await settle(); expect(TestBed.inject(SearchService).question()).toBe(''); expect(TestBed.inject(SearchService).result()).toBeNull();
  });
});
