import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';

import { environment } from 'src/environments/environment';
import { ListenBrainzConfigService } from './listenbrainz-config.service';

const STORAGE_KEY = 'listenbrainz-username';
const PROXY_KEY = 'listenbrainz-proxy-url';

describe('ListenBrainzConfigService', () => {
  function create(): ListenBrainzConfigService {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()]
    });
    return TestBed.inject(ListenBrainzConfigService);
  }

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PROXY_KEY);
  });

  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(PROXY_KEY);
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

  describe('baseUrl / proxy', () => {
    it('sin proxy usa el valor del entorno', () => {
      expect(create().baseUrl()).toBe(environment.listenBrainzApiUrl);
    });

    it('con proxy cuelga /1 de la URL configurada (sin barra final doble)', () => {
      const service = create();
      service.setProxyUrl('https://mi-proxy.example/lb/');

      expect(service.proxyUrl()).toBe('https://mi-proxy.example/lb/');
      expect(service.baseUrl()).toBe('https://mi-proxy.example/lb/1');
      expect(localStorage.getItem(PROXY_KEY)).toBe('https://mi-proxy.example/lb/');
    });

    it('borrar el proxy vuelve a la conexión directa', () => {
      const service = create();
      service.setProxyUrl('https://mi-proxy.example');
      service.clearProxyUrl();

      expect(service.proxyUrl()).toBe('');
      expect(service.baseUrl()).toBe(environment.listenBrainzApiUrl);
      expect(localStorage.getItem(PROXY_KEY)).toBeNull();
    });
  });
});
