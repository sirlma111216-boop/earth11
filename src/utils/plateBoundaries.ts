import type {
  PlateBoundaryCollection,
  PlateBoundaryFeature,
  PlateBoundaryTypeKey,
} from '../types/earthquake';

export const PLATE_BOUNDARY_QUERY_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query?where=1%3D1&outFields=NAME%2CLABEL&outSR=4326&f=geojson';

export const PLATE_BOUNDARY_LAYER_QUERY_BASE =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query';

export const PLATE_BOUNDARY_SERVICE_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer';

export interface PlateBoundaryStyleSpec {
  key: PlateBoundaryTypeKey;
  label: string;
  lineDescription: string;
  color: string;
  weight: number;
  opacity: number;
  dashArray?: string;
}

export const PLATE_BOUNDARY_STYLES: PlateBoundaryStyleSpec[] = [
  {
    key: 'convergent',
    label: '수렴 경계',
    lineDescription: '짙은 붉은 실선',
    color: '#991b1b',
    weight: 2.2,
    opacity: 0.88,
  },
  {
    key: 'divergent',
    label: '발산 경계',
    lineDescription: '짙은 청록색 긴 점선',
    color: '#0f766e',
    weight: 2.2,
    opacity: 0.88,
    dashArray: '10, 6',
  },
  {
    key: 'transform',
    label: '보존 경계',
    lineDescription: '짙은 회색 짧은 점선',
    color: '#334155',
    weight: 2.0,
    opacity: 0.85,
    dashArray: '4, 4',
  },
  {
    key: 'other',
    label: '기타·미분류 경계',
    lineDescription: '옅은 회색 점선',
    color: '#94a3b8',
    weight: 1.8,
    opacity: 0.88,
    dashArray: '2, 5',
  },
];

export function getPlateBoundaryStyle(
  key: PlateBoundaryTypeKey,
): PlateBoundaryStyleSpec {
  return (
    PLATE_BOUNDARY_STYLES.find((style) => style.key === key) ??
    PLATE_BOUNDARY_STYLES[3]
  );
}

export function translatePlateLabel(rawLabel: unknown): {
  boundaryType: PlateBoundaryTypeKey;
  translatedLabel: string;
} {
  if (typeof rawLabel !== 'string') {
    return {boundaryType: 'other', translatedLabel: '기타·미분류 경계'};
  }

  const normalized = rawLabel.trim().toLowerCase();
  if (normalized === 'convergent boundary' || normalized === 'convergent') {
    return {boundaryType: 'convergent', translatedLabel: '수렴 경계'};
  }
  if (normalized === 'divergent boundary' || normalized === 'divergent') {
    return {boundaryType: 'divergent', translatedLabel: '발산 경계'};
  }
  if (normalized === 'transform boundary' || normalized === 'transform') {
    return {boundaryType: 'transform', translatedLabel: '보존 경계'};
  }

  return {boundaryType: 'other', translatedLabel: '기타·미분류 경계'};
}

function isFiniteCoordPair(point: unknown): point is [number, number] {
  if (!Array.isArray(point) || point.length < 2) {
    return false;
  }
  const lng = point[0];
  const lat = point[1];
  return (
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -360 &&
    lng <= 360
  );
}

function normalizeLng(lng: number): number {
  if (lng > 180) {
    return ((lng + 180) % 360) - 180;
  }
  if (lng < -180) {
    return ((lng - 180) % 360) + 180;
  }
  return lng;
}

/**
 * Splits a coordinate sequence at the +-180 antimeridian so Leaflet does not
 * draw erroneous horizontal lines across the entire world map.
 */
export function splitLineAtAntimeridian(
  rawPoints: unknown[],
): [number, number][][] {
  const validPoints: [number, number][] = [];
  for (const pt of rawPoints) {
    if (isFiniteCoordPair(pt)) {
      validPoints.push([normalizeLng(pt[0]), pt[1]]);
    }
  }

  if (validPoints.length < 2) {
    return [];
  }

  const segments: [number, number][][] = [];
  let currentSegment: [number, number][] = [validPoints[0]];

  for (let i = 1; i < validPoints.length; i += 1) {
    const prev = validPoints[i - 1];
    const curr = validPoints[i];
    const dlng = curr[0] - prev[0];

    if (Math.abs(dlng) <= 180) {
      currentSegment.push(curr);
      continue;
    }

    let wrappedDlng: number;
    let exitLng: number;
    let entryLng: number;

    if (dlng > 180) {
      wrappedDlng = dlng - 360;
      exitLng = -180;
      entryLng = 180;
    } else {
      wrappedDlng = dlng + 360;
      exitLng = 180;
      entryLng = -180;
    }

    const t = wrappedDlng !== 0 ? (exitLng - prev[0]) / wrappedDlng : 0.5;
    const clampedT = Math.max(0, Math.min(1, t));
    const crossLat = prev[1] + clampedT * (curr[1] - prev[1]);

    currentSegment.push([exitLng, crossLat]);
    if (currentSegment.length >= 2) {
      segments.push(currentSegment);
    }

    currentSegment = [
      [entryLng, crossLat],
      curr,
    ];
  }

  if (currentSegment.length >= 2) {
    segments.push(currentSegment);
  }

  return segments;
}

