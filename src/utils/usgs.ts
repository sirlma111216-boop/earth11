import type {
  DepthFilterKey,
  EarthquakeItem,
  PeriodKey,
  UsgsFeedResult,
} from '../types/earthquake';

export interface PeriodOption {
  key: PeriodKey;
  label: string;
  url: string;
}

export const PERIOD_OPTIONS: PeriodOption[] = [
  {
    key: 'day',
    label: '최근 24시간',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  },
  {
    key: 'week',
    label: '최근 7일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson',
  },
  {
    key: 'month',
    label: '최근 30일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson',
  },
];

export const DEFAULT_PERIOD: PeriodKey = 'week';
export const DEFAULT_MIN_MAGNITUDE = 2.5;
export const DEFAULT_DEPTH_FILTER: DepthFilterKey = 'all';

export const MIN_MAGNITUDE_OPTIONS = [
  2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0,
] as const;

export const DEPTH_FILTER_OPTIONS: {key: DepthFilterKey; label: string}[] = [
  {key: 'all', label: '전체'},
  {key: 'shallow', label: '70km 미만'},
  {key: 'intermediate', label: '70~300km 미만'},
  {key: 'deep', label: '300km 이상'},
  {key: 'unknown', label: '정보 없음'},
];

export function getPeriodOption(period: PeriodKey): PeriodOption {
  return (
    PERIOD_OPTIONS.find((option) => option.key === period) ?? PERIOD_OPTIONS[1]
  );
}

export function getDepthFilterLabel(depthFilter: DepthFilterKey): string {
  return (
    DEPTH_FILTER_OPTIONS.find((option) => option.key === depthFilter)?.label ??
    '전체'
  );
}

export type DepthCategoryKey = 'shallow' | 'intermediate' | 'deep' | 'unknown';

export interface DepthVisualStyle {
  key: DepthCategoryKey;
  label: string;
  colorName: string;
  fillColor: string;
  strokeColor: string;
}

export const DEPTH_LEGEND_ITEMS: DepthVisualStyle[] = [
  {
    key: 'shallow',
    label: '70 km 미만',
    colorName: '주황색',
    fillColor: '#f97316',
    strokeColor: '#c2410c',
  },
  {
    key: 'intermediate',
    label: '70 km 이상 ~ 300 km 미만',
    colorName: '파란색',
    fillColor: '#2563eb',
    strokeColor: '#1d4ed8',
  },
  {
    key: 'deep',
    label: '300 km 이상',
    colorName: '보라색',
    fillColor: '#7c3aed',
    strokeColor: '#5b21b6',
  },
  {
    key: 'unknown',
    label: '깊이 정보 없음',
    colorName: '회색',
    fillColor: '#64748b',
    strokeColor: '#334155',
  },
];

export const MAGNITUDE_LEGEND_SAMPLES = [2.5, 4.5, 6.5, 8.5] as const;

export function getDepthCategory(depthKm: number | null): DepthCategoryKey {
  if (depthKm === null || !Number.isFinite(depthKm)) {
    return 'unknown';
  }
  if (depthKm < 70) {
    return 'shallow';
  }
  if (depthKm < 300) {
    return 'intermediate';
  }
  return 'deep';
}

export function getDepthVisualStyle(depthKm: number | null): DepthVisualStyle {
  const category = getDepthCategory(depthKm);
  return (
    DEPTH_LEGEND_ITEMS.find((item) => item.key === category) ??
    DEPTH_LEGEND_ITEMS[3]
  );
}

export function filterEarthquakes(
  items: EarthquakeItem[],
  minMagnitude: number,
  depthFilter: DepthFilterKey,
): EarthquakeItem[] {
  return items.filter((item) => {
    if (minMagnitude > DEFAULT_MIN_MAGNITUDE) {
      if (item.magnitude === null || item.magnitude < minMagnitude) {
        return false;
      }
    } else if (item.magnitude !== null && item.magnitude < DEFAULT_MIN_MAGNITUDE) {
      return false;
    }

    if (depthFilter !== 'all') {
      if (getDepthCategory(item.depthKm) !== depthFilter) {
        return false;
      }
    }

    return true;
  });
}

