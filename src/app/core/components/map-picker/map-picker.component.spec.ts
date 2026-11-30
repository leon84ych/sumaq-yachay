import { TestBed } from '@angular/core/testing';
import * as L from 'leaflet';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MapPickerComponent } from './map-picker.component';

describe('MapPickerComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders an interactive pin without relying on Leaflet image assets', () => {
    const fixture = TestBed.createComponent(MapPickerComponent);
    fixture.detectChanges();

    const pin = fixture.nativeElement.querySelector('.leaflet-marker-icon');
    expect(pin?.querySelector('svg')).not.toBeNull();
    expect(pin?.querySelector('img')).toBeNull();
    fixture.destroy();
  });

  it('renders and updates colored pins and safely displays location names', () => {
    const fixture = TestBed.createComponent(MapPickerComponent);
    fixture.componentRef.setInput('interactive', false);
    fixture.componentRef.setInput('markers', [
      { lat: 1, lng: 2, title: '<img src=x>', color: '#ff0000' },
      { lat: -12, lng: -77, title: 'Lima', color: '#0000ff' },
      { lat: 91, lng: 0, title: 'Invalid' },
    ]);
    fixture.detectChanges();

    const map = fixture.nativeElement as HTMLElement;
    expect(map.querySelectorAll('.leaflet-marker-icon')).toHaveLength(2);
    expect(map.querySelector('.leaflet-marker-icon span')?.getAttribute('style')).toContain(
      'rgb(255, 0, 0)',
    );
    expect(map.querySelector('.leaflet-tooltip')?.textContent).toBe('<img src=x>');
    expect(map.querySelector('.leaflet-tooltip img')).toBeNull();

    fixture.componentRef.setInput('markers', [
      { lat: 3, lng: 4, title: 'New place', color: '#00ff00' },
    ]);
    fixture.detectChanges();
    expect(map.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1);
    expect(map.querySelector('.leaflet-tooltip')?.textContent).toBe('New place');

    fixture.componentRef.setInput('markers', []);
    fixture.detectChanges();
    expect(map.querySelectorAll('.leaflet-marker-icon')).toHaveLength(0);
    fixture.destroy();
  });

  it('updates the map size when its container changes and disconnects on destroy', () => {
    let notifyResize = () => {};
    const observe = vi.fn();
    const disconnect = vi.fn();
    class TestResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        notifyResize = () => callback([], this);
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
    }
    vi.stubGlobal('ResizeObserver', TestResizeObserver);
    const invalidateSize = vi.spyOn(L.Map.prototype, 'invalidateSize');
    const fixture = TestBed.createComponent(MapPickerComponent);
    fixture.detectChanges();

    expect(observe).toHaveBeenCalledWith(fixture.nativeElement.querySelector('.leaflet-map'));
    invalidateSize.mockClear();
    notifyResize();
    expect(invalidateSize).toHaveBeenCalledWith({ pan: false });
    fixture.destroy();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