function validateArcGisGeoJsonResponse(rawData: unknown): {
  features: unknown[];
  exceededTransferLimit: boolean;
} {
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('올바른 GeoJSON 응답 형식이 아닙니다.');
  }

  const record = rawData as Record<string, unknown>;

  if (record.error && typeof record.error === 'object') {
    const errObj = record.error as Record<string, unknown>;
    const message =
      typeof errObj.message === 'string' && errObj.message.trim().length > 0
        ? errObj.message.trim()
        : 'USGS ArcGIS 서비스가 오류를 반환했습니다.';
    throw new Error(message);
  }

  if (record.type !== 'FeatureCollection' || !Array.isArray(record.features)) {
    throw new Error('GeoJSON FeatureCollection 형식이 아닙니다.');
  }

  if (record.crs && typeof record.crs === 'object') {
    const crsObj = record.crs as Record<string, unknown>;
    const crsProps =
      crsObj.properties && typeof crsObj.properties === 'object'
        ? (crsObj.properties as Record<string, unknown>)
        : null;
    const crsName =
      crsProps && typeof crsProps.name === 'string'
        ? crsProps.name.toUpperCase()
        : '';

    if (
      crsName &&
      !crsName.includes('4326') &&
      !crsName.includes('CRS84') &&
      !crsName.includes('WGS84')
    ) {
      throw new Error(`지원하지 않는 좌표계(${crsName}) 응답입니다.`);
    }
  }

  const rootExceeded = record.exceededTransferLimit === true;
  const propsObj =
    record.properties && typeof record.properties === 'object'
      ? (record.properties as Record<string, unknown>)
      : null;
  const propsExceeded = propsObj?.exceededTransferLimit === true;

  return {
    features: record.features,
    exceededTransferLimit: rootExceeded || propsExceeded,
  };
}

function convertRawFeatures(
  rawFeatures: unknown[],
): PlateBoundaryFeature[] {
  const converted: PlateBoundaryFeature[] = [];

  for (let i = 0; i < rawFeatures.length; i += 1) {
    const rawFeature = rawFeatures[i];
    if (!rawFeature || typeof rawFeature !== 'object') {
      continue;
    }

    const featureObj = rawFeature as Record<string, unknown>;
    const props =
      featureObj.properties && typeof featureObj.properties === 'object'
        ? (featureObj.properties as Record<string, unknown>)
        : {};

    const {boundaryType, translatedLabel} = translatePlateLabel(props.LABEL);
    const rawName =
      typeof props.NAME === 'string' && props.NAME.trim().length > 0
        ? props.NAME.trim()
        : null;

    const geometry =
      featureObj.geometry && typeof featureObj.geometry === 'object'
        ? (featureObj.geometry as Record<string, unknown>)
        : null;

    if (!geometry || typeof geometry.type !== 'string' || !Array.isArray(geometry.coordinates)) {
      continue;
    }

    const allSegments: [number, number][][] = [];

    if (geometry.type === 'LineString') {
      allSegments.push(...splitLineAtAntimeridian(geometry.coordinates));
    } else if (geometry.type === 'MultiLineString') {
      for (const line of geometry.coordinates) {
        if (Array.isArray(line)) {
          allSegments.push(...splitLineAtAntimeridian(line));
        }
      }
    } else {
      continue;
    }

    if (allSegments.length === 0) {
      continue;
    }

    const idValue =
      typeof featureObj.id === 'string' || typeof featureObj.id === 'number'
        ? featureObj.id
        : undefined;

    converted.push({
      type: 'Feature',
      id: idValue,
      geometry:
        allSegments.length === 1
          ? {type: 'LineString', coordinates: allSegments[0]}
          : {type: 'MultiLineString', coordinates: allSegments},
      properties: {
        boundaryType,
        translatedLabel,
        rawName,
      },
    });
  }

  return converted;
}