export function getMagnitudeRadius(magnitude: number | null): number {
  if (magnitude === null || !Number.isFinite(magnitude)) {
    return 4;
  }
  return Math.max(4, Math.min(22, 4 + (magnitude - 2.5) * 3));
}

export function getMaxValidMagnitude(items: EarthquakeItem[]): number | null {
  let maxMag: number | null = null;
  for (const item of items) {
    if (item.magnitude !== null && Number.isFinite(item.magnitude)) {
      if (maxMag === null || item.magnitude > maxMag) {
        maxMag = item.magnitude;
      }
    }
  }
  return maxMag;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizeText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateUsgsHttpsUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'usgs.gov' || hostname.endsWith('.usgs.gov')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatKstDateTime(timestampMs: number | null): string {
  if (!isFiniteNumber(timestampMs)) {
    return '시각 정보 없음';
  }

  const formatted = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(timestampMs));

  return `${formatted} (한국시간 KST)`;
}

export function parseUsgsGeoJson(
  rawData: unknown,
  fetchedAtMs: number,
): UsgsFeedResult {
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('올바른 GeoJSON 객체 형식이 아닙니다.');
  }

  const record = rawData as Record<string, unknown>;
  if (!Array.isArray(record.features)) {
    throw new Error('지진 목록(features) 배열이 포함되어 있지 않습니다.');
  }

  const metadata =
    record.metadata && typeof record.metadata === 'object'
      ? (record.metadata as Record<string, unknown>)
      : null;

  const generatedAtMs =
    metadata && isFiniteNumber(metadata.generated) ? metadata.generated : null;

  const items: EarthquakeItem[] = [];
  let totalEarthquakeCount = 0;
  let excludedInvalidCoordCount = 0;

  for (let index = 0; index < record.features.length; index += 1) {
    const feature = record.features[index];
    if (!feature || typeof feature !== 'object') {
      continue;
    }

    const featureObj = feature as Record<string, unknown>;
    const properties =
      featureObj.properties && typeof featureObj.properties === 'object'
        ? (featureObj.properties as Record<string, unknown>)
        : null;

    if (!properties || properties.type !== 'earthquake') {
      continue;
    }

    totalEarthquakeCount += 1;

    const geometry =
      featureObj.geometry && typeof featureObj.geometry === 'object'
        ? (featureObj.geometry as Record<string, unknown>)
        : null;

    const coords =
      geometry && geometry.type === 'Point' && Array.isArray(geometry.coordinates)
        ? geometry.coordinates
        : null;

    if (!coords || coords.length < 2) {
      excludedInvalidCoordCount += 1;
      continue;
    }

    const rawLng = coords[0];
    const rawLat = coords[1];
    const rawDepth = coords[2];

    if (!isFiniteNumber(rawLng) || !isFiniteNumber(rawLat)) {
      excludedInvalidCoordCount += 1;
      continue;
    }

    if (rawLat < -90 || rawLat > 90 || rawLng < -180 || rawLng > 180) {
      excludedInvalidCoordCount += 1;
      continue;
    }

    const depthKm = isFiniteNumber(rawDepth) ? rawDepth : null;
    const magnitude = isFiniteNumber(properties.mag) ? properties.mag : null;
    const magType = sanitizeText(properties.magType);
    const place = sanitizeText(properties.place);
    const timeMs = isFiniteNumber(properties.time) ? properties.time : null;
    const detailUrl = validateUsgsHttpsUrl(properties.url);

    const rawId = sanitizeText(featureObj.id);
    const id = rawId ?? `eq-${index}-${rawLat}-${rawLng}`;

    items.push({
      id,
      lat: rawLat,
      lng: rawLng,
      depthKm,
      magnitude,
      magType,
      place,
      timeMs,
      detailUrl,
    });
  }

  return {
    items,
    totalEarthquakeCount,
    excludedInvalidCoordCount,
    generatedAtMs,
    fetchedAtMs,
  };
}
