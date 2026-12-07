import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ExternalLink,
  FilterX,
  Globe2,
  Info,
  Layers,
  List,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {ClassroomInquiryPanel} from './components/ClassroomInquiryPanel';
import {EarthquakeList} from './components/EarthquakeList';
import {EarthquakeSummaryCards} from './components/EarthquakeSummaryCards';
import {MapLegend} from './components/MapLegend';
import {
  INITIAL_CENTER,
  INITIAL_ZOOM,
  MapFocusRequest,
  MapViewState,
  WorldMap,
} from './components/WorldMap';
import type {
  DepthFilterKey,
  EarthquakeItem,
  FeedStatus,
  PeriodKey,
  PlateBoundaryCollection,
  PlateBoundaryStatus,
  PlateBoundaryTypeKey,
  UsgsFeedResult,
} from './types/earthquake';
import {
  PLATE_BOUNDARY_SERVICE_URL,
  PLATE_BOUNDARY_STYLES,
  fetchAllPlateBoundaries,
} from './utils/plateBoundaries';
import {
  DEFAULT_DEPTH_FILTER,
  DEFAULT_MIN_MAGNITUDE,
  DEFAULT_PERIOD,
  DEPTH_FILTER_OPTIONS,
  MIN_MAGNITUDE_OPTIONS,
  PERIOD_OPTIONS,
  filterEarthquakes,
  formatKstDateTime,
  getDepthFilterLabel,
  getDepthVisualStyle,
  getMaxValidMagnitude,
  getPeriodOption,
  parseUsgsGeoJson,
  validateUsgsHttpsUrl,
} from './utils/usgs';

const CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedFeedEntry {
  data: UsgsFeedResult;
  cachedAtMs: number;
}

interface ActiveRequestState {
  period: PeriodKey;
  controller: AbortController;
  requestId: number;
}

const DEFAULT_VISIBLE_PLATE_TYPES: Record<PlateBoundaryTypeKey, boolean> = {
  convergent: true,
  divergent: true,
  transform: true,
  other: true,
};

function formatCoordinate(
  value: number,
  positiveDir: string,
  negativeDir: string,
): string {
  const dir = value >= 0 ? positiveDir : negativeDir;
  return `${Math.abs(value).toFixed(1)}° ${dir}`;
}