async function fetchJsonWithValidation(
  url: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const response = await fetch(url, {signal});
  if (!response.ok) {
    throw new Error(`판 경계 응답 오류 (HTTP ${response.status})`);
  }
  return response.json();
}

export async function fetchAllPlateBoundaries(
  signal?: AbortSignal,
): Promise<PlateBoundaryCollection> {
  const firstJson = await fetchJsonWithValidation(PLATE_BOUNDARY_QUERY_URL, signal);
  const firstPage = validateArcGisGeoJsonResponse(firstJson);

  const collectedRaw: unknown[] = [...firstPage.features];
  const seenKeys = new Set<string>();
  for (let i = 0; i < firstPage.features.length; i += 1) {
    const f = firstPage.features[i] as Record<string, unknown> | null;
    if (f && (typeof f.id === 'string' || typeof f.id === 'number')) {
      seenKeys.add(String(f.id));
    }
  }

  if (firstPage.exceededTransferLimit) {
    const MAX_PAGES = 20;
    let offset = firstPage.features.length;
    let offsetSupported = true;

    for (let page = 1; page < MAX_PAGES; page += 1) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      if (offsetSupported) {
        const pageUrl = `${PLATE_BOUNDARY_QUERY_URL}&resultOffset=${offset}`;
        const pageJson = await fetchJsonWithValidation(pageUrl, signal);
        const parsedPage = validateArcGisGeoJsonResponse(pageJson);

        if (parsedPage.features.length === 0) {
          break;
        }

        let newCount = 0;
        for (const item of parsedPage.features) {
          const itemObj = item as Record<string, unknown> | null;
          const itemId =
            itemObj && (typeof itemObj.id === 'string' || typeof itemObj.id === 'number')
              ? String(itemObj.id)
              : null;
          if (itemId === null || !seenKeys.has(itemId)) {
            if (itemId !== null) {
              seenKeys.add(itemId);
            }
            collectedRaw.push(item);
            newCount += 1;
          }
        }

        if (newCount === 0) {
          offsetSupported = false;
        } else {
          offset += parsedPage.features.length;
          if (!parsedPage.exceededTransferLimit) {
            break;
          }
          continue;
        }
      }

      // Fallback: ID-based pagination using returnIdsOnly=true
      const idsUrl = `${PLATE_BOUNDARY_LAYER_QUERY_BASE}?where=1%3D1&returnIdsOnly=true&f=json`;
      const idsJson = (await fetchJsonWithValidation(idsUrl, signal)) as Record<
        string,
        unknown
      > | null;

      if (idsJson?.error && typeof idsJson.error === 'object') {
        const errObj = idsJson.error as Record<string, unknown>;
        throw new Error(
          typeof errObj.message === 'string'
            ? errObj.message
            : '판 경계 ID 목록을 조회하지 못했습니다.',
        );
      }

      const objectIds = Array.isArray(idsJson?.objectIds)
        ? idsJson.objectIds.filter(
            (id): id is number => typeof id === 'number' && Number.isFinite(id),
          )
        : [];

      const remainingIds = objectIds.filter((id) => !seenKeys.has(String(id)));
      const chunkSize = Math.max(100, firstPage.features.length);

      for (let idx = 0; idx < remainingIds.length; idx += chunkSize) {
        const chunk = remainingIds.slice(idx, idx + chunkSize);
        const chunkUrl = `${PLATE_BOUNDARY_LAYER_QUERY_BASE}?objectIds=${chunk.join(
          ',',
        )}&outFields=NAME%2CLABEL&outSR=4326&f=geojson`;
        const chunkJson = await fetchJsonWithValidation(chunkUrl, signal);
        const parsedChunk = validateArcGisGeoJsonResponse(chunkJson);
        for (const item of parsedChunk.features) {
          const itemObj = item as Record<string, unknown> | null;
          const itemId =
            itemObj && (typeof itemObj.id === 'string' || typeof itemObj.id === 'number')
              ? String(itemObj.id)
              : null;
          if (itemId === null || !seenKeys.has(itemId)) {
            if (itemId !== null) {
              seenKeys.add(itemId);
            }
            collectedRaw.push(item);
          }
        }
      }
      break;
    }
  }

  return {
    type: 'FeatureCollection',
    features: convertRawFeatures(collectedRaw),
  };
}
