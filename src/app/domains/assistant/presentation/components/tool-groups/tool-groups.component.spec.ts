import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { TOOL_GROUPS, ToolGroupId } from '../../../domain/rules/tool-groups';
import { ToolGroupsComponent } from './tool-groups.component';

describe('ToolGroupsComponent', () => {
  let fixture: ComponentFixture<ToolGroupsComponent>;
  let component: ToolGroupsComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToolGroupsComponent],
      providers: [provideZonelessChangeDetection(), provideIonicAngular()]
    }).compileComponents();

    fixture = TestBed.createComponent(ToolGroupsComponent);
    component = fixture.componentInstance;
  });

  function render(active: readonly ToolGroupId[]): HTMLElement {
    fixture.componentRef.setInput('active', active);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const toggle = (checked: boolean): CustomEvent => new CustomEvent('ionChange', { detail: { checked } });

  it('muestra todos los grupos, en su orden', () => {
    const el = render(['playback']);

    const shown = Array.from(el.querySelectorAll('ion-toggle')).map(t => t.getAttribute('data-group'));

    expect(shown).toEqual(TOOL_GROUPS.map(group => group.id));
  });

  it('refleja los grupos activos', () => {
    render(['playback', 'queue']);

    expect(component.isActive('playback')).toBeTrue();
    expect(component.isActive('queue')).toBeTrue();
    expect(component.isActive('maintenance')).toBeFalse();
  });

  it('señala los grupos que piden confirmación', () => {
    const el = render([]);

    const sensitive = el.querySelectorAll('.tool-groups__sensitive').length;

    expect(sensitive).toBe(3);
    expect(component.groups.filter(g => g.sensitive).map(g => g.id)).toEqual([
      'maintenance',
      'listenbrainz-write',
      'other'
    ]);
  });

  it('activar un grupo apagado emite su id', () => {
    render(['playback']);
    const emitted: ToolGroupId[] = [];
    component.groupToggle.subscribe(id => emitted.push(id));

    component.onToggle('kodi-favourites', toggle(true));

    expect(emitted).toEqual(['kodi-favourites']);
  });

  it('desactivar un grupo encendido emite su id', () => {
    render(['playback']);
    const emitted: ToolGroupId[] = [];
    component.groupToggle.subscribe(id => emitted.push(id));

    component.onToggle('playback', toggle(false));

    expect(emitted).toEqual(['playback']);
  });

  it('un cambio que ya coincide con el estado no emite (evita deshacer un cambio programático)', () => {
    render(['playback']);
    const emitted: ToolGroupId[] = [];
    component.groupToggle.subscribe(id => emitted.push(id));

    component.onToggle('playback', toggle(true));
    component.onToggle('library', toggle(false));

    expect(emitted).toEqual([]);
  });
});
