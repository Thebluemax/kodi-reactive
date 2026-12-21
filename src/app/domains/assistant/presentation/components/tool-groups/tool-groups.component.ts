// ==========================================================================
// PRESENTATION - Tool Groups
// ==========================================================================
// Los grupos de tools que se ofrecen al modelo. Los que piden confirmación
// antes de actuar se señalan. Solo pinta: no conoce la facade.
// ==========================================================================

import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonItem, IonLabel, IonList, IonToggle } from '@ionic/angular/standalone';

import { isSensitiveGroup } from '../../../domain/rules/sensitive-tools';
import { TOOL_GROUPS, ToolGroupId } from '../../../domain/rules/tool-groups';

@Component({
  selector: 'app-tool-groups',
  standalone: true,
  imports: [IonList, IonItem, IonLabel, IonToggle],
  templateUrl: './tool-groups.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToolGroupsComponent {
  readonly active = input.required<readonly ToolGroupId[]>();

  readonly groupToggle = output<ToolGroupId>();

  readonly groups = TOOL_GROUPS.map(group => ({
    ...group,
    sensitive: isSensitiveGroup(group.id)
  }));

  isActive(id: ToolGroupId): boolean {
    return this.active().includes(id);
  }

  /**
   * Idempotente: solo emite si el estado pedido difiere del actual, de modo que
   * un `ionChange` provocado por un cambio programático no deshace el cambio.
   */
  onToggle(id: ToolGroupId, event: CustomEvent): void {
    if ((event.detail.checked as boolean) !== this.isActive(id)) {
      this.groupToggle.emit(id);
    }
  }
}
