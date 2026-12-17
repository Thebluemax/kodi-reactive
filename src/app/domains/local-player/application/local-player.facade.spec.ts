import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';

import { LocalPlayerFacade } from './local-player.facade';
import { AudioEngine } from './audio-engine';
import { MediaSessionService } from './media-session.service';
import { StreamUrlResolver } from '../domain/repositories/stream-url-resolver.repository';
import { QueueItem } from '../domain/entities/queue-item.entity';
import { TransportStatus } from '../domain/entities/playback-state.entity';

class FakeAudioEngine extends AudioEngine {
  loadedUrls: string[] = [];
  played = 0;
  paused = 0;
  seeked: number | null = null;
  volume: number | null = null;
  canPlayResult = true;

  load(url: string): void {
    this.loadedUrls.push(url);
  }
  play(): void {
    this.played++;
  }
  pause(): void {
    this.paused++;
  }
  seek(seconds: number): void {
    this.seeked = seconds;
  }
  setVolume(volume: number): void {
    this.volume = volume;
  }
  stop(): void {
    /* noop */
  }
  canPlay(): boolean {
    return this.canPlayResult;
  }

  emitPlaying(): void {
    this.onPlaying?.();
  }
  emitEnded(): void {
    this.onEnded?.();
  }
  emitError(message: string): void {
    this.onError?.(message);
  }
}

function item(partial: Partial<QueueItem>): QueueItem {
  return {
    songId: 1,
    title: 'Song',
    album: 'Album',
    artists: ['Artist'],
    duration: 100,
    file: '/music/song.mp3',
    thumbnail: '',
    ...partial
  };
}

