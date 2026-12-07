export type PeriodKey = 'day' | 'week' | 'month';

export type DepthFilterKey =
  | 'all'
  | 'shallow'
  | 'intermediate'
  | 'deep'
  | 'unknown';

export interface EarthquakeItem {
  id: string;
  lat: number;
  lng: number;
  depthKm: number | null;
  magnitude: number | null;
  magType: string | null;
  place: string | null;
  timeMs: number | null;
  detailUrl: string | null;
}

export interface UsgsFeedResult {
  items: EarthquakeItem[];
  totalEarthquakeCount: number;
  excludedInvalidCoordCount: number;
  generatedAtMs: number | null;
  fetchedAtMs: number;
}

export type FeedStatus = 'loading' | 'success' | 'empty' | 'error';

export type PlateBoundaryTypeKey =
  | 'convergent'
  | 'divergent'
  | 'transform'
  | 'other';

export type PlateBoundaryStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface PlateBoundaryProperties {
  boundaryType: PlateBoundaryTypeKey;
  translatedLabel: string;
  rawName: string | null;
}

export interface PlateBoundaryFeature {
  type: 'Feature';
  id?: string | number;
  geometry:
    | {
        type: 'LineString';
        coordinates: [number, number][];
      }
    | {
        type: 'MultiLineString';
        coordinates: [number, number][][];
      };
  properties: PlateBoundaryProperties;
}

export interface PlateBoundaryCollection {
  type: 'FeatureCollection';
  features: PlateBoundaryFeature[];
}
