import {useState} from 'react';
import {BookOpen, ChevronDown, ChevronUp} from 'lucide-react';

interface InquiryActivity {
  id: string;
  title: string;
  stageLabel: string;
  operationGuide?: string;
  studentQuestion: string;
  followUpAction?: string;
  teacherExplanation?: string;
}

const INQUIRY_ACTIVITIES: InquiryActivity[] = [
  {
    id: 'activity-1',
    title: '활동 1. 경계 예상하기',
    stageLabel: '관찰 · 예상 → 비교',
    operationGuide:
      '최근 30일 · 최소 규모 2.5 · 깊이 전체 · 판 경계 끄기 상태로 지도를 살펴봅니다.',
    studentQuestion:
      '지진이 모여 있는 곳은 어떤 모양인가? 이 분포를 보고 판 경계를 어디에 그릴 수 있을까?',
    followUpAction:
      '스스로 경계를 예상해 본 뒤, 상단의 ‘판 경계 표시’를 켜고 예상한 위치와 실제 판 경계선을 비교해 보세요.',
  },
  {
    id: 'activity-2',
    title: '활동 2. 예외 찾기',
    stageLabel: '관찰 → 비교',
    operationGuide: '판 경계를 켜고 지도를 확대해 경계선 주변과 대륙·해양 내부를 함께 살펴봅니다.',
    studentQuestion: '모든 지진이 표시된 판 경계선 위에 있는가?',
    teacherExplanation:
      '판 내부 지진도 있으며 경계 모델의 단순화, 위치 추정과 지도 축척의 영향도 함께 고려해야 한다.',
  },
  {
    id: 'activity-3',
    title: '활동 3. 깊이 비교하기',
    stageLabel: '관찰 → 비교',
    operationGuide:
      '판 경계를 켠 상태에서 수렴 경계를 관찰하고, 깊이 필터(70km 미만, 70~300km 미만, 300km 이상)를 번갈아 바꿔 봅니다.',
    studentQuestion: '얕은 지진과 깊은 지진은 같은 곳에 분포하는가?',
    teacherExplanation:
      '섭입 지역에서 깊이 분포를 비교할 수 있지만, 최근 자료에 깊은 지진이 충분하지 않을 수 있다. 원하는 패턴이 보이지 않는 경우도 관찰 결과로 기록한다.',
  },
  {
    id: 'activity-4',
    title: '활동 4. 규모 조건 바꾸기',
    stageLabel: '비교 → 설명',
    operationGuide: '같은 기간을 유지한 채 최소 규모 필터를 2.5와 4.5로 바꾸어 비교합니다.',
    studentQuestion: '조건을 바꾸니 무엇이 보이고 무엇이 사라지는가?',
    teacherExplanation: '필터 조건은 우리가 관찰하는 자료의 범위를 바꾼다.',
  },
  {
    id: 'activity-5',
    title: '활동 5. 자료의 한계 찾기',
    stageLabel: '설명',
    studentQuestion:
      '오늘 화면만으로 어느 지역이 가장 안전한지 또는 다음 지진이 어디서 날지 알 수 있는가?',
    teacherExplanation:
      '짧은 기간의 사건 분포만으로 안전도나 미래 지진을 판단할 수 없다.',
  },
];

const ACTIVITIES_WITH_EXPLANATION = INQUIRY_ACTIVITIES.filter(
  (item) => Boolean(item.teacherExplanation),
).map((item) => item.id);

export function ClassroomInquiryPanel() {
  const [openTeacherIds, setOpenTeacherIds] = useState<Record<string, boolean>>(
    {},
  );

  const allExpanded = ACTIVITIES_WITH_EXPLANATION.every(
    (id) => openTeacherIds[id],
  );

  const handleToggleOne = (id: string) => {
    setOpenTeacherIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleToggleAll = () => {
    const nextValue = !allExpanded;
    const nextState: Record<string, boolean> = {};
    for (const id of ACTIVITIES_WITH_EXPLANATION) {
      nextState[id] = nextValue;
    }
    setOpenTeacherIds(nextState);
  };

  return (
    <section
      aria-labelledby="classroom-inquiry-heading"
      className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-sky-700">
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>탐구 순서: 관찰 → 예상 → 비교 → 설명</span>
          </div>
          <h2
            id="classroom-inquiry-heading"
            className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl"
          >
            수업에서 탐구하기
          </h2>
          <p className="max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
            각 활동의 조작 안내에 따라 위의 지도와 필터를 직접 바꾼 뒤 학생용 질문에
            답해 보세요. 교사용 해설은 필요할 때 펼쳐 확인할 수 있습니다.
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleAll}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
        >
          {allExpanded ? (
            <>
              <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>교사용 해설 모두 접기</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>교사용 해설 모두 펼치기</span>
            </>
          )}
        </button>
      </div>

      <ol className="flex flex-col divide-y divide-slate-200">
        {INQUIRY_ACTIVITIES.map((activity) => {
          const isOpen = Boolean(openTeacherIds[activity.id]);
          const explanationRegionId = `${activity.id}-teacher-explanation`;

          return (
            <li
              key={activity.id}
              className="flex flex-col gap-3 py-5 first:pt-1 last:pb-1"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">
                  {activity.title}
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  {activity.stageLabel}
                </span>
              </div>

              {activity.operationGuide && (
                <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                  <span className="font-semibold text-slate-700">조작 안내</span>
                  <span aria-hidden="true" className="mx-1.5 text-slate-300">
                    ·
                  </span>
                  <span>{activity.operationGuide}</span>
                </p>
              )}

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold text-sky-800">학생용 질문</p>
                <p className="mt-1 text-sm font-medium leading-relaxed text-slate-900 sm:text-base">
                  {activity.studentQuestion}
                </p>
                {activity.followUpAction && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {activity.followUpAction}
                  </p>
                )}
              </div>

              {activity.teacherExplanation && (
                <div className="flex flex-col items-start gap-2">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={explanationRegionId}
                    onClick={() => handleToggleOne(activity.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                  >
                    {isOpen ? (
                      <>
                        <ChevronUp
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>교사용 해설 접기</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>교사용 해설 펼치기</span>
                      </>
                    )}
                  </button>

                  {isOpen && (
                    <div
                      id={explanationRegionId}
                      className="w-full rounded-lg border border-amber-200 bg-amber-50/70 p-4"
                    >
                      <p className="text-xs font-semibold text-amber-900">
                        교사용 해설
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-800 sm:text-sm">
                        {activity.teacherExplanation}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
