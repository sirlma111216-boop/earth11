import {useEffect, useMemo, useState} from 'react';
import {ArrowDownWideNarrow, ChevronDown, MapPin} from 'lucide-react';
import type {EarthquakeItem} from '../types/earthquake';
import {formatKstDateTime, getDepthVisualStyle} from '../utils/usgs';

export type EarthquakeSortKey = 'latest' | 'magnitude';

const PAGE_SIZE = 20;

interface EarthquakeListProps {
  earthquakes: EarthquakeItem[];
  selectedEarthquakeId: string | null;
  onSelectEarthquake: (earthquake: EarthquakeItem) => void;
  isLoading: boolean;
  hasError: boolean;
}

export function EarthquakeList({
  earthquakes,
  selectedEarthquakeId,
  onSelectEarthquake,
  isLoading,
  hasError,
}: EarthquakeListProps) {
  const [sortBy, setSortBy] = useState<EarthquakeSortKey>('latest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [earthquakes, sortBy]);

  const sortedEarthquakes = useMemo(() => {
    const copy = [...earthquakes];
    copy.sort((a, b) => {
      if (sortBy === 'magnitude') {
        const magA = a.magnitude;
        const magB = b.magnitude;
        if (magA === null && magB !== null) return 1;
        if (magA !== null && magB === null) return -1;
        if (magA !== null && magB !== null && magA !== magB) {
          return magB - magA;
        }
      }

      const timeA = a.timeMs;
      const timeB = b.timeMs;
      if (timeA === null && timeB !== null) return 1;
      if (timeA !== null && timeB === null) return -1;
      if (timeA !== null && timeB !== null && timeA !== timeB) {
        return timeB - timeA;
      }
      return a.id.localeCompare(b.id);
    });
    return copy;
  }, [earthquakes, sortBy]);

  const displayedEarthquakes = useMemo(
    () => sortedEarthquakes.slice(0, visibleCount),
    [sortedEarthquakes, visibleCount],
  );

  const remainingCount = sortedEarthquakes.length - displayedEarthquakes.length;

  return (
    <section
      aria-label="조건에 맞는 지진 목록"
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-slate-900">
            지진 목록
          </h2>
          <p className="text-xs text-slate-600 sm:text-sm">
            {hasError ? (
              '지진 자료를 불러오지 못했습니다.'
            ) : isLoading ? (
              '지진 자료를 불러오는 중입니다...'
            ) : (
              <>
                전체{' '}
                <strong className="font-mono font-semibold text-slate-900 tabular-nums">
                  {sortedEarthquakes.length}
                </strong>
                건 중{' '}
                <strong className="font-mono font-semibold text-sky-800 tabular-nums">
                  {displayedEarthquakes.length}
                </strong>
                건을 보고 있습니다. 항목을 선택하면 지도가 해당 위치로 이동합니다.
              </>
            )}
          </p>
        </div>

        <div
          role="group"
          aria-label="목록 정렬 방식"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
        >
          <span className="hidden items-center gap-1 px-2 text-xs text-slate-500 sm:inline-flex">
            <ArrowDownWideNarrow className="h-3.5 w-3.5" aria-hidden="true" />
            정렬
          </span>
          <button
            type="button"
            aria-pressed={sortBy === 'latest'}
            onClick={() => setSortBy('latest')}
            className={`min-h-[36px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
              sortBy === 'latest'
                ? 'bg-sky-700 text-white'
                : 'text-slate-700 hover:bg-white hover:text-slate-900'
            }`}
          >
            최신순
          </button>
          <button
            type="button"
            aria-pressed={sortBy === 'magnitude'}
            onClick={() => setSortBy('magnitude')}
            className={`min-h-[36px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
              sortBy === 'magnitude'
                ? 'bg-sky-700 text-white'
                : 'text-slate-700 hover:bg-white hover:text-slate-900'
            }`}
          >
            규모 큰 순
          </button>
        </div>
      </div>

      {hasError ? (
        <p className="py-6 text-center text-sm text-slate-600">
          네트워크 오류로 목록을 표시할 수 없습니다. 상단의 ‘데이터 새로고침’을 눌러
          다시 시도해 주세요.
        </p>
      ) : isLoading ? (
        <p className="py-6 text-center text-sm text-slate-600">
          지진 목록을 준비하는 중입니다...
        </p>
      ) : sortedEarthquakes.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-600">
          현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를 낮춰 보세요.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {displayedEarthquakes.map((eq) => {
              const depthStyle = getDepthVisualStyle(eq.depthKm);
              const isSelected = selectedEarthquakeId === eq.id;
              return (
                <li key={eq.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectEarthquake(eq)}
                    className={`flex w-full flex-col gap-2 rounded-lg px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
                      isSelected
                        ? 'bg-sky-50'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-start gap-2">
                        <MapPin
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isSelected ? 'text-sky-700' : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="font-medium text-slate-900">
                          {eq.place ?? '위치 설명 정보가 없습니다.'}
                        </span>
                      </div>
                      <span className="pl-6 font-mono text-xs text-slate-500 tabular-nums">
                        {formatKstDateTime(eq.timeMs)}
                      </span>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 pl-6 text-xs sm:pl-0 sm:text-right sm:text-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">규모</span>
                        <strong className="font-mono font-semibold text-slate-900 tabular-nums">
                          {eq.magnitude !== null
                            ? eq.magnitude.toFixed(1)
                            : '값 없음'}
                        </strong>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border"
                          style={{
                            backgroundColor: depthStyle.fillColor,
                            borderColor: depthStyle.strokeColor,
                          }}
                        />
                        <span className="text-slate-500">깊이</span>
                        <span className="font-mono font-medium text-slate-800 tabular-nums">
                          {eq.depthKm !== null
                            ? `${eq.depthKm.toFixed(1)} km`
                            : '정보 없음'}
                        </span>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {remainingCount > 0 && (
            <div className="flex items-center justify-center border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) =>
                    Math.min(sortedEarthquakes.length, prev + PAGE_SIZE),
                  )
                }
                className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-5 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
              >
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  더 보기 ({Math.min(PAGE_SIZE, remainingCount)}건 추가 · 남은{' '}
                  {remainingCount}건)
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
