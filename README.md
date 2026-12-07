# 나는 지구의 왕이다 (중학교 과학 지진·판 경계 탐구 웹앱)

중학교 과학 수업에서 세계지도 위의 지진 분포와 판의 경계를 함께 관찰하고 탐구할 수 있는 React + Vite 기반 정적 웹앱입니다. 별도의 백엔드 서버, 데이터베이스, 로그인, 생성형 AI SDK나 API 키 없이 브라우저만으로 동작합니다.

## 주요 기능

- **세계지도 탐색**: Leaflet과 OpenStreetMap 타일을 사용한 이동·확대·축소 지원
- **USGS 지진 데이터 연동**: 최근 24시간 / 최근 7일 / 최근 30일(규모 2.5 이상) 피드 조회 및 기간별 임시 캐시, 수동 새로고침
- **시각화 및 필터링**: 규모별 원 크기·깊이 구간별 색상 구분, 최소 규모(2.5~7.0) 및 깊이 구간 필터, 요약 카드, 정렬·더 보기 목록
- **판 경계 레이어**: 필요 시 켜서 지진 원 아래에 겹쳐 보는 USGS 판 경계(수렴·발산·보존·기타/미분류)
- **수업에서 탐구하기**: 관찰 → 예상 → 비교 → 설명 흐름의 5가지 고정 탐구 활동(학생용 질문 및 펼치기식 교사용 해설)

## 데이터 출처

- **지진 목록**: [USGS Earthquake Hazards Program GeoJSON Summary Feeds](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) (`2.5_day`, `2.5_week`, `2.5_month`)
- **판 경계**: [USGS Tectonic Plate Boundaries MapServer](https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer) · 원자료 Peter Bird (2003)
- **배경 지도**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (`© OpenStreetMap contributors`)

## 로컬 실행 및 빌드 명령

```bash
npm install
npm run dev      # 개발 서버 실행 (포트 3000)
npm run lint     # TypeScript 타입 검사 (tsc --noEmit)
npm run build    # 프로덕션 정적 파일 생성 (dist/)
```

## Netlify 배포 설정

저장소 루트의 `netlify.toml`에 다음 설정이 포함되어 있습니다.

- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **환경 변수**: 필요 없음 (`.env` 파일을 생성하거나 올릴 필요 없음)

## 자료의 한계 및 주의사항

- 표시되는 지진은 선택한 최근 기간(24시간·7일·30일) 내 규모 2.5 이상 관측 자료이며, 전 세계 모든 지진을 빠짐없이 나타내는 것은 아닙니다.
- 원의 크기 식은 시각적 비교를 위한 표현이며 실제 에너지 비율이나 피해 반경을 뜻하지 않습니다.
- 깊이 색상은 위험 등급이 아니라 발생 깊이 구간을 구분하기 위한 것입니다.
- 판 경계는 참고 모델이며, 지진은 판 내부에서도 발생할 수 있습니다. 이 지도는 특정 지역의 안전도를 판별하거나 미래 지진을 예측하지 않습니다.
