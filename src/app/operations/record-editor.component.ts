import { A11yModule } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, HostListener, input, output, signal, ViewEncapsulation } from '@angular/core';
export interface EditorField { key: string; label: string; value?: string; type?: 'text' | 'textarea' | 'date' | 'datetime-local' | 'month' | 'number' | 'select'; required?: boolean; options?: { value: string; label: string }[]; hint?: string; }
@Component({
  selector: 'app-record-editor', imports: [A11yModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl:'./record-editor.component.scss',encapsulation:ViewEncapsulation.None,
  template: `<div class="dialog-backdrop operation-editor-backdrop" (click)="!busy() && close.emit()"><section class="dialog operation-editor" role="dialog" aria-modal="true" aria-labelledby="record-editor-title" cdkTrapFocus [cdkTrapFocusAutoCapture]="true" (click)="$event.stopPropagation()"><div class="panel-heading"><div><span class="eyebrow">REGISTRO OPERATIVO</span><h2 id="record-editor-title">{{ title() }}</h2></div><button class="icon-button" aria-label="Cerrar formulario" (click)="!busy() && close.emit()"><i class="pi pi-times" aria-hidden="true"></i></button></div><form #form class="operation-form" (submit)="$event.preventDefault(); submit(form)"><div class="operation-form-body"><p class="muted">El registro y su motivo se guardarán con el usuario y la fecha de la sesión.</p>
    <ng-content />
    @for (field of fields(); track field.key) {<label>{{ field.label }}{{ field.required ? ' *' : '' }}
      @if (field.type === 'select') {<select [name]="field.key" [required]="field.required || false" [value]="field.value || ''">@for (option of field.options; track option.value) {<option [value]="option.value" [selected]="option.value === (field.value || '')">{{ option.label }}</option>}</select>}
      @else if (field.type === 'textarea') {<textarea [name]="field.key" [required]="field.required || false" [value]="field.value || ''" rows="3" maxlength="4000"></textarea>}
      @else {<input [name]="field.key" [type]="field.type || 'text'" [required]="field.required || false" [value]="field.value || ''" maxlength="500">}
      @if (field.hint) {<small>{{ field.hint }}</small>}
    </label>}
    <label>Motivo de la acción *<textarea name="reason" required minlength="8" maxlength="1000" rows="2" placeholder="Explica el cambio o decisión"></textarea></label>
    @if (error() || externalError()) {<p class="inline-error" role="alert">{{ error() || externalError() }}</p><button type="button" class="text-button" [disabled]="busy()" (click)="reload.emit()">Actualizar datos y conservar formulario</button>}
    </div><div class="operation-actions operation-editor-actions"><button type="button" class="button secondary" (click)="!busy() && close.emit()">Cancelar</button><button type="submit" class="button primary" [disabled]="busy() || readOnly()">{{busy() ? 'Guardando…' : 'Guardar registro'}}</button></div></form></section></div>`,
})
export class RecordEditorComponent {
  readonly title = input.required<string>(); readonly fields = input.required<EditorField[]>(); readonly close = output();
  readonly externalError = input('');
  readonly reload=output();
  readonly busy = input(false); readonly readOnly=input(false);
  readonly saved = output<Record<string, string>>(); readonly error = signal('');
  @HostListener('document:keydown.escape') escape() { if(!this.busy())this.close.emit(); }
  submit(form: HTMLFormElement) {
    if(this.busy() || this.readOnly())return;
    const values: Record<string, string> = {};
    new FormData(form).forEach((v, k) => values[k] = String(v).trim());
    if (this.fields().some(f => f.required && !values[f.key]) || (values['reason']?.length ?? 0) < 8) { this.error.set('Completa los campos obligatorios y un motivo de al menos 8 caracteres.'); return; }
    this.saved.emit(values);
  }
}
