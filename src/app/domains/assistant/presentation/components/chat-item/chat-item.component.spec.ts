import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToolResultFactory } from '../../../domain/entities/tool-result.entity';
import { AssistantItem, ChatItem, ToolItem } from '../../chat-items';
import { ChatItemComponent } from './chat-item.component';

describe('ChatItemComponent', () => {
  let fixture: ComponentFixture<ChatItemComponent>;

  function render(item: ChatItem): HTMLElement {
    fixture = TestBed.createComponent(ChatItemComponent);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [ChatItemComponent],
      providers: [provideZonelessChangeDetection()]
    })
  );

  const assistant = (extra: Partial<AssistantItem> = {}): AssistantItem => ({
    kind: 'assistant',
    key: 'm1',
    text: 'Hola',
    thinking: '',
    streaming: false,
    ...extra
  });

  const call = { id: 'c1', name: 'kodi_list_songs', arguments: { artistid: 7 } };
  const tool = (extra: Partial<ToolItem> = {}): ToolItem => ({
    kind: 'tool',
    key: 'c1',
    call,
    result: null,
    awaitingApproval: false,
    ...extra
  });

  it('pinta el mensaje del usuario', () => {
    const el = render({ kind: 'user', key: 'm0', text: 'pon música' });

    expect(el.querySelector('.chat-item--user')?.textContent).toContain('pon música');
  });

  it('pinta la respuesta del modelo', () => {
    const el = render(assistant());

    expect(el.querySelector('.chat-item--assistant')?.textContent).toContain('Hola');
    expect(el.querySelector('.chat-item__typing')).toBeNull();
  });

  it('el razonamiento va plegado y separado de la respuesta', () => {
    const el = render(assistant({ thinking: 'Primero busco al artista' }));

    const thinking = el.querySelector('details.chat-item__thinking') as HTMLDetailsElement;

    expect(thinking.open).toBeFalse();
    expect(thinking.textContent).toContain('Primero busco al artista');
    expect(el.querySelector('.chat-item__bubble')?.textContent).not.toContain('Primero busco');
  });

  it('sin razonamiento no hay desplegable', () => {
    expect(render(assistant()).querySelector('details')).toBeNull();
  });

  it('mientras genera muestra el indicador', () => {
    expect(render(assistant({ streaming: true })).querySelector('.chat-item__typing')).not.toBeNull();
  });

  describe('ejecución de una tool', () => {
    it('muestra su nombre y sus argumentos, en curso mientras no hay resultado', () => {
      const el = render(tool());

      expect(el.querySelector('.chat-item__tool-name')?.textContent).toBe('kodi_list_songs');
      expect(el.querySelector('pre')?.textContent).toContain('"artistid": 7');
      expect(el.querySelector('.chat-item__tool-state')?.textContent).toContain('Ejecutando');
      expect(el.querySelector('.chat-item--tool')?.getAttribute('data-state')).toBe('running');
    });

    it('con resultado correcto lo muestra y la marca como hecha', () => {
      const result = ToolResultFactory.executed(call, { content: '{"songs":[1,2]}', isError: false });

      const el = render(tool({ result }));

      expect(el.querySelector('.chat-item__tool-state')?.textContent).toContain('Hecho');
      expect(el.textContent).toContain('{"songs":[1,2]}');
      expect(el.querySelector('.chat-item--tool')?.getAttribute('data-state')).toBe('ok');
    });

    it('un error de la tool se marca como fallo y se ve el resultado', () => {
      const result = ToolResultFactory.executed(call, { content: 'artistid no existe', isError: true });

      const el = render(tool({ result }));

      expect(el.querySelector('.chat-item__tool-state')?.textContent).toContain('Ha fallado');
      expect(el.textContent).toContain('artistid no existe');
    });

    it('indica cuándo el resultado se ha recortado', () => {
      const result = ToolResultFactory.executed(call, { content: 'x'.repeat(10000), isError: false });

      expect(render(tool({ result })).textContent).toContain('recortado');
    });

    it('una acción rechazada o no disponible se distingue', () => {
      expect(
        render(tool({ result: ToolResultFactory.rejected(call) })).querySelector('.chat-item__tool-state')
          ?.textContent
      ).toContain('Rechazada');

      expect(
        render(tool({ result: ToolResultFactory.unavailable(call) })).querySelector('.chat-item__tool-state')
          ?.textContent
      ).toContain('No disponible');
    });

    it('una llamada que espera confirmación lo dice', () => {
      const el = render(tool({ awaitingApproval: true }));

      expect(el.querySelector('.chat-item__tool-state')?.textContent).toContain('Esperando confirmación');
      expect(el.querySelector('.chat-item--tool')?.getAttribute('data-state')).toBe('awaiting');
    });

    it('sin argumentos no pinta el desplegable de argumentos', () => {
      const el = render(tool({ call: { id: 'c1', name: 'kodi_play_pause', arguments: {} } }));

      expect(el.querySelector('details')).toBeNull();
    });
  });
});