export default function App() {
  const [viewState, setViewState] = useState<MapViewState>({
    lat: INITIAL_CENTER[0],
    lng: INITIAL_CENTER[1],
    zoom: INITIAL_ZOOM,
  });
  const [resetCount, setResetCount] = useState(0);
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');

  const [period, setPeriod] = useState<PeriodKey>(DEFAULT_PERIOD);
  const [minMagnitude, setMinMagnitude] = useState<number>(
    DEFAULT_MIN_MAGNITUDE,
  );
  const [depthFilter, setDepthFilter] =
    useState<DepthFilterKey>(DEFAULT_DEPTH_FILTER);

  const [status, setStatus] = useState<FeedStatus>('loading');
  const [rawFeed, setRawFeed] = useState<UsgsFeedResult | null>(null);
  const [isUsingCache, setIsUsingCache] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [selectedEarthquake, setSelectedEarthquake] =
    useState<EarthquakeItem | null>(null);
  const [focusRequest, setFocusRequest] = useState<MapFocusRequest | null>(
    null,
  );

  const [showPlateBoundaries, setShowPlateBoundaries] = useState(false);
  const [visiblePlateTypes, setVisiblePlateTypes] = useState<
    Record<PlateBoundaryTypeKey, boolean>
  >(DEFAULT_VISIBLE_PLATE_TYPES);
  const [plateBoundaries, setPlateBoundaries] =
    useState<PlateBoundaryCollection | null>(null);
  const [plateStatus, setPlateStatus] = useState<PlateBoundaryStatus>('idle');
  const [plateErrorMessage, setPlateErrorMessage] = useState<string | null>(
    null,
  );

  const feedCacheRef = useRef<Partial<Record<PeriodKey, CachedFeedEntry>>>({});
  const activeRequestRef = useRef<ActiveRequestState | null>(null);
  const requestIdRef = useRef(0);
  const latestPeriodRef = useRef<PeriodKey>(DEFAULT_PERIOD);
  const plateControllerRef = useRef<AbortController | null>(null);
  const focusNonceRef = useRef(0);

  const loadPeriodFeed = useCallback(
    async (targetPeriod: PeriodKey, forceRefresh: boolean) => {
      if (!forceRefresh) {
        const cached = feedCacheRef.current[targetPeriod];
        if (cached && Date.now() - cached.cachedAtMs < CACHE_TTL_MS) {
          if (activeRequestRef.current) {
            activeRequestRef.current.controller.abort();
            activeRequestRef.current = null;
          }
          requestIdRef.current += 1;
          setIsFetching(false);
          setErrorMessage(null);
          setRawFeed(cached.data);
          setIsUsingCache(true);
          setStatus(cached.data.items.length > 0 ? 'success' : 'empty');
          return;
        }
      } else if (
        activeRequestRef.current &&
        activeRequestRef.current.period === targetPeriod &&
        !activeRequestRef.current.controller.signal.aborted
      ) {
        return;
      }

      if (activeRequestRef.current) {
        activeRequestRef.current.controller.abort();
        activeRequestRef.current = null;
      }

      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      const controller = new AbortController();
      activeRequestRef.current = {
        period: targetPeriod,
        controller,
        requestId,
      };

      setIsFetching(true);
      setIsUsingCache(false);
      setStatus('loading');
      setErrorMessage(null);

      try {
        const periodOption = getPeriodOption(targetPeriod);
        const response = await fetch(periodOption.url, {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error(`USGS 응답 오류 (HTTP ${response.status})`);
        }

        const rawJson: unknown = await response.json();
        const receivedAt = Date.now();
        const parsed = parseUsgsGeoJson(rawJson, receivedAt);

        if (controller.signal.aborted) {
          return;
        }

        feedCacheRef.current[targetPeriod] = {
          data: parsed,
          cachedAtMs: receivedAt,
        };

        if (
          requestId !== requestIdRef.current ||
          latestPeriodRef.current !== targetPeriod
        ) {
          return;
        }

        setRawFeed(parsed);
        setIsUsingCache(false);
        setStatus(parsed.items.length > 0 ? 'success' : 'empty');
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (
          requestId !== requestIdRef.current ||
          latestPeriodRef.current !== targetPeriod
        ) {
          return;
        }

        delete feedCacheRef.current[targetPeriod];
        setRawFeed(null);
        setIsUsingCache(false);
        setStatus('error');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : '네트워크 오류로 지진 자료를 불러오지 못했습니다.',
        );
      } finally {
        if (activeRequestRef.current?.requestId === requestId) {
          activeRequestRef.current = null;
          setIsFetching(false);
        }
      }
    },
    [],
  );

  const loadPlateBoundariesIfNeeded = useCallback(async () => {
    if (plateBoundaries) {
      setPlateStatus('ready');
      return;
    }

    if (
      plateControllerRef.current &&
      !plateControllerRef.current.signal.aborted
    ) {
      return;
    }

    const controller = new AbortController();
    plateControllerRef.current = controller;
    setPlateStatus('loading');
    setPlateErrorMessage(null);

    try {
      const collection = await fetchAllPlateBoundaries(controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setPlateBoundaries(collection);
      setPlateStatus('ready');
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setPlateBoundaries(null);
      setPlateStatus('error');
      setPlateErrorMessage(
        err instanceof Error
          ? err.message
          : '네트워크 오류로 판 경계 자료를 불러오지 못했습니다.',
      );
    } finally {
      if (plateControllerRef.current === controller) {
        plateControllerRef.current = null;
      }
    }
  }, [plateBoundaries]);

  useEffect(() => {
    void loadPeriodFeed(DEFAULT_PERIOD, false);

    return () => {
      if (activeRequestRef.current) {
        activeRequestRef.current.controller.abort();
        activeRequestRef.current = null;
      }
      if (plateControllerRef.current) {
        plateControllerRef.current.abort();
        plateControllerRef.current = null;
      }
    };
  }, [loadPeriodFeed]);

  const handleTogglePlateBoundaries = () => {
    const nextShow = !showPlateBoundaries;
    setShowPlateBoundaries(nextShow);
    if (nextShow && !plateBoundaries && plateStatus !== 'loading') {
      void loadPlateBoundariesIfNeeded();
    }
  };

  const handleTogglePlateType = (key: PlateBoundaryTypeKey) => {
    if (!showPlateBoundaries) {
      return;
    }
    setVisiblePlateTypes((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handlePeriodChange = (nextPeriod: PeriodKey) => {
    latestPeriodRef.current = nextPeriod;
    setPeriod(nextPeriod);
    if (nextPeriod !== period || status === 'error') {
      void loadPeriodFeed(nextPeriod, false);
    }
  };

  const handleResetFilters = () => {
    const periodChanged = period !== DEFAULT_PERIOD || status === 'error';
    latestPeriodRef.current = DEFAULT_PERIOD;
    setPeriod(DEFAULT_PERIOD);
    setMinMagnitude(DEFAULT_MIN_MAGNITUDE);
    setDepthFilter(DEFAULT_DEPTH_FILTER);
    if (periodChanged) {
      void loadPeriodFeed(DEFAULT_PERIOD, false);
    }
  };

  const handleRefresh = () => {
    void loadPeriodFeed(period, true);
  };

  const handleViewChange = useCallback((nextView: MapViewState) => {
    setViewState(nextView);
  }, []);

  const handleSelectEarthquakeFromMap = useCallback((eq: EarthquakeItem) => {
    setSelectedEarthquake(eq);
  }, []);

  const handleSelectEarthquakeFromList = useCallback((eq: EarthquakeItem) => {
    setSelectedEarthquake(eq);
    focusNonceRef.current += 1;
    setFocusRequest({
      earthquakeId: eq.id,
      nonce: focusNonceRef.current,
    });
    setMobileView('map');
  }, []);

  const handleResetView = () => {
    setResetCount((prev) => prev + 1);
  };

  const currentPeriodOption = useMemo(() => getPeriodOption(period), [period]);
  const currentDepthLabel = useMemo(
    () => getDepthFilterLabel(depthFilter),
    [depthFilter],
  );

  const filteredEarthquakes = useMemo(() => {
    if (!rawFeed) {
      return [];
    }
    return filterEarthquakes(rawFeed.items, minMagnitude, depthFilter);
  }, [rawFeed, minMagnitude, depthFilter]);

  const visibleSelectedEarthquake = useMemo(() => {
    if (!selectedEarthquake) {
      return null;
    }
    return (
      filteredEarthquakes.find((item) => item.id === selectedEarthquake.id) ??
      null
    );
  }, [selectedEarthquake, filteredEarthquakes]);

  const maxValidMagnitude = useMemo(
    () => getMaxValidMagnitude(filteredEarthquakes),
    [filteredEarthquakes],
  );

  const hasNegativeDepth = useMemo(
    () =>
      filteredEarthquakes.some(
        (eq) => eq.depthKm !== null && eq.depthKm < 0,
      ),
    [filteredEarthquakes],
  );

  const hasMissingMagnitude = useMemo(
    () => filteredEarthquakes.some((eq) => eq.magnitude === null),
    [filteredEarthquakes],
  );

  const selectedDepthStyle = visibleSelectedEarthquake
    ? getDepthVisualStyle(visibleSelectedEarthquake.depthKm)
    : null;

  const isDefaultFilter =
    period === DEFAULT_PERIOD &&
    minMagnitude === DEFAULT_MIN_MAGNITUDE &&
    depthFilter === DEFAULT_DEPTH_FILTER;

  const validatedPlateServiceUrl = validateUsgsHttpsUrl(
    PLATE_BOUNDARY_SERVICE_URL,
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <header className="flex flex-col gap-3 border-b border-slate-200 pb-5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-sky-700">
            <Globe2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>중학교 과학 · 지진과 판의 경계 탐구</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-700">
              USGS {currentPeriodOption.label} · 규모 2.5 이상 자료
            </span>
          </div>
          <h1 className="max-w-2xl text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance] sm:text-3xl">
            나는 지구의 왕이다
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
            미국 지질조사국(USGS)이 공개한 규모 2.5 이상 지진 관측 자료와 판 경계
            참고 자료를 세계지도·요약·목록으로 함께 살펴볼 수 있습니다.
          </p>
        </header>

        <section
          aria-label="지진 검색 조건 및 판 경계 표시 설정"
          className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-600">기간</span>
                <div
                  role="group"
                  aria-label="기간 선택"
                  className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
                >
                  {PERIOD_OPTIONS.map((option) => {
                    const isActive = period === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handlePeriodChange(option.key)}
                        className={`min-h-[38px] whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm ${
                          isActive
                            ? 'bg-sky-700 text-white'
                            : 'text-slate-700 hover:bg-white hover:text-slate-900'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="min-magnitude-select"
                  className="text-xs font-medium text-slate-600"
                >
                  최소 규모 (2.5 이상)
                </label>
                <select
                  id="min-magnitude-select"
                  value={minMagnitude}
                  onChange={(event) =>
                    setMinMagnitude(Number(event.target.value))
                  }
                  className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
                >
                  {MIN_MAGNITUDE_OPTIONS.map((mag) => (
                    <option key={mag} value={mag}>
                      규모 {mag.toFixed(1)} 이상
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="depth-filter-select"
                  className="text-xs font-medium text-slate-600"
                >
                  깊이 구간
                </label>
                <select
                  id="depth-filter-select"
                  value={depthFilter}
                  onChange={(event) =>
                    setDepthFilter(event.target.value as DepthFilterKey)
                  }
                  className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
                >
                  {DEPTH_FILTER_OPTIONS.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              disabled={isDefaultFilter}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              <FilterX className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>조건 초기화</span>
            </button>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={showPlateBoundaries}
                onClick={handleTogglePlateBoundaries}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-4 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm ${
                  showPlateBoundaries
                    ? 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800'
                }`}
              >
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  판 경계 표시: {showPlateBoundaries ? '켜짐' : '꺼짐'}
                </span>
              </button>

              <fieldset
                disabled={!showPlateBoundaries}
                aria-disabled={!showPlateBoundaries}
                className={`flex flex-wrap items-center gap-x-4 gap-y-2 transition-opacity ${
                  showPlateBoundaries ? 'opacity-100' : 'opacity-50'
                }`}
              >
                <legend className="sr-only">판 경계 종류별 표시 선택</legend>
                {PLATE_BOUNDARY_STYLES.map((style) => (
                  <label
                    key={style.key}
                    className={`inline-flex min-h-[36px] items-center gap-2 text-xs font-medium sm:text-sm ${
                      showPlateBoundaries
                        ? 'cursor-pointer text-slate-800'
                        : 'cursor-not-allowed text-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={visiblePlateTypes[style.key]}
                      onChange={() => handleTogglePlateType(style.key)}
                      disabled={!showPlateBoundaries}
                      className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                    />
                    <span className="whitespace-nowrap">{style.label}</span>
                  </label>
                ))}
              </fieldset>
            </div>
          </div>

          <div className="flex flex-col gap-1 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:text-sm">
            <div>
              현재 조건:{' '}
              <strong className="font-semibold text-slate-900">
                {currentPeriodOption.label} · 최소 규모{' '}
                <span className="font-mono tabular-nums">
                  {minMagnitude.toFixed(1)}
                </span>{' '}
                이상 · 깊이 {currentDepthLabel}
              </strong>
            </div>

            {status !== 'loading' && status !== 'error' && rawFeed !== null && (
              <div>
                조건에 맞는 지진{' '}
                <strong className="font-mono font-semibold text-sky-800 tabular-nums">
                  {filteredEarthquakes.length}
                </strong>
                건{' '}
                <span className="text-xs text-slate-500">
                  (현재 지도 화면 안쪽만이 아니라 선택한 조건 전체 기준)
                </span>
              </div>
            )}
          </div>
        </section>

        <EarthquakeSummaryCards earthquakes={filteredEarthquakes} />

        <div className="flex items-center justify-between gap-2 lg:hidden">
          <div
            role="tablist"
            aria-label="모바일 화면 전환"
            className="grid w-full grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileView === 'map'}
              onClick={() => setMobileView('map')}
              className={`inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                mobileView === 'map'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>지도 보기</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mobileView === 'list'}
              onClick={() => setMobileView('list')}
              className={`inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                mobileView === 'list'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <List className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                목록 보기 ({filteredEarthquakes.length})
              </span>
            </button>
          </div>
        </div>

        <section
          aria-label="세계지도 탐구 영역"
          className={`flex-col gap-3 ${
            mobileView === 'map' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 sm:text-sm">
              <span>
                중심 위치{' '}
                <strong className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatCoordinate(viewState.lat, 'N', 'S')},{' '}
                  {formatCoordinate(viewState.lng, 'E', 'W')}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                확대 수준{' '}
                <strong className="font-mono font-medium text-slate-900 tabular-nums">
                  {viewState.zoom}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetView}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>처음 위치로</span>
              </button>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isFetching}
                aria-busy={isFetching}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:bg-sky-400 sm:text-sm"
              >
                <RefreshCw
                  className={`h-4 w-4 shrink-0 ${isFetching ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isFetching ? '불러오는 중...' : '데이터 새로고침'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start">
            <WorldMap
              earthquakes={filteredEarthquakes}
              plateBoundaries={plateBoundaries}
              showPlateBoundaries={showPlateBoundaries}
              visiblePlateTypes={visiblePlateTypes}
              focusRequest={focusRequest}
              onViewChange={handleViewChange}
              onSelectEarthquake={handleSelectEarthquakeFromMap}
              resetTrigger={resetCount}
            />

            <MapLegend
              maxValidMagnitude={maxValidMagnitude}
              hasNegativeDepth={hasNegativeDepth}
              hasMissingMagnitude={hasMissingMagnitude}
            />
          </div>
        </section>

        {visibleSelectedEarthquake && selectedDepthStyle && (
          <section
            aria-label="선택한 지진 상세 정보"
            className={`rounded-xl border border-slate-200 bg-white p-5 sm:p-6 ${
              mobileView === 'map' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-sky-700">
                    선택한 지진 상세 정보
                  </span>
                  <h2 className="text-base font-semibold text-slate-900 sm:text-lg">
                    {visibleSelectedEarthquake.place ?? '위치 설명 정보가 없습니다.'}
                  </h2>
                </div>

                {visibleSelectedEarthquake.detailUrl ? (
                  <a
                    href={visibleSelectedEarthquake.detailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-sky-700 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
                  >
                    <span>USGS 상세 페이지 보기</span>
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-500 sm:text-sm">
                    유효한 USGS 상세 페이지 링크가 없습니다.
                  </span>
                )}
              </div>

              <dl className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-slate-500">규모</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {visibleSelectedEarthquake.magnitude !== null
                      ? visibleSelectedEarthquake.magnitude.toFixed(1)
                      : '값 없음'}
                    {visibleSelectedEarthquake.magType !== null && (
                      <span className="ml-1.5 font-sans text-xs font-normal text-slate-600">
                        ({visibleSelectedEarthquake.magType})
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-slate-500">깊이 및 구간</dt>
                  <dd className="flex flex-col gap-0.5 font-mono font-medium text-slate-900 tabular-nums">
                    <span>
                      {visibleSelectedEarthquake.depthKm !== null
                        ? `${visibleSelectedEarthquake.depthKm.toFixed(1)} km`
                        : '값 없음'}
                    </span>
                    <span className="flex items-center gap-1.5 font-sans text-xs font-normal text-slate-600">
                      <span
                        aria-hidden="true"
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border"
                        style={{
                          backgroundColor: selectedDepthStyle.fillColor,
                          borderColor: selectedDepthStyle.strokeColor,
                        }}
                      />
                      <span>
                        {selectedDepthStyle.label} ({selectedDepthStyle.colorName})
                      </span>
                    </span>
                  </dd>
                </div>

                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-slate-500">좌표 (위도, 경도)</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatCoordinate(visibleSelectedEarthquake.lat, 'N', 'S')},{' '}
                    {formatCoordinate(visibleSelectedEarthquake.lng, 'E', 'W')}
                  </dd>
                </div>

                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-slate-500">발생 시각</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatKstDateTime(visibleSelectedEarthquake.timeMs)}
                  </dd>
                </div>
              </dl>

              {visibleSelectedEarthquake.depthKm !== null &&
                visibleSelectedEarthquake.depthKm < 0 && (
                  <p className="text-xs leading-relaxed text-slate-500">
                    선택한 지진의 음수 깊이는 0으로 바꾸지 않은 원자료 값이며, 관측 기준면(해수면 등)이나 깊이 추정값과 관련될 수 있습니다.
                  </p>
                )}
            </div>
          </section>
        )}

        <div className={mobileView === 'list' ? 'block' : 'hidden lg:block'}>
          <EarthquakeList
            earthquakes={filteredEarthquakes}
            selectedEarthquakeId={visibleSelectedEarthquake?.id ?? null}
            onSelectEarthquake={handleSelectEarthquakeFromList}
            isLoading={status === 'loading'}
            hasError={status === 'error'}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section
            aria-label="지진 데이터 상태 안내"
            aria-live="polite"
            className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            {status === 'loading' && (
              <div className="flex items-start gap-3">
                <Loader2
                  className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-sky-700"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-1">
                  <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                    지진 데이터 불러오는 중
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-600">
                    USGS {currentPeriodOption.label} · 규모 2.5 이상 자료를 가져오고
                    있습니다.
                  </p>
                </div>
              </div>
            )}

            {status !== 'loading' &&
              status !== 'error' &&
              rawFeed !== null &&
              filteredEarthquakes.length > 0 && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <Info
                      className="mt-0.5 h-5 w-5 shrink-0 text-sky-700"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-1">
                      <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                        지진 데이터 연결 완료
                        {isUsingCache && (
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            (임시 캐시 사용 중)
                          </span>
                        )}
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-700">
                        선택한 조건 전체에서{' '}
                        <strong className="font-mono font-semibold text-slate-900 tabular-nums">
                          {filteredEarthquakes.length}
                        </strong>
                        건의 지진을 지도에 표시했습니다
                        <span className="text-slate-500">
                          {' '}
                          (수신 유효 지진{' '}
                          <strong className="font-mono font-medium text-slate-700 tabular-nums">
                            {rawFeed.items.length}
                          </strong>
                          건 중 · 좌표 이상 제외{' '}
                          <strong className="font-mono font-medium text-slate-700 tabular-nums">
                            {rawFeed.excludedInvalidCoordCount}
                          </strong>
                          건).
                        </span>
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-slate-500">USGS 데이터 생성 시각</dt>
                      <dd className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatKstDateTime(rawFeed.generatedAtMs)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-slate-500">앱에서 마지막으로 받은 시각</dt>
                      <dd className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatKstDateTime(rawFeed.fetchedAtMs)}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

            {status !== 'loading' &&
              status !== 'error' &&
              rawFeed !== null &&
              filteredEarthquakes.length === 0 && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <Info
                      className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-1">
                      <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                        조건에 맞는 지진 0건
                        {isUsingCache && (
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            (임시 캐시 사용 중)
                          </span>
                        )}
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-700">
                        현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를
                        낮춰 보세요.
                      </p>
                      <p className="text-xs text-slate-500">
                        기간({currentPeriodOption.label}) 전체 수신 유효 지진{' '}
                        <span className="font-mono tabular-nums">
                          {rawFeed.items.length}
                        </span>
                        건 · 좌표 이상 제외{' '}
                        <span className="font-mono tabular-nums">
                          {rawFeed.excludedInvalidCoordCount}
                        </span>
                        건
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-slate-500">USGS 데이터 생성 시각</dt>
                      <dd className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatKstDateTime(rawFeed.generatedAtMs)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-slate-500">앱에서 마지막으로 받은 시각</dt>
                      <dd className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatKstDateTime(rawFeed.fetchedAtMs)}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

            {status === 'error' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-1">
                    <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                      지진 데이터 네트워크 연결 실패
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-700">
                      USGS {currentPeriodOption.label} 자료를 가져오지 못해 지도에
                      표시할 수 없습니다. 잠시 후 ‘데이터 새로고침’ 버튼을 눌러 주세요.
                    </p>
                    {errorMessage && (
                      <p className="text-xs text-red-700">{errorMessage}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          <section
            aria-label="판 경계 레이어 상태 및 출처 안내"
            aria-live="polite"
            className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <div className="flex flex-col gap-3">
              {plateStatus === 'idle' && (
                <div className="flex items-start gap-3">
                  <Layers
                    className="mt-0.5 h-5 w-5 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-1">
                    <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                      판 경계 레이어 (꺼짐)
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-600">
                      상단의 ‘판 경계 표시’ 버튼을 켜면 USGS 판 경계 자료를 불러와
                      지진 원 아래에 겹쳐 볼 수 있습니다.
                    </p>
                  </div>
                </div>
              )}

              {plateStatus === 'loading' && (
                <div className="flex items-start gap-3">
                  <Loader2
                    className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-sky-700"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-1">
                    <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                      판 경계 자료 불러오는 중
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-600">
                      USGS Tectonic Plate Boundaries 레이어를 가져오고 있습니다.
                      불러오는 동안에도 지진 지도와 필터를 계속 사용할 수 있습니다.
                    </p>
                  </div>
                </div>
              )}

              {plateStatus === 'ready' && plateBoundaries !== null && (
                <div className="flex items-start gap-3">
                  <Layers
                    className="mt-0.5 h-5 w-5 shrink-0 text-sky-700"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-1">
                    <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                      판 경계 레이어 준비 완료 (
                      {showPlateBoundaries ? '표시 중' : '숨김'})
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-700">
                      총{' '}
                      <strong className="font-mono font-semibold text-slate-900 tabular-nums">
                        {plateBoundaries.features.length}
                      </strong>
                      개의 판 경계 선 자료를 보관하고 있으며, 켜고 끌 때 다시 요청하지
                      않고 재사용합니다. 경계선을 누르면 이름(NAME)과 경계 종류를
                      확인할 수 있습니다.
                    </p>
                  </div>
                </div>
              )}

              {plateStatus === 'error' && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <AlertCircle
                      className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-1">
                      <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                        판 경계 자료를 불러오지 못했습니다
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-700">
                        판 경계 없이도 기존 지진 지도와 필터는 정상적으로 사용할 수
                        있습니다.
                      </p>
                      {plateErrorMessage && (
                        <p className="text-xs text-red-700">
                          {plateErrorMessage}
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => void loadPlateBoundariesIfNeeded()}
                      className="inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                    >
                      <RefreshCw
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>판 경계 다시 불러오기</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-500">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  자료 출처:{' '}
                  <strong className="font-medium text-slate-700">
                    USGS Tectonic Plate Boundaries
                  </strong>{' '}
                  · 원자료{' '}
                  <strong className="font-medium text-slate-700">
                    Peter Bird (2003)
                  </strong>
                </span>
                {validatedPlateServiceUrl && (
                  <a
                    href={validatedPlateServiceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900"
                  >
                    <span>공식 서비스 보기</span>
                    <ExternalLink
                      className="h-3 w-3 shrink-0"
                      aria-hidden="true"
                    />
                  </a>
                )}
              </div>
              <p>
                판 경계는 참고 모델입니다. 지진은 판 내부에서도 발생할 수 있으며, 이
                지도는 미래 지진을 예측하지 않습니다.
              </p>
            </div>
          </section>
        </div>

        <ClassroomInquiryPanel />
      </main>
    </div>
  );
}
