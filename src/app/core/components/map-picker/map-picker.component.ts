import { Component, AfterViewInit, OnDestroy, input, output, effect, ElementRef, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as L from 'leaflet';

export interface MapMarker {
  /** Makes the marker selectable. */
  id?: string;
  lat: number;
  lng: number;
  title: string;
  color?: string;
}

@Component({
  selector: 'app-map-picker',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="map-container-wrapper" [style.height]="height()">
      <div #mapContainer class="leaflet-map"></div>
    </div>
  `,
  styles: [`
    .map-container-wrapper {
      width: 100%;
      height: 300px;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid var(--border);
      margin-top: 0.5rem;
    }
    .leaflet-map {
      width: 100%;
      height: 100%;
      z-index: 1;
    }
    /* Leaflet creates the labels, outside the component's style scope. */
    /* Nearby places can cover each other's labels until zoomed in. */
    ::ng-deep .leaflet-tooltip:hover,
    ::ng-deep .leaflet-tooltip:focus-within {
      z-index: 1;
    }
    ::ng-deep .map-spot-list {
      display: flex;
      flex-direction: column;
      width: max-content;
      max-width: 12rem;
      white-space: normal;
    }
    ::ng-deep .map-spot-entry {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      min-height: 1.5rem;
      padding: 0 0.15rem;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: start;
    }
    ::ng-deep button.map-spot-entry {
      cursor: pointer;
    }
    ::ng-deep button.map-spot-entry:hover {
      text-decoration: underline;
    }
    ::ng-deep button.map-spot-entry:focus-visible {
      outline: 2px solid var(--border-focus);
    }
    ::ng-deep .map-spot-swatch {
      flex: none;
      width: 0.65rem;
      height: 0.65rem;
      border-radius: 50%;
    }
  `]
})
export class MapPickerComponent implements AfterViewInit, OnDestroy {
  // Coordenadas iniciales [lat, lng] (por defecto centro genérico o de la obra)
  readonly initialCoords = input<[number, number]>([0, 0]);
  readonly zoom = input<number>(6);
  readonly height = input<string>('300px');
  
  // Si es true, permite hacer clic para mover un pin y emitir coordenadas
  readonly interactive = input<boolean>(true);
  
  // Lista opcional de marcadores múltiples para visualización global
  readonly markers = input<MapMarker[]>([]);

  // Evento que emite las coordenadas seleccionadas al hacer clic
  readonly coordinatesChange = output<string>();
  readonly markerSelected = output<string>();

  private mapElement = viewChild.required<ElementRef<HTMLElement>>('mapContainer');
  private map?: L.Map;
  private currentMarker?: L.Marker;
  private groupMarkers: L.LayerGroup = L.layerGroup();
  private resizeObserver?: ResizeObserver;
  private invalidateTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Reacciona si cambian las coordenadas iniciales externamente
    effect(() => {
      const coords = this.initialCoords();
      if (this.map && this.interactive() && coords) {
        this.updateMainMarker(coords[0], coords[1]);
      }
    });

    // Re-render markers when the display-mode input changes.
    effect(() => {
      const allMarkers = this.markers();
      if (this.map && allMarkers) {
        this.renderAllMarkers(allMarkers);
      }
    });
  }

  ngAfterViewInit(): void {
    const [lat, lng] = this.initialCoords();
    
    // Inicializar mapa de OpenStreetMap
    this.map = L.map(this.mapElement().nativeElement).setView([lat, lng], this.zoom());

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(this.map);

    this.groupMarkers.addTo(this.map);

    // Si es interactivo, permitir clic para seleccionar ubicación
    if (this.interactive()) {
      this.updateMainMarker(lat, lng);
      this.map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        this.updateMainMarker(lat, lng);
        // Emitir en formato plano "lat, lng" compatible con el campo coordinates de Places
        this.coordinatesChange.emit(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      });
    } else {
      this.renderAllMarkers(this.markers());
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize({ pan: false }));
      this.resizeObserver.observe(this.mapElement().nativeElement);
    }

    // Solución al problema común de renderizado gris en contenedores ocultos/modales
    this.invalidateTimer = setTimeout(() => {
      this.map?.invalidateSize();
    }, 150);
  }

  private updateMainMarker(lat: number, lng: number): void {
    if (!this.map) return;
    
    if (this.currentMarker) {
      this.currentMarker.setLatLng([lat, lng]);
    } else {
      this.currentMarker = L.marker([lat, lng], {
        draggable: this.interactive(),
        icon: this.createPinIcon(),
      }).addTo(this.map);
      
      if (this.interactive()) {
        this.currentMarker.on('dragend', (event) => {
          const marker = event.target;
          const position = marker.getLatLng();
          this.coordinatesChange.emit(`${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}`);
        });
      }
    }
    this.map.setView([lat, lng], this.map.getZoom());
  }

  private renderAllMarkers(items: MapMarker[]): void {
    this.groupMarkers.clearLayers();

    const validItems = items.filter(
      (item) =>
        Number.isFinite(item.lat) &&
        Number.isFinite(item.lng) &&
        item.lat >= -90 &&
        item.lat <= 90 &&
        item.lng >= -180 &&
        item.lng <= 180,
    );
    if (validItems.length === 0) {
      return;
    }

    // Pins at the same spot would hide each other, so they share one that lists them all.
    const spots = new Map<string, MapMarker[]>();
    for (const item of validItems) {
      const key = `${item.lat},${item.lng}`;
      spots.set(key, [...(spots.get(key) ?? []), item]);
    }

    for (const spot of spots.values()) {
      const [item] = spot;
      const marker = L.marker([item.lat, item.lng], {
        icon: this.createPinIcon(item.color),
        title: spot.map(({ title }) => title).join(', '),
      });
      const label =
        spot.length > 1 ? this.createSpotList(spot) : document.createElement('span');
      if (spot.length === 1) label.textContent = item.title;
      const { id } = item;
      // An interactive tooltip makes the name clickable too.
      marker.bindTooltip(label, { permanent: true, direction: 'top', interactive: !!id });
      if (id) {
        marker.on('click', () => this.markerSelected.emit(id));
        marker.on('keydown', (event) => {
          const { originalEvent } = event as L.LeafletKeyboardEvent;
          if (originalEvent.key !== 'Enter' && originalEvent.key !== ' ') return;
          originalEvent.preventDefault();
          this.markerSelected.emit(id);
        });
      }
      this.groupMarkers.addLayer(marker);
    }

    if (validItems.length === 1) {
      this.map?.setView([validItems[0].lat, validItems[0].lng], 12);
      return;
    }

    this.map?.fitBounds(
      L.latLngBounds(validItems.map(({ lat, lng }) => [lat, lng] as L.LatLngTuple)).pad(0.12),
      { maxZoom: 12 },
    );
  }

  private createSpotList(spot: MapMarker[]): HTMLElement {
    const list = document.createElement('span');
    list.className = 'map-spot-list';
    for (const { id, title, color } of spot) {
      const entry = document.createElement(id ? 'button' : 'span');
      entry.className = 'map-spot-entry';
      const swatch = document.createElement('span');
      swatch.className = 'map-spot-swatch';
      swatch.style.backgroundColor = color || 'var(--primary)';
      swatch.setAttribute('aria-hidden', 'true');
      entry.append(swatch, title);
      if (id) {
        (entry as HTMLButtonElement).type = 'button';
        // Keeps the shared pin from also selecting its first item.
        entry.addEventListener('click', (event) => {
          event.stopPropagation();
          this.markerSelected.emit(id);
        });
        entry.addEventListener('keydown', (event) => event.stopPropagation());
      }
      list.append(entry);
    }
    return list;
  }

  private createPinIcon(color?: string): L.DivIcon {
    const pin = document.createElement('span');
    pin.style.color = color || 'var(--primary)';
    pin.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="30" height="40"
        viewBox="0 0 30 40" aria-hidden="true">
        <path d="M15 1C7.3 1 1 7.3 1 15c0 10 14 24 14 24s14-14 14-24C29 7.3 22.7 1 15 1z"
          fill="currentColor" stroke="white" stroke-width="2"/>
        <circle cx="15" cy="15" r="5" fill="white"/>
      </svg>`;
    return L.divIcon({
      className: 'map-pin',
      html: pin,
      iconSize: [30, 40],
      iconAnchor: [15, 40],
      tooltipAnchor: [0, -40],
    });
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    clearTimeout(this.invalidateTimer);
    this.map?.remove();
  }
}