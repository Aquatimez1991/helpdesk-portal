import { Directive, effect, ElementRef, inject, input } from '@angular/core';
@Directive({ selector: '[appOperationDetail]', host: { tabindex: '-1' } })
export class DetailFocusDirective {
  readonly record = input.required<string>({ alias: 'appOperationDetail' });
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  constructor() {
    effect(onCleanup => {
      this.record();
      const frame = requestAnimationFrame(() => {
        this.element.nativeElement.focus({ preventScroll: true });
        this.element.nativeElement.scrollIntoView({ block: 'start', behavior: 'auto' });
      });
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }
}
