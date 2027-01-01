import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { parsePlaceCoordinates, MapComponent } from './map.component';

describe('parsePlaceCoordinates', () => {
  it('parses valid latitude and longitude pairs', () => {
    expect(parsePlaceCoordinates('  -12.04, -77.03 ')).toEqual([-12.04, -77.03]);
  });

  describe('MapComponent', () => {
    it('passes valid place coordinates, names and colors to the map', () => {
      const fixture = TestBed.createComponent(MapComponent);
      fixture.componentRef.setInput('places', [
        { id: 'p1', name: 'Lima', coordinates: '-12.04, -77.03', color: '#ff0000' },
        { id: 'p2', name: 'Invalid', coordinates: '91, 0', color: '#000000' },
      ]);

      expect(fixture.componentInstance.markers()).toEqual([
        { id: 'p1', lat: -12.04, lng: -77.03, title: 'Lima', color: '#ff0000' },
      ]);
      expect(fixture.componentInstance.initialCoords()).toEqual([-12.04, -77.03]);
      fixture.destroy();
    });
  });

  it('rejects malformed, non-finite, and out-of-range coordinates', () => {
    expect(parsePlaceCoordinates(undefined)).toBeNull();
    expect(parsePlaceCoordinates('12; 45')).toBeNull();
    expect(parsePlaceCoordinates('91, 0')).toBeNull();
    expect(parsePlaceCoordinates('0, 181')).toBeNull();
  });
});
