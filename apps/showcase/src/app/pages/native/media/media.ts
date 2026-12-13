import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, viewChild } from '@angular/core';
import { CoverageTable } from '../../../shell/coverage-table/coverage-table';

@Component({
  selector: 'pr-native-media-page',
  imports: [CoverageTable],
  templateUrl: './media.html',
  styleUrl: './media.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NativeMediaPage {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('chart');

  constructor() {
    // In the browser only: a canvas is drawn by script, so a page rendered ahead of time carries the canvas's fallback text.
    afterNextRender(() => this.draw());
  }

  /** Draws a small bar chart in the page's own colours, so the canvas has something real to show. */
  private draw(): void {
    const el = this.canvas().nativeElement;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    // A canvas can't read a token; the element's own resolved colour can, so draw with that.
    el.style.color = 'var(--pr-color-primary)';
    const bars = [3, 5, 4, 7, 6, 8, 5]; // MOCK DATA: builds per day
    const w = el.width / bars.length;
    ctx.fillStyle = getComputedStyle(el).color;
    bars.forEach((b, i) => ctx.fillRect(i * w + 4, el.height - b * 14, w - 8, b * 14));
  }
}
