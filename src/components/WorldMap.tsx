import {useEffect, useRef} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {
  EarthquakeItem,
  PlateBoundaryCollection,
  PlateBoundaryProperties,
  PlateBoundaryTypeKey,
} from '../types/earthquake';
import {
  PLATE_BOUNDARY_STYLES,
  getPlateBoundaryStyle,
} from '../utils/plateBoundaries';
import {
  formatKstDateTime,
  getDepthVisualStyle,
  getMagnitudeRadius,
} from '../utils/usgs';

export const INITIAL_CENTER: [number, number] = [20, 0];
export const INITIAL_ZOOM = 2;
export const MIN_ZOOM = 2;
export const ZOOM_SNAP = 1;

export interface MapViewState {
  lat: number;
  lng: number;
  zoom: number;
}

export interface MapFocusRequest {
  earthquakeId: string;
  nonce: number;
}

interface WorldMapProps {
  earthquakes: EarthquakeItem[];
  plateBoundaries: PlateBoundaryCollection | null;
  showPlateBoundaries: boolean;
  visiblePlateTypes: Record<PlateBoundaryTypeKey, boolean>;
  focusRequest?: MapFocusRequest | null;
  onViewChange?: (view: MapViewState) => void;
  onSelectEarthquake?: (earthquake: EarthquakeItem) => void;
  resetTrigger?: number;
}

function createPopupRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement('div');
  row.className =
    'flex items-baseline justify-between gap-3 text-xs leading-relaxed';

  const dt = document.createElement('span');
  dt.className = 'shrink-0 text-slate-500';
  dt.textContent = label;

  const dd = document.createElement('span');
  dd.className = 'text-right font-medium text-slate-900';
  dd.textContent = value;

  row.append(dt, dd);
  return row;
}

function createEarthquakePopupElement(eq: EarthquakeItem): HTMLElement {
  const depthStyle = getDepthVisualStyle(eq.depthKm);

  const container = document.createElement('div');
  container.className =
    'min-w-[240px] max-w-[300px] space-y-2 py-0.5 text-slate-900';

  const title = document.createElement('p');
  title.className = 'text-sm font-semibold leading-snug text-slate-900';
  title.textContent = eq.place ?? '위치 설명 정보가 없습니다.';
  container.appendChild(title);

  const list = document.createElement('div');
  list.className = 'space-y-1 border-t border-slate-200 pt-2';

  const magText = eq.magnitude !== null ? eq.magnitude.toFixed(1) : '값 없음';
  list.appendChild(createPopupRow('규모', magText));

  if (eq.magType !== null) {
    list.appendChild(createPopupRow('규모 종류', eq.magType));
  }

  const depthValueText =
    eq.depthKm !== null ? `${eq.depthKm.toFixed(1)} km` : '값 없음';
  list.appendChild(createPopupRow('깊이', depthValueText));
  list.appendChild(
    createPopupRow(
      '깊이 구간',
      `${depthStyle.label} (${depthStyle.colorName})`,
    ),
  );

  list.appendChild(createPopupRow('발생 시각', formatKstDateTime(eq.timeMs)));
  container.appendChild(list);

  if (eq.depthKm !== null && eq.depthKm < 0) {
    const negNote = document.createElement('p');
    negNote.className = 'text-[11px] leading-snug text-slate-500';
    negNote.textContent =
      '음수 깊이는 원자료 값이며 관측 기준면·추정값과 관련될 수 있습니다.';
    container.appendChild(negNote);
  }

  const linkRow = document.createElement('div');
  linkRow.className = 'border-t border-slate-200 pt-2 text-xs';

  if (eq.detailUrl) {
    const link = document.createElement('a');
    link.href = eq.detailUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className =
      'font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900';
    link.textContent = 'USGS 상세 페이지 보기';
    linkRow.appendChild(link);
  } else {
    const fallback = document.createElement('span');
    fallback.className = 'text-slate-500';
    fallback.textContent = '유효한 USGS 상세 페이지 링크가 없습니다.';
    linkRow.appendChild(fallback);
  }

  container.appendChild(linkRow);
  return container;
}

function createPlateBoundaryPopupElement(
  props: PlateBoundaryProperties,
): HTMLElement {
  const style = getPlateBoundaryStyle(props.boundaryType);

  const container = document.createElement('div');
  container.className =
    'min-w-[210px] max-w-[280px] space-y-2 py-0.5 text-slate-900';

  const kicker = document.createElement('p');
  kicker.className = 'text-[11px] font-medium text-slate-500';
  kicker.textContent = '판 경계 정보';
  container.appendChild(kicker);

  const title = document.createElement('p');
  title.className = 'text-sm font-semibold leading-snug text-slate-900';
  title.textContent = props.translatedLabel;
  container.appendChild(title);

  const list = document.createElement('div');
  list.className = 'space-y-1 border-t border-slate-200 pt-2';

  list.appendChild(createPopupRow('표시 선', style.lineDescription));
  list.appendChild(
    createPopupRow(
      '원문 이름(NAME)',
      props.rawName ?? '자료에 이름 정보 없음',
    ),
  );
  container.appendChild(list);

  return container;
}

