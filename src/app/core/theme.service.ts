import { computed, DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'cyberdesk.theme.v1';
const preference = (value: string | null): Theme | null => value === 'light' || value === 'dark' ? value : null;

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;
  private readonly media = this.window?.matchMedia?.('(prefers-color-scheme: dark)');
  private selected: Theme | null = null;
  private readonly value = signal<Theme>('light');
  readonly theme = this.value.asReadonly();
  readonly dark = computed(() => this.theme() === 'dark');

  constructor() {
    try { this.selected = preference(this.window?.localStorage.getItem(THEME_STORAGE_KEY) ?? null); } catch { /* El tema sigue funcionando sin almacenamiento. */ }
    this.apply(this.selected ?? this.systemTheme());
    const systemChanged = () => { if (!this.selected) this.apply(this.systemTheme()); };
    const storageChanged = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      this.selected = preference(event.newValue);
      this.apply(this.selected ?? this.systemTheme());
    };
    this.media?.addEventListener('change', systemChanged);
    this.window?.addEventListener('storage', storageChanged);
    inject(DestroyRef).onDestroy(() => {
      this.media?.removeEventListener('change', systemChanged);
      this.window?.removeEventListener('storage', storageChanged);
    });
  }
  toggle(): void {
    this.selected = this.dark() ? 'light' : 'dark';
    this.apply(this.selected);
    try { this.window?.localStorage.setItem(THEME_STORAGE_KEY, this.selected); } catch { /* Preferencia durante esta sesión. */ }
  }
  private systemTheme(): Theme { return this.media?.matches ? 'dark' : 'light'; }
  private apply(theme: Theme): void {
    this.value.set(theme);
    this.document.documentElement.dataset['theme'] = theme;
  }
}
