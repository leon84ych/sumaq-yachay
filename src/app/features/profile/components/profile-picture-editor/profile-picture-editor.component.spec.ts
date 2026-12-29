import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { describe, expect, it, vi } from 'vitest';
import { ImageCrop } from '../../../../shared/image/image-processing.service';
import { ProfilePictureEditorComponent } from './profile-picture-editor.component';

describe('ProfilePictureEditorComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [
        ProfilePictureEditorComponent,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProfilePictureEditorComponent);
    fixture.componentRef.setInput('source', 'blob:source');
    fixture.componentRef.setInput('width', 800);
    fixture.componentRef.setInput('height', 600);
    fixture.componentRef.setInput('crop', { x: 100, y: 50, width: 300, height: 300 });
    fixture.componentRef.setInput('busy', false);
    const changes: ImageCrop[] = [];
    fixture.componentInstance.cropChange.subscribe((crop) => {
      changes.push(crop);
      fixture.componentRef.setInput('crop', crop);
    });
    fixture.detectChanges();
    const image: HTMLElement = fixture.nativeElement.querySelector('.crop-image');
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 150));
    return { fixture, changes };
  }

  function pointer(element: HTMLElement, type: string, x: number, y: number): void {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
    Object.defineProperty(event, 'pointerId', { value: 1 });
    element.dispatchEvent(event);
  }

  it('moves the square with the pointer and keeps it inside the image', async () => {
    const { fixture, changes } = await setup();
    const square: HTMLElement = fixture.nativeElement.querySelector('.crop-outline');
    const capture = vi.fn();
    Object.defineProperty(square, 'setPointerCapture', { value: capture });
    pointer(square, 'pointerdown', 50, 50);
    pointer(square, 'pointermove', 70, 60);
    expect(changes.at(-1)).toEqual({ x: 180, y: 90, width: 300, height: 300 });
    pointer(square, 'pointermove', 500, 500);
    expect(changes.at(-1)).toEqual({ x: 500, y: 300, width: 300, height: 300 });
    pointer(square, 'pointerup', 500, 500);
    pointer(square, 'pointermove', 40, 40);
    expect(changes).toHaveLength(2);
    expect(capture).toHaveBeenCalledWith(1);
    expect(fixture.nativeElement.querySelector('input[type="range"]')).toBeNull();
  });

  it.each([
    ['nw', -25, -25, { x: 50, y: 0, width: 350, height: 350 }],
    ['ne', 25, -25, { x: 100, y: 0, width: 350, height: 350 }],
    ['sw', -25, 25, { x: 0, y: 50, width: 400, height: 400 }],
    ['se', 25, 25, { x: 100, y: 50, width: 400, height: 400 }],
  ])('resizes from the %s corner while keeping the square in bounds', async (corner, dx, dy, expected) => {
    const { fixture, changes } = await setup();
    const handle: HTMLButtonElement = fixture.nativeElement.querySelector(`.crop-handle--${corner}`);
    Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn() });
    pointer(handle, 'pointerdown', 100, 100);
    pointer(handle, 'pointermove', 100 + dx, 100 + dy);
    expect(changes.at(-1)).toEqual(expected);
  });

  it('supports moving and resizing with arrow keys without bubbling resize into move', async () => {
    const { fixture, changes } = await setup();
    const square: HTMLElement = fixture.nativeElement.querySelector('.crop-outline');
    const handle: HTMLButtonElement = fixture.nativeElement.querySelector('.crop-handle--se');
    square.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    fixture.detectChanges();
    expect(changes.at(-1)).toEqual({ x: 110, y: 50, width: 300, height: 300 });
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }));
    fixture.detectChanges();
    expect(changes.at(-1)).toEqual({ x: 110, y: 50, width: 290, height: 290 });
    expect(changes).toHaveLength(2);
  });
});
