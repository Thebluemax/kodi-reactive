import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';

import { environment } from 'src/environments/environment';
import { ListenBrainzConfigService } from './listenbrainz-config.service';

const STORAGE_KEY = 'listenbrainz-username';

describe('ListenBrainzConfigService', () => {
  function create(): ListenBrainzConfigService {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()]
    });
    return TestBed.inject(ListenBrainzConfigService);
  }

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
  });

  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    TestBed.resetTestingModule();
  });

  it('arranca vacio cuando no hay nada guardado', () => {
    expect(create().username()).toBe('');
  });

  it('carga el valor persistido al construirse', () => {
    localStorage.setItem(STORAGE_KEY, 'alice');

    expect(create().username()).toBe('alice');
  });

  it('guarda y persiste el username (recortado)', () => {
    const service = create();
    service.setUsername('  bob  ');

    expect(service.username()).toBe('bob');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('bob');
  });

  it('guardar vacio equivale a borrar', () => {
    const service = create();
    service.setUsername('bob');
    service.setUsername('   ');

    expect(service.username()).toBe('');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('borra el valor persistido', () => {
    const service = create();
    service.setUsername('bob');
    service.clearUsername();

    expect(service.username()).toBe('');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('baseUrl es el valor del entorno (API directa, sin proxy)', () => {
    expect(create().baseUrl()).toBe(environment.listenBrainzApiUrl);
  });
});
