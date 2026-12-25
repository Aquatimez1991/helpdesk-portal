import { TestBed } from '@angular/core/testing';
import { ThemeService, THEME_STORAGE_KEY } from './theme.service';

describe('Theme preference', () => {
  let media: MediaQueryList; let changed: (() => void) | undefined;
  let saved: string | null; let previousTheme: string | undefined;
  beforeEach(() => {
    saved = localStorage.getItem(THEME_STORAGE_KEY); previousTheme = document.documentElement.dataset['theme'];
    localStorage.removeItem(THEME_STORAGE_KEY);
    media = { matches: true, addEventListener: vi.fn((_event, listener) => { changed = listener as () => void; }), removeEventListener: vi.fn() } as unknown as MediaQueryList;
    vi.stubGlobal('matchMedia', vi.fn(() => media));
    TestBed.configureTestingModule({});
  });
  afterEach(() => {
    TestBed.resetTestingModule(); vi.restoreAllMocks(); vi.unstubAllGlobals();
    if (saved === null) localStorage.removeItem(THEME_STORAGE_KEY); else localStorage.setItem(THEME_STORAGE_KEY, saved);
    if (previousTheme === undefined) delete document.documentElement.dataset['theme']; else document.documentElement.dataset['theme'] = previousTheme;
  });
  it('follows system changes until the user chooses a theme', () => {
    const theme = TestBed.inject(ThemeService); expect(theme.dark()).toBe(true);
    Object.defineProperty(media, 'matches', { value: false, configurable: true }); changed?.();
    expect(theme.dark()).toBe(false); expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });
  it('restores a saved choice and persists the next toggle', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const theme = TestBed.inject(ThemeService); expect(theme.dark()).toBe(false);
    theme.toggle(); expect(document.documentElement.dataset['theme']).toBe('dark'); expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    Object.defineProperty(media, 'matches', { value: false, configurable: true }); changed?.(); expect(theme.dark()).toBe(true);
  });
  it('ignores invalid stored preferences', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'invalid'); expect(TestBed.inject(ThemeService).dark()).toBe(true);
  });
  it('keeps the toggle working when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Blocked'); });
    const theme = TestBed.inject(ThemeService); expect(() => theme.toggle()).not.toThrow(); expect(theme.dark()).toBe(false);
  });
  it('synchronizes another tab and returns to the system preference when cleared', () => {
    const theme = TestBed.inject(ThemeService);
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'light' })); expect(theme.dark()).toBe(false);
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: null })); expect(theme.dark()).toBe(true);
  });
  it('removes its browser listeners when the application is destroyed', () => {
    TestBed.inject(ThemeService); TestBed.resetTestingModule(); expect(media.removeEventListener).toHaveBeenCalledWith('change', changed);
  });
});
