import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';

import { SoundComponent } from './sound.component';

describe('SoundComponent', () => {
  let fixture: ComponentFixture<SoundComponent>;
  let component: SoundComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SoundComponent],
      providers: [
        provideZonelessChangeDetection()
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SoundComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function setInputs(volume: number, isMute = false, max = 100): void {
    fixture.componentRef.setInput('volume', volume);
    fixture.componentRef.setInput('isMute', isMute);
    fixture.componentRef.setInput('max', max);
    fixture.detectChanges();
  }

  describe('icono', () => {
    it('el silencio manda sobre el nivel', () => {
      // Silenciado con el volumen alto sigue siendo silencio: mostrar el icono
      // de volumen alto diria lo contrario de lo que pasa.
      setInputs(80, true);

      expect(component.volumeIcon()).toBe('volume-mute-outline');
    });

    it('distingue el cero del volumen bajo', () => {
      setInputs(0);
      const atZero = component.volumeIcon();

      setInputs(20);

      expect(atZero).toBe('volume-off');
      expect(component.volumeIcon()).toBe('volume-low');
    });

    it('cambia a alto a partir de la mitad', () => {
      setInputs(49);
      const below = component.volumeIcon();

      setInputs(50);

      expect(below).toBe('volume-low');
      expect(component.volumeIcon()).toBe('volume-high');
    });
  });

  it('emite el volumen que llega del deslizador', () => {
    let emitted = -1;
    component.volumeChange.subscribe(value => (emitted = value));

    component.setVolume(new CustomEvent('ionChange', { detail: { value: 65 } }));

    expect(emitted).toBe(65);
  });

  it('silenciar emite al contenedor', () => {
    let muted = false;
    component.muteToggle.subscribe(() => (muted = true));

    component.muteVolume();

    expect(muted).toBeTrue();
  });

  it('el icono respeta la escala local (0-1)', () => {
    // Con max=1 la mitad es 0.5: por debajo es bajo, a partir de ahi alto.
    setInputs(0.3, false, 1);
    const below = component.volumeIcon();

    setInputs(0.5, false, 1);

    expect(below).toBe('volume-low');
    expect(component.volumeIcon()).toBe('volume-high');
  });

  it('muestra el volumen como porcentaje sea cual sea la escala', () => {
    setInputs(0.65, false, 1);

    expect(component.volumePercent()).toBe(65);
  });

  describe('desplegable', () => {
    it('parte cerrado', () => {
      expect(component.isOpen()).toBeFalse();
    });

    it('se abre y se cierra con el mismo gesto', () => {
      component.togglePopup();
      const afterOpen = component.isOpen();

      component.togglePopup();

      expect(afterOpen).toBeTrue();
      expect(component.isOpen()).toBeFalse();
    });

    it('se coloca respecto al botón que lo abre', () => {
      // Va posicionado a mano porque flota sobre la barra: sin recalcularlo
      // aparecería donde estuvo la última vez.
      component.togglePopup();

      expect(component.popupPosition().bottom).toBeGreaterThan(0);
    });
  });
});
