import {PLATE_BOUNDARY_STYLES} from '../utils/plateBoundaries';
import {
  DEPTH_LEGEND_ITEMS,
  MAGNITUDE_LEGEND_SAMPLES,
  getMagnitudeRadius,
} from '../utils/usgs';

interface MapLegendProps {
  maxValidMagnitude: number | null;
  hasNegativeDepth: boolean;
  hasMissingMagnitude: boolean;
}

export function MapLegend({
  maxValidMagnitude,
  hasNegativeDepth,
  hasMissingMagnitude,
}: MapLegendProps) {
  return (
    <aside
      aria-label="지진 및 판 경계 범례"
      className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-5"
    >
      <section aria-labelledby="depth-legend-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="depth-legend-heading"
            className="text-sm font-semibold text-slate-900"
          >
            지진 깊이 원 색 범례
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            원의 색상은 위험 등급이 아니라 지진이 일어난 깊이 구간을 나타냅니다.
          </p>
        </div>

        <ul className="flex flex-col gap-2.5">
          {DEPTH_LEGEND_ITEMS.map((item) => (
            <li
              key={item.key}
              className="flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border-[1.5px]"
                  style={{
                    backgroundColor: item.fillColor,
                    borderColor: item.strokeColor,
                  }}
                />
                <span className="font-medium text-slate-800">{item.label}</span>
              </div>
              <span className="shrink-0 text-xs text-slate-500">
                {item.colorName}
              </span>
            </li>
          ))}
        </ul>

        <p className="text-xs leading-relaxed text-slate-500">
          {hasNegativeDepth
            ? '현재 자료에는 음수(-) 깊이 값이 포함되어 있습니다. 음수 깊이는 0으로 바꾸지 않고 원자료 그대로 표시하며, 관측 기준면(해수면 등)이나 깊이 추정값과 관련될 수 있습니다.'
            : '원자료에 음수(-) 깊이가 있는 경우 0으로 바꾸지 않고 그대로 표시하며, 관측 기준면이나 추정값과 관련될 수 있습니다.'}
        </p>
      </section>

      <div className="border-t border-slate-200" />

      <section aria-labelledby="magnitude-legend-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="magnitude-legend-heading"
            className="text-sm font-semibold text-slate-900"
          >
            지진 규모 원 크기 범례
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            규모는 지진의 크기를 나타내는 값이고, 진도는 장소에 따라 달라지는 흔들림의 정도입니다.
          </p>
        </div>

        <div className="grid grid-cols-4 items-end gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-3">
          {MAGNITUDE_LEGEND_SAMPLES.map((mag) => {
            const radius = getMagnitudeRadius(mag);
            const diameter = radius * 2;
            return (
              <div key={mag} className="flex flex-col items-center gap-1.5">
                <div className="flex h-12 items-center justify-center">
                  <svg
                    width={diameter + 4}
                    height={diameter + 4}
                    viewBox={`0 0 ${diameter + 4} ${diameter + 4}`}
                    aria-hidden="true"
                  >
                    <circle
                      cx={(diameter + 4) / 2}
                      cy={(diameter + 4) / 2}
                      r={radius}
                      fill="#94a3b8"
                      fillOpacity={0.35}
                      stroke="#475569"
                      strokeWidth={1.5}
                    />
                  </svg>
                </div>
                <span className="font-mono text-xs font-medium text-slate-800 tabular-nums">
                  {mag.toFixed(1)}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-600">유효한 규모 최댓값</span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {maxValidMagnitude !== null
              ? maxValidMagnitude.toFixed(1)
              : '값 없음'}
          </span>
        </div>

        {hasMissingMagnitude && (
          <p className="text-xs leading-relaxed text-slate-500">
            규모 정보가 없는 항목은 ‘값 없음’으로 표시하며 최댓값 계산에 포함하지 않습니다.
          </p>
        )}

        <p className="text-xs leading-relaxed text-slate-500">
          원의 크기 식은 시각적 비교를 위한 제한된 표현이며, 실제 에너지 비율이나 피해 반경을 뜻하지 않습니다.
        </p>
      </section>

      <div className="border-t border-slate-200" />

      <section aria-labelledby="plate-legend-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="plate-legend-heading"
            className="text-sm font-semibold text-slate-900"
          >
            판 경계 선 범례
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            색상과 선 모양을 함께 사용해 경계 종류를 구분합니다.
          </p>
        </div>

        <ul className="flex flex-col gap-2.5">
          {PLATE_BOUNDARY_STYLES.map((style) => (
            <li
              key={style.key}
              className="flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div className="flex items-center gap-2.5">
                <svg
                  width="34"
                  height="12"
                  viewBox="0 0 34 12"
                  className="shrink-0"
                  aria-hidden="true"
                >
                  <line
                    x1="1"
                    y1="6"
                    x2="33"
                    y2="6"
                    stroke={style.color}
                    strokeWidth={style.weight}
                    strokeDasharray={style.dashArray}
                    strokeLinecap="butt"
                  />
                </svg>
                <span className="font-medium text-slate-800">{style.label}</span>
              </div>
              <span className="shrink-0 text-xs text-slate-500">
                {style.lineDescription}
              </span>
            </li>
          ))}
        </ul>

        <p className="text-xs leading-relaxed text-slate-500">
          판 경계는 참고 모델입니다. 지진은 판 내부에서도 발생할 수 있으며, 이 지도는 미래 지진을 예측하지 않습니다.
        </p>
      </section>
    </aside>
  );
}
