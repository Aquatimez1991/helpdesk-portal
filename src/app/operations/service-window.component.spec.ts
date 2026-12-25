import { TestBed } from '@angular/core/testing';
import { ServiceWindowComponent } from './service-window.component';
import { createServiceExamples } from './service.model';
describe('Service window refresh does not certify health',()=>{
  it('only loads a URL after starting, reloads at the selected time, and preserves unknown availability after load',async()=>{
    await TestBed.configureTestingModule({imports:[ServiceWindowComponent]}).compileComponents();
    const fixture=TestBed.createComponent(ServiceWindowComponent);fixture.componentRef.setInput('service',{...createServiceExamples()[0],mode:'url',url:'https://internal.example/'});fixture.componentRef.setInput('now',1000);fixture.componentRef.setInput('visible',true);fixture.detectChanges();await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
    fixture.componentInstance.refresh();fixture.detectChanges();const first=fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    expect(first.src).toBe('https://internal.example/');expect(first.getAttribute('sandbox')).not.toContain('allow-same-origin');
    first.dispatchEvent(new Event('load'));fixture.detectChanges();expect(fixture.nativeElement.textContent).toContain('Sin comprobaciones');
    fixture.componentRef.setInput('service',{...createServiceExamples()[0],mode:'url',url:'https://internal.example/',owner:'Responsable actualizado'});fixture.detectChanges();await fixture.whenStable();expect(fixture.nativeElement.querySelector('iframe')).toBe(first);
    fixture.componentRef.setInput('now',61000);fixture.detectChanges();await fixture.whenStable();expect(fixture.nativeElement.querySelector('iframe')).not.toBe(first);
    fixture.componentInstance.stop();fixture.detectChanges();expect(fixture.nativeElement.querySelector('iframe')).toBeNull();fixture.destroy();
  });
  it('does not request the placeholder URLs in local example mode',async()=>{
    await TestBed.configureTestingModule({imports:[ServiceWindowComponent]}).compileComponents();const fixture=TestBed.createComponent(ServiceWindowComponent);
    fixture.componentRef.setInput('service',createServiceExamples()[0]);fixture.componentRef.setInput('now',1000);fixture.detectChanges();await fixture.whenStable();fixture.componentInstance.refresh();fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();expect(fixture.nativeElement.textContent).toContain('VISTA SINTÉTICA');fixture.destroy();
  });
});
