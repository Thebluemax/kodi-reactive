// ==========================================================================
// PRESENTATION - Bar Chart (Chart.js)
// ==========================================================================
// Grafico de barras reutilizable sobre Chart.js (canvas). Imperativo, encaja
// con zoneless: se (re)dibuja en un effect cuando cambian los datos. Solo se
// registran los componentes de Chart.js que se usan, para no inflar el bundle.
// ==========================================================================

import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  input,
  viewChild
} from '@angular/core';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  LinearScale,
  Tooltip
} from 'chart.js';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

const ROW_HEIGHT = 30;

@Component({
  selector: 'app-bar-chart',
  standalone: true,
  template: `
    <div class="chart-wrap" [style.height.px]="heightPx()">
      <canvas #canvas role="img" [attr.aria-label]="aria()"></canvas>
    </div>
  `,
  styles: [
    `
      .chart-wrap {
        position: relative;
        width: 100%;
      }
      canvas {
        width: 100% !important;
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BarChartComponent implements OnDestroy {
  readonly labels = input.required<string[]>();
  readonly values = input.required<number[]>();
  /** Barras horizontales (tops) o verticales (actividad). */
  readonly horizontal = input<boolean>(true);
  readonly aria = input<string>('');

  private readonly canvasRef =
    viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart<'bar'>;

  readonly heightPx = computed(() =>
    this.horizontal() ? Math.max(120, this.labels().length * ROW_HEIGHT + 24) : 220
  );

  constructor() {
    effect(() => {
      const canvas = this.canvasRef().nativeElement;
      const labels = this.labels();
      const values = this.values();
      const horizontal = this.horizontal();
      this.render(canvas, labels, values, horizontal);
    });
  }

  private cssVar(name: string, fallback: string): string {
    const value = getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
    return value || fallback;
  }

  private render(
    canvas: HTMLCanvasElement,
    labels: string[],
    values: number[],
    horizontal: boolean
  ): void {
    const primary = this.cssVar('--ion-color-primary', '#3880ff');
    const text = this.cssVar('--ion-text-color', '#1f1f1f');
    const grid = this.cssVar('--ion-color-step-150', 'rgba(128, 128, 128, 0.15)');

    this.chart?.destroy();

    const config: ChartConfiguration<'bar'> = {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: primary,
            hoverBackgroundColor: primary,
            borderRadius: 4,
            maxBarThickness: 26
          }
        ]
      },
      options: {
        indexAxis: horizontal ? 'y' : 'x',
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 350 },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => ` ${ctx.parsed[horizontal ? 'x' : 'y']} escuchas`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: text, precision: 0 },
            grid: { color: grid, display: horizontal }
          },
          y: {
            ticks: { color: text, autoSkip: false },
            grid: { display: false }
          }
        }
      }
    };

    this.chart = new Chart(canvas, config);
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }
}
