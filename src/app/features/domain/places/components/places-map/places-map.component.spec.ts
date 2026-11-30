import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { parsePlaceCoordinates, PlacesMapComponent } from './places-map.component';

describe('parsePlaceCoordinates', () => {
  it('parses valid latitude and longitude pairs', () => {
    expect(parsePlaceCoordinates('  -12.04, -77.03 ')).toEqual([-12.04, -77.03]);
  });

  describe('PlacesMapComponent', () => {
    it('passes valid place coordinates, names and colors to the map', () => {
      const fixture = TestBed.createComponent(PlacesMapComponent);
      fixture.componentRef.setInput('places', [
        { name: 'Lima', coordinates: '-12.04, -77.03', color: '#ff0000' },
        { name: 'Invalid', coordinates: '91, 0', color: '#000000' },
      ]);

      expect(fixture.componentInstance.markers()).toEqual([
        { lat: -12.04, lng: -77.03, title: 'Lima', color: '#ff0000' },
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
