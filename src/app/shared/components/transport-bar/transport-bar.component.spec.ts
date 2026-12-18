import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';

import { TransportBarComponent } from './transport-bar.component';

/**
 * Componente presentacional: no inyecta nada. Se alimenta por inputs (via
 * setInput) y se verifica por sus outputs y sus signals derivadas. Zoneless,
 * sin fakeAsync.
 */
describe('TransportBarComponent', () => {
  let fixture: ComponentFixture<TransportBarComponent>;
  let component: TransportBarComponent;

  const seekEvent = (value: number): Event =>
    new CustomEvent('ionKnobMoveEnd', { detail: { value } });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TransportBarComponent],
      providers: [provideZonelessChangeDetection()]
    }).compileComponents();

    fixture = TestBed.createComponent(TransportBarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('valores por defecto', () => {
    it('no se cae sin inputs y da neutros', () => {
      expect(component.isPlaying()).toBeFalse();
      expect(component.displayPosition()).toBe(0);
      // Sin duracion no se puede situar el tirador: seek bloqueado.
      expect(component.seekDisabled()).toBeTrue();
    });
  });

  describe('refleja los inputs', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('isPlaying', true);
      fixture.componentRef.setInput('position', 65);
      fixture.componentRef.setInput('duration', 200);
      fixture.detectChanges();
    });

    it('expone posicion y estado de reproduccion', () => {
      expect(component.isPlaying()).toBeTrue();
      expect(component.displayPosition()).toBe(65);
    });

    it('habilita el seek cuando hay duracion', () => {
      expect(component.seekDisabled()).toBeFalse();
    });
  });

  describe('seekDisabled', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('duration', 200);
      fixture.detectChanges();
    });

    it('se bloquea mientras carga', () => {
      fixture.componentRef.setInput('isLoading', true);
      fixture.detectChanges();

      expect(component.seekDisabled()).toBeTrue();
    });

    it('se bloquea si la pista no admite seek', () => {
      fixture.componentRef.setInput('canSeek', false);
      fixture.detectChanges();

      expect(component.seekDisabled()).toBeTrue();
    });

    it('se bloquea si la duracion es desconocida', () => {
      fixture.componentRef.setInput('duration', 0);
      fixture.detectChanges();

      expect(component.seekDisabled()).toBeTrue();
    });
  });

  describe('arrastrar la barra de progreso', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('position', 30);
      fixture.componentRef.setInput('duration', 200);
      fixture.detectChanges();
    });

    it('congela la posicion mientras se arrastra', () => {
      // Sin congelar, cada actualizacion de `position` devolveria el tirador a
      // la reproduccion real y no se podria soltar donde uno quiere.
      component.onSeekStart();
      fixture.componentRef.setInput('position', 55);
      fixture.detectChanges();

      expect(component.displayPosition()).toBe(30);
    });

    it('vuelve a seguir a la reproduccion al soltar', () => {
      component.onSeekStart();
      component.onSeekEnd(seekEvent(70));
      fixture.componentRef.setInput('position', 70);
      fixture.detectChanges();

      expect(component.displayPosition()).toBe(70);
    });

    it('emite la posicion elegida en segundos', () => {
      let emitted: number | undefined;
      component.seek.subscribe(v => (emitted = v));

      component.onSeekEnd(seekEvent(70));

      expect(emitted).toBe(70);
    });
  });

  describe('botones de transporte', () => {
    it('cada boton emite su output', () => {
      const calls: string[] = [];
      component.playPause.subscribe(() => calls.push('playPause'));
      component.previous.subscribe(() => calls.push('previous'));
      component.next.subscribe(() => calls.push('next'));

      component.onPlayPause();
      component.onPrevious();
      component.onNext();

      expect(calls).toEqual(['playPause', 'previous', 'next']);
    });
  });
});
