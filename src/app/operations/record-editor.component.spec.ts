import { TestBed } from '@angular/core/testing';
import { RecordEditorComponent } from './record-editor.component';
describe('Prototype editor selected references', () => {
  it('preserves a non-first selection when editing, and submits the chosen reference', async () => {
    await TestBed.configureTestingModule({imports:[RecordEditorComponent]}).compileComponents();
    const fixture = TestBed.createComponent(RecordEditorComponent);
    fixture.componentRef.setInput('title','Referencia de versión');
    fixture.componentRef.setInput('fields',[{key:'supersedesId',label:'Versión anterior',type:'select',value:'previous',options:[{value:'',label:'Independiente'},{value:'previous',label:'Versión 1'}]}]);
    fixture.detectChanges(); await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('select')!.value).toBe('previous');
    element.querySelector('textarea')!.value = 'Nueva versión de prueba';
    const saved = vi.fn(); fixture.componentInstance.saved.subscribe(saved);
    fixture.componentInstance.submit(element.querySelector('form')!);
    expect(saved).toHaveBeenCalledWith({supersedesId:'previous',reason:'Nueva versión de prueba'});
    fixture.destroy();
  });
});
