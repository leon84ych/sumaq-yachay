import { Component, computed, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  MapMarker,
  MapPickerComponent,
} from '../../../../core/components/map-picker/map-picker.component';

/** Anything that can be pinned: a place, or something that happens at one. */
export interface MapLocation {
  id: string;
  name: string;
  coordinates?: string;
  color: string;
}

@Component({
  selector: 'app-domain-map',
  imports: [TranslocoPipe, MapPickerComponent],
  templateUrl: './map.component.html',
  styleUrl: './map.component.css',
})
export class MapComponent {
  readonly places = input.required<MapLocation[]>();
  readonly locationSelected = output<string>();

  readonly markers = computed<MapMarker[]>(() =>
    this.places().flatMap((place) => {
      const coordinates = parsePlaceCoordinates(place.coordinates);
      if (!coordinates) {
        return [];
      }

      const [lat, lng] = coordinates;
      return [{ id: place.id, lat, lng, title: place.name, color: place.color }];
    }),
  );

  readonly initialCoords = computed<[number, number]>(() => {
    const firstMarker = this.markers()[0];
    return firstMarker ? [firstMarker.lat, firstMarker.lng] : [0, 0];
  });
}

export function parsePlaceCoordinates(value: string | undefined): [number, number] | null {
  const match = value?.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
  if (!match) {
    return null;
  }

  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return [latitude, longitude];
}
