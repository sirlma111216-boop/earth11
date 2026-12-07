import {useMemo} from 'react';
import type {EarthquakeItem} from '../types/earthquake';
import {
  DEPTH_LEGEND_ITEMS,
  getDepthCategory,
  getMaxValidMagnitude,
} from '../utils/usgs';

interface EarthquakeSummaryCardsProps {
  earthquakes: EarthquakeItem[];
}

export function EarthquakeSummaryCards({
  earthquakes,
}: EarthquakeSummaryCardsProps) {
  const summary = useMemo(() => {
    const counts = {
      shallow: 0,
      intermediate: 0,
      deep: 0,
      unknown: 0,
    };
    let missingMagnitudeCount = 0;

    for (const eq of earthquakes) {
      const depthCat = getDepthCategory(eq.depthKm);
      counts[depthCat] += 1;
      if (eq.magnitude === null || !Number.isFinite(eq.magnitude)) {
        missingMagnitudeCount += 1;
      }
    }

    const maxMagnitude =
      earthquakes.length > 0 ? getMaxValidMagnitude(earthquakes) : null;

    return {
      totalCount: earthquakes.length,
      maxMagnitude,
      missingMagnitudeCount,
      counts,
    };
  }, [earthquakes]);

  return (
    <section
      aria-label="선택 조건 지진 요약"
      className="grid grid-cols-1 gap-4 md:grid-cols-3"
    >
      <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-5">
        <span className="text-xs font-medium text-slate-600">
          조건에 맞는 지진 수
        </span>
        <div className="flex items-baseline gap-1.5">
          <strong className="font-mono text-2xl font-bold text-slate-900 tabular-nums sm:text-3xl">
            {summary.totalCount}
          </strong>
          <span className="text-sm font-medium text-slate-600">건</span>
        </div>
        <p className="text-xs text-slate-500">
          목록을 일부만 보더라도 선택한 조건 전체 기준 수치입니다.
        </p>
      </div>

      <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-5">
        <span className="text-xs font-medium text-slate-600">최대 규모</span>
        <div className="flex items-baseline gap-1.5">
          <strong className="font-mono text-2xl font-bold text-slate-900 tabular-nums sm:text-3xl">
            {summary.maxMagnitude !== null
              ? summary.maxMagnitude.toFixed(1)
              : '해당 없음'}
          </strong>
        </div>
        <p className="text-xs text-slate-500">
          {summary.totalCount === 0
            ? '조건에 맞는 지진이 없어 최댓값이 없습니다.'
            : summary.missingMagnitudeCount > 0
              ? `규모 정보 없음 ${summary.missingMagnitudeCount}건은 계산에서 제외했습니다.`
              : '유효한 규모 값 중 가장 큰 값입니다.'}
        </p>
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            깊이 구간별 건수
          </span>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            정보 없음 {summary.counts.unknown}건
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          {DEPTH_LEGEND_ITEMS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2"
            >
              <dt className="flex items-center gap-1.5 text-slate-700">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border"
                  style={{
                    backgroundColor: item.fillColor,
                    borderColor: item.strokeColor,
                  }}
                />
                <span className="truncate">
                  {item.key === 'intermediate'
                    ? '70~300km 미만'
                    : item.key === 'unknown'
                      ? '정보 없음'
                      : item.label}
                </span>
              </dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {summary.counts[item.key]}건
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
