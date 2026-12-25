import { ChangeDetectionStrategy, Component, inject, Input } from '@angular/core';
import { ThemeService } from '../core/theme.service';

@Component({
  selector: 'app-theme-toggle', changeDetection: ChangeDetectionStrategy.Eager,
  template: `<button type="button" class="theme-toggle" [class.with-label]="label" role="switch" aria-label="Modo oscuro" [attr.aria-checked]="theme.dark()" [title]="theme.dark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'" (click)="theme.toggle()"><i [class]="theme.dark() ? 'pi pi-sun' : 'pi pi-moon'" aria-hidden="true"></i>@if (label) {<span>{{ theme.dark() ? 'Oscuro' : 'Claro' }}</span>}</button>`,
})
export class ThemeToggleComponent {
  readonly theme = inject(ThemeService);
  @Input() label = false;
}
