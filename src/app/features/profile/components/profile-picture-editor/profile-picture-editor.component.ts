import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ImageCrop } from '../../../../shared/image/image-processing.service';

type CropCorner = 'nw' | 'ne' | 'sw' | 'se';

interface CropDrag {
  pointerId: number;
  startX: number;
  startY: number;
  scaleX: number;
  scaleY: number;
  initial: ImageCrop;
  corner?: CropCorner;
}

@Component({
  selector: 'app-profile-picture-editor',
  imports: [TranslocoPipe],
  templateUrl: './profile-picture-editor.component.html',
  styleUrl: './profile-picture-editor.component.css',
})
export class ProfilePictureEditorComponent {
  readonly source = input.required<string>();
  readonly width = input.required<number>();
  readonly height = input.required<number>();
  readonly crop = input.required<ImageCrop>();
  readonly busy = input.required<boolean>();
  readonly cropChange = output<ImageCrop>();
  readonly upload = output<void>();
  readonly cancel = output<void>();

  readonly isSmall = computed(() => this.crop().width < 512);
  private drag: CropDrag | null = null;

  startDrag(event: PointerEvent, image: HTMLElement, corner?: CropCorner): void {
    if (this.busy() || event.button !== 0) return;
    const bounds = image.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget as HTMLElement;
    target.focus({ preventScroll: true });
    target.setPointerCapture(event.pointerId);
    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scaleX: this.width() / bounds.width,
      scaleY: this.height() / bounds.height,
      initial: this.crop(),
      corner,
    };
  }

  moveDrag(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId || this.busy()) return;
    const dx = Math.round((event.clientX - drag.startX) * drag.scaleX);
    const dy = Math.round((event.clientY - drag.startY) * drag.scaleY);
    this.cropChange.emit(
      drag.corner
        ? this.resize(drag.initial, drag.corner, dx, dy)
        : this.move(drag.initial, dx, dy),
    );
  }

  endDrag(event: PointerEvent): void {
    if (this.drag?.pointerId === event.pointerId) this.drag = null;
  }

  onKeydown(event: KeyboardEvent, corner?: CropCorner): void {
    if (this.busy()) return;
    const step = event.shiftKey ? 10 : 1;
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    event.stopPropagation();
    this.cropChange.emit(corner ? this.resize(this.crop(), corner, dx, dy) : this.move(this.crop(), dx, dy));
  }

  private move(crop: ImageCrop, dx: number, dy: number): ImageCrop {
    return {
      ...crop,
      x: Math.max(0, Math.min(this.width() - crop.width, crop.x + dx)),
      y: Math.max(0, Math.min(this.height() - crop.height, crop.y + dy)),
    };
  }

  private resize(crop: ImageCrop, corner: CropCorner, dx: number, dy: number): ImageCrop {
    const west = corner.endsWith('w');
    const north = corner.startsWith('n');
    const horizontal = west ? -dx : dx;
    const vertical = north ? -dy : dy;
    const delta = Math.abs(horizontal) >= Math.abs(vertical) ? horizontal : vertical;
    const maxWidth = west ? crop.x + crop.width : this.width() - crop.x;
    const maxHeight = north ? crop.y + crop.height : this.height() - crop.y;
    const size = Math.max(1, Math.min(maxWidth, maxHeight, crop.width + delta));
    return {
      x: west ? crop.x + crop.width - size : crop.x,
      y: north ? crop.y + crop.height - size : crop.y,
      width: size,
      height: size,
    };
  }
}
