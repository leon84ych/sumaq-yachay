import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { ECharts } from 'echarts/core';
import type { PlaceRecord } from '../../../places/model/places-model';
import type { EventRecord } from '../../model/event-model';
import { buildTimelineOption, timelineLanes, timelineLayout } from './book-event-timeline.option';

const ROW_HEIGHT = 96;
const AXES_HEIGHT = 136;
const MIN_HEIGHT = 320;
const ZOOM_STEP = 1.25;

/** Read-only chart of the events over time (x) and the places where they happen (y). */
@Component({
  selector: 'app-book-event-timeline',
  imports: [TranslocoPipe],
  templateUrl: './book-event-timeline.component.html',
  styleUrl: './book-event-timeline.component.css',
})
export class BookEventTimelineComponent {
  readonly events = input.required<readonly EventRecord[]>();
  readonly places = input<readonly PlaceRecord[]>([]);
  /** Whether events are ordered by start date; otherwise one after another. */
  readonly orderedByDate = input(false);
  readonly bookTitle = input('');
  readonly bookAuthor = input('');
  readonly eventSelected = output<string>();
  readonly placeSelected = output<string>();

  readonly loadFailed = signal(false);
  readonly height = computed(() => {
    const { rows } = timelineLayout(this.events(), this.orderedByDate());
    return Math.max(MIN_HEIGHT, rows.length * ROW_HEIGHT + AXES_HEIGHT);
  });
  /** Places of the shown events, listed for keyboard and screen reader users. */
  readonly shownPlaces = computed(() => {
    const byId = new Map(this.places().map((place) => [place.id, place]));
    return timelineLanes(this.events()).flatMap((lane) => byId.get(lane) ?? []);
  });

  private readonly transloco = inject(TranslocoService);
  private readonly container = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly chart = signal<ECharts | null>(null);
  private echarts: typeof import('./book-event-timeline.echarts') | null = null;
  private destroyed = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.chart()?.dispose();
    });
    afterNextRender(() => void this.createChart(destroyRef));
    effect(() => {
      const chart = this.chart();
      this.events();
      this.places();
      this.orderedByDate();
      this.bookTitle();
      this.bookAuthor();
      if (chart) untracked(() => this.draw(chart));
    });
  }

  zoomIn(): void {
    this.zoomBy(ZOOM_STEP);
  }

  zoomOut(): void {
    this.zoomBy(1 / ZOOM_STEP);
  }

  /** Restores the initial zoom and position. */
  fit(): void {
    const chart = this.chart();
    if (chart) this.draw(chart);
  }

  /** Downloads the timeline as currently shown, without the zoom slider. */
  exportImage(type: 'png' | 'jpeg'): void {
    const chart = this.chart();
    if (!chart) return;
    const container = this.container().nativeElement;
    const link = container.ownerDocument.createElement('a');
    link.href = chart.getDataURL({
      type,
      pixelRatio: 2,
      backgroundColor:
        getComputedStyle(container).getPropertyValue('--surface').trim() || '#ffffff',
      excludeComponents: ['dataZoom'],
    });
    const extension = type === 'png' ? 'png' : 'jpg';
    link.download = `${this.bookTitle().trim() || 'book'} - timeline.${extension}`;
    link.click();
  }

  /** Narrows or widens the shown stretch of time around its middle. */
  private zoomBy(factor: number): void {
    const chart = this.chart();
    if (!chart) return;
    const [zoom] = (chart.getOption() as { dataZoom: Record<string, number>[] }).dataZoom;
    if (this.orderedByDate()) {
      const middle = (zoom['start'] + zoom['end']) / 2;
      const half = Math.min((zoom['end'] - zoom['start']) / factor, 100) / 2;
      const start = Math.min(Math.max(middle - half, 0), 100 - half * 2);
      chart.dispatchAction({ type: 'dataZoom', start, end: start + half * 2 });
      return;
    }
    // Whole columns, so that every step changes what is shown.
    const total = new Set(this.events().map((event) => event.eventOrder)).size;
    const shown = zoom['endValue'] - zoom['startValue'] + 1;
    const wanted = factor > 1 ? Math.floor(shown / factor) : Math.ceil(shown / factor);
    const count = Math.min(Math.max(wanted, 1), total);
    const middle = (zoom['startValue'] + zoom['endValue']) / 2;
    const startValue = Math.min(Math.max(Math.round(middle - (count - 1) / 2), 0), total - count);
    chart.dispatchAction({ type: 'dataZoom', startValue, endValue: startValue + count - 1 });
  }

  onChartClick(event: {
    componentType?: string;
    dataType?: string;
    data?: unknown;
    value?: unknown;
  }): void {
    if (event.componentType === 'yAxis') {
      // Events without a place have a row but no card to show.
      const place = this.places().find(({ id }) => id === event.value);
      if (place) this.placeSelected.emit(place.id);
    } else if (event.dataType === 'node') {
      this.eventSelected.emit((event.data as { id: string }).id);
    }
  }

  private async createChart(destroyRef: DestroyRef): Promise<void> {
    const container = this.container().nativeElement;
    try {
      const echarts = await import('./book-event-timeline.echarts');
      if (this.destroyed) return;
      this.echarts = echarts;
      const chart = echarts.init(container);
      chart.on('click', (event) => this.onChartClick(event));
      this.observeContainer(chart, container, destroyRef);
      this.chart.set(chart);
    } catch {
      this.loadFailed.set(true);
    }
  }

  private observeContainer(chart: ECharts, container: HTMLElement, destroyRef: DestroyRef): void {
    // The canvas cannot use CSS variables, so restyle when the theme changes.
    const theme = new MutationObserver(() => this.draw(chart));
    theme.observe(container.ownerDocument.documentElement, { attributeFilter: ['data-theme'] });
    destroyRef.onDestroy(() => theme.disconnect());

    if (typeof ResizeObserver === 'undefined') return;
    const size = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = container;
      if (clientWidth === chart.getWidth() && clientHeight === chart.getHeight()) return;
      chart.resize();
      this.draw(chart);
    });
    size.observe(container);
    destroyRef.onDestroy(() => size.disconnect());
  }

  private draw(chart: ECharts): void {
    const container = this.container().nativeElement;
    const css = getComputedStyle(container);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const reducedMotion = container.ownerDocument.defaultView?.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    // The height follows the number of places.
    container.style.height = `${this.height()}px`;
    chart.resize();
    chart.setOption(
      buildTimelineOption(
        {
          events: this.events(),
          places: this.places(),
          orderedByDate: this.orderedByDate(),
          bookTitle: this.bookTitle(),
          bookAuthor: this.bookAuthor(),
        },
        {
          text: token('--text', '#22313a'),
          muted: token('--text-muted', '#627684'),
          surface: token('--surface', '#ffffff'),
          border: token('--border', '#d7e0e5'),
          primary: token('--primary', '#1f6f8b'),
        },
        {
          width: container.clientWidth,
          animation: !reducedMotion,
          noPlaceLabel: this.transloco.translate('DOMAINS.BOOK_EVENTS.NO_PLACE'),
          encodeHtml: this.echarts!.encodeHtml,
        },
      ),
      true,
    );
  }
}