describe('LocalPlayerFacade', () => {
  let facade: LocalPlayerFacade;
  let engine: FakeAudioEngine;
  let resolve: jasmine.Spy;

  function setup(resolver?: (file: string) => Observable<string>): void {
    engine = new FakeAudioEngine();
    resolve = jasmine
      .createSpy('resolve')
      .and.callFake(resolver ?? ((file: string) => of(`http://kodi${file}`)));

    const mediaSession: Partial<MediaSessionService> = {
      setMetadata: () => void 0,
      setHandlers: () => void 0,
      setPlaybackState: () => void 0,
      clear: () => void 0
    };

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: AudioEngine, useValue: engine },
        { provide: StreamUrlResolver, useValue: { resolve } },
        { provide: MediaSessionService, useValue: mediaSession }
      ]
    });

    facade = TestBed.inject(LocalPlayerFacade);
  }

  afterEach(() => TestBed.resetTestingModule());

  it('encolar sin nada sonando arranca la primera pista', () => {
    setup();
    facade.enqueue([item({ songId: 1, file: '/a.mp3' }), item({ songId: 2, file: '/b.mp3' })]);

    expect(facade.queue().length).toBe(2);
    expect(facade.state().currentIndex).toBe(0);
    expect(resolve).toHaveBeenCalledWith('/a.mp3');
    expect(engine.loadedUrls).toEqual(['http://kodi/a.mp3']);
    expect(engine.played).toBe(1);
  });

  it('el evento playing pone el estado en Playing', () => {
    setup();
    facade.enqueue([item({})]);
    engine.emitPlaying();

    expect(facade.state().status).toBe(TransportStatus.Playing);
  });

  it('al terminar avanza a la siguiente de la cola', () => {
    setup();
    facade.enqueue([item({ songId: 1, file: '/a.mp3' }), item({ songId: 2, file: '/b.mp3' })]);
    engine.emitEnded();

    expect(facade.state().currentIndex).toBe(1);
    expect(engine.loadedUrls).toEqual(['http://kodi/a.mp3', 'http://kodi/b.mp3']);
  });

  it('al terminar la última pista queda en Idle', () => {
    setup();
    facade.enqueue([item({ file: '/a.mp3' })]);
    engine.emitEnded();

    expect(facade.state().status).toBe(TransportStatus.Idle);
  });

  it('siguiente y anterior navegan la cola', () => {
    setup();
    facade.enqueue([
      item({ songId: 1, file: '/a.mp3' }),
      item({ songId: 2, file: '/b.mp3' }),
      item({ songId: 3, file: '/c.mp3' })
    ]);

    facade.next();

    expect(facade.state().currentIndex).toBe(1);
    facade.previous();

    expect(facade.state().currentIndex).toBe(0);
  });

  it('seek fija la posición y actúa sobre el motor', () => {
    setup();
    facade.enqueue([item({})]);
    facade.seek(42);

    expect(engine.seeked).toBe(42);
    expect(facade.state().position).toBe(42);
  });

  it('el volumen se recorta a [0, 1]', () => {
    setup();
    facade.setVolume(2);

    expect(engine.volume).toBe(1);
    expect(facade.state().volume).toBe(1);
  });

  it('silenciar lleva el motor a 0 y restaura el volumen al reactivar', () => {
    setup();
    facade.setVolume(0.6);

    facade.toggleMute();

    expect(facade.state().isMute).toBeTrue();
    expect(engine.volume).toBe(0);
    // El nivel guardado no se pierde.
    expect(facade.state().volume).toBe(0.6);

    facade.toggleMute();

    expect(facade.state().isMute).toBeFalse();
    expect(engine.volume).toBe(0.6);
  });

  it('mover el volumen mientras está silenciado lo reactiva', () => {
    setup();
    facade.toggleMute();

    expect(facade.state().isMute).toBeTrue();

    facade.setVolume(0.4);

    expect(facade.state().isMute).toBeFalse();
    expect(engine.volume).toBe(0.4);
  });

  it('un error del motor marca error y salta a la siguiente', () => {
    setup();
    facade.enqueue([item({ songId: 1, file: '/a.mp3' }), item({ songId: 2, file: '/b.mp3' })]);
    engine.emitError('Formato no soportado');

    expect(facade.state().currentIndex).toBe(1);
    expect(resolve).toHaveBeenCalledWith('/b.mp3');
  });

  it('precomprueba el códec y no llama a Kodi si el navegador no puede reproducir', () => {
    setup();
    engine.canPlayResult = false;
    facade.enqueue([item({ songId: 1, file: '/a.mp3' })]);

    expect(resolve).not.toHaveBeenCalled();
    expect(facade.state().status).toBe(TransportStatus.Error);
  });

  it('barajar reordena la cola y conserva el índice de la pista que suena', () => {
    setup();
    const tracks = Array.from({ length: 10 }, (_, i) =>
      item({ songId: i + 1, file: `/t${i + 1}.mp3` })
    );
    facade.enqueue(tracks);
    // Suena la primera (index 0) tras encolar.
    const current = facade.currentItem()!;

    expect(current).toBeTruthy();

    facade.shuffle();

    expect(facade.queue().length).toBe(10);
    // Mismo conjunto de pistas, posiblemente otro orden.
    expect(facade.queue().map(t => t.songId).sort((a, b) => a - b)).toEqual(
      tracks.map(t => t.songId)
    );
    // currentIndex sigue apuntando a la pista que sonaba.
    expect(facade.queue()[facade.state().currentIndex]).toBe(current);
  });

  it('barajar con menos de dos pistas no cambia la cola', () => {
    setup();
    facade.enqueue([item({ songId: 1, file: '/a.mp3' })]);
    facade.shuffle();

    expect(facade.queue().length).toBe(1);
    expect(facade.state().currentIndex).toBe(0);
  });

  it('una pista que falla al resolver la URL se marca como error', () => {
    setup((file: string) =>
      file === '/a.mp3' ? throwError(() => new Error('nope')) : of(`http://kodi${file}`)
    );
    facade.enqueue([item({ songId: 1, file: '/a.mp3' }), item({ songId: 2, file: '/b.mp3' })]);

    // Salta a la segunda, que sí resuelve.
    expect(facade.state().currentIndex).toBe(1);
    expect(engine.loadedUrls).toEqual(['http://kodi/b.mp3']);
  });
});