export function WorldMap({
  earthquakes,
  plateBoundaries,
  showPlateBoundaries,
  visiblePlateTypes,
  focusRequest = null,
  onViewChange,
  onSelectEarthquake,
  resetTrigger = 0,
}: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerByIdRef = useRef<Map<string, L.CircleMarker>>(new Map());
  const plateLayersRef = useRef<Partial<Record<PlateBoundaryTypeKey, L.GeoJSON>>>(
    {},
  );
  const builtPlateSourceRef = useRef<PlateBoundaryCollection | null>(null);
  const onViewChangeRef = useRef(onViewChange);
  const onSelectEarthquakeRef = useRef(onSelectEarthquake);

  useEffect(() => {
    onViewChangeRef.current = onViewChange;
  }, [onViewChange]);

  useEffect(() => {
    onSelectEarthquakeRef.current = onSelectEarthquake;
  }, [onSelectEarthquake]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    const map = L.map(container, {
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      minZoom: MIN_ZOOM,
      maxZoom: 18,
      zoomSnap: ZOOM_SNAP,
      zoomDelta: ZOOM_SNAP,
      scrollWheelZoom: true,
      zoomControl: true,
      attributionControl: true,
    });

    mapRef.current = map;

    const platePane = map.createPane('plateBoundariesPane');
    platePane.style.zIndex = '350';

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
      maxZoom: 19,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;

    const handleWheelCapture = (event: WheelEvent) => {
      const currentZoom = map.getZoom();
      const minZoom = map.getMinZoom();

      if (currentZoom - ZOOM_SNAP < minZoom && event.deltaY > 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    container.addEventListener('wheel', handleWheelCapture, {
      capture: true,
      passive: false,
    });

    const emitViewState = () => {
      const center = map.getCenter();
      onViewChangeRef.current?.({
        lat: center.lat,
        lng: center.lng,
        zoom: map.getZoom(),
      });
    };

    map.on('moveend zoomend', emitViewState);
    emitViewState();

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({pan: false});
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      container.removeEventListener('wheel', handleWheelCapture, {
        capture: true,
      });
      map.off('moveend zoomend', emitViewState);
      markersLayer.clearLayers();
      markerByIdRef.current.clear();
      markersLayerRef.current = null;
      for (const layer of Object.values(plateLayersRef.current)) {
        if (layer) {
          layer.remove();
        }
      }
      plateLayersRef.current = {};
      builtPlateSourceRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    if (plateBoundaries && builtPlateSourceRef.current !== plateBoundaries) {
      for (const existing of Object.values(plateLayersRef.current)) {
        if (existing) {
          map.removeLayer(existing);
        }
      }
      plateLayersRef.current = {};

      for (const styleSpec of PLATE_BOUNDARY_STYLES) {
        const subsetFeatures = plateBoundaries.features.filter(
          (feature) => feature.properties.boundaryType === styleSpec.key,
        );

        const geoJsonData = {
          type: 'FeatureCollection' as const,
          features: subsetFeatures,
        };

        const layer = L.geoJSON(
          geoJsonData as unknown as GeoJSON.GeoJsonObject,
          {
            pane: 'plateBoundariesPane',
            style: () => ({
              color: styleSpec.color,
              weight: styleSpec.weight,
              opacity: styleSpec.opacity,
              dashArray: styleSpec.dashArray,
            }),
            onEachFeature: (feature, leafletLayer) => {
              const props = feature.properties as
                | PlateBoundaryProperties
                | undefined;
              if (props) {
                leafletLayer.bindPopup(
                  () => createPlateBoundaryPopupElement(props),
                  {maxWidth: 300},
                );
              }
            },
          },
        );

        plateLayersRef.current[styleSpec.key] = layer;
      }

      builtPlateSourceRef.current = plateBoundaries;
    }

    for (const styleSpec of PLATE_BOUNDARY_STYLES) {
      const layer = plateLayersRef.current[styleSpec.key];
      if (!layer) {
        continue;
      }

      const shouldShow =
        showPlateBoundaries && visiblePlateTypes[styleSpec.key];

      if (shouldShow && !map.hasLayer(layer)) {
        map.addLayer(layer);
      } else if (!shouldShow && map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    }
  }, [plateBoundaries, showPlateBoundaries, visiblePlateTypes]);

  useEffect(() => {
    const markersLayer = markersLayerRef.current;
    if (!markersLayer) {
      return;
    }

    markersLayer.clearLayers();
    markerByIdRef.current.clear();

    for (const eq of earthquakes) {
      const depthStyle = getDepthVisualStyle(eq.depthKm);
      const radius = getMagnitudeRadius(eq.magnitude);

      const marker = L.circleMarker([eq.lat, eq.lng], {
        radius,
        color: depthStyle.strokeColor,
        weight: 1.5,
        opacity: 0.95,
        fillColor: depthStyle.fillColor,
        fillOpacity: 0.72,
      });

      marker.bindPopup(() => createEarthquakePopupElement(eq), {
        maxWidth: 320,
      });

      marker.on('click', () => {
        onSelectEarthquakeRef.current?.(eq);
      });

      marker.addTo(markersLayer);
      markerByIdRef.current.set(eq.id, marker);
    }
  }, [earthquakes]);

  useEffect(() => {
    if (!focusRequest || !mapRef.current) {
      return;
    }

    const map = mapRef.current;
    const marker = markerByIdRef.current.get(focusRequest.earthquakeId);
    if (!marker) {
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize({pan: false});
      const targetZoom = Math.max(map.getZoom(), 5);
      map.setView(marker.getLatLng(), targetZoom, {animate: false});
      marker.openPopup();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [focusRequest]);

  useEffect(() => {
    if (resetTrigger > 0 && mapRef.current) {
      mapRef.current.setView(INITIAL_CENTER, INITIAL_ZOOM);
    }
  }, [resetTrigger]);

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div
        ref={containerRef}
        aria-label="세계 지도"
        className="h-[400px] w-full sm:h-[500px] lg:h-[580px]"
      />
    </div>
  );
}
