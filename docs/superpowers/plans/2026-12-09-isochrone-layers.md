# 주요 지역 지하철 소요시간 등시선 레이어 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 역삼·여의도·시청까지 지하철 소요시간을 역 라벨과 10분 간격 색 띠로 보여 주는 잠긴 레이어 3개를 만들고, 앱이 잠긴 레이어를 그림 전용으로 그린다.

**Architecture:** `scripts/isochrone/` 가 transit 그래프(`scripts/transit/build.ts`)로 역 시간을 구하고, 격자 + `turf.isobands` 로 띠를 만들어 Supabase 레이어에 쓴다(`locked: true`).
앱은 `locked` 레이어 도형을 Terra Draw 에 올리지 않고 MapLibre GeoJSON 소스 `locked` 로 그리며, 필터를 건너뛴다. 판정은 순수 함수 `src/lockedLayers.ts` 에 모은다.

**Tech Stack:** Node 22 (.ts 직접 실행), `@turf/turf` 7.4 (`pointGrid`·`isobands`·`simplify`·`truncate`·`distance`), React 19 + MapLibre, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-09-isochrone-layers-design.md`

## Global Constraints

- 지역 데이터: `[{ name: '역삼', code: 'ys' }, { name: '여의도', code: 'yd' }, { name: '시청', code: 'ch' }]` — `scripts/isochrone/targets.ts` 에만 (불변 규칙 6).
- 띠 경계 `[0,10,20,30,40,50,60,70,80,90]` 분 → 띠 9개. 90분 초과·닿는 역 없음은 칠하지 않는다. 역 점도 90분 이하만.
- 면 시간 = `min(walkSeconds(측지거리 m) + 역 초)`, 2km(`WALK_LIMIT_M`) 안 역만. transit 의 `walkSeconds`·`WALK_LIMIT_M` 를 import 해서 쓴다 (재구현 금지).
- 레이어: id `lyr_iso_${code}_${tag}`, 이름 `${name}까지 지하철 소요시간`, `locked: true`, `visible: false`, 스키마 `[]`, `pointRadius` 3.
- 띠 제목 `${name} ${lo}~${hi}분`, properties `{ color }`. 역 제목 `${baseName(역)} ${N}분`, properties `{}`.
- 저장 좌표 소수 6자리. 레이어당 페이로드 목표 < 2MB.
- 쓰기 전에 항상 `--dry-run`. 스크립트는 transit 파일을 수정하지 않는다.
- Windows: 테스트는 `node --test tests/*.test.ts` (따옴표 glob 은 0건으로 통과한 척한다).

## Review Focus

1. 단지에 진입가 필터를 건 채 등시선 레이어를 켠다 → 띠·역·역 라벨이 남아야 한다. (Task 3 `passesFilter` 테스트)
2. 띠 위에 있는 단지 점을 누른다 → 단지 정보 페이지가 열려야 한다. (Task 4 브라우저 확인)
3. 레이어 패널에서 잠긴 레이어를 고른 뒤 점을 찍는다 → 잠기지 않은 레이어에 들어가고 지도에 남아야 한다. (Task 3 `drawTargetId` 테스트)
4. 스크립트를 두 번 돌린다 → 도형이 늘지 않아야 한다(같은 id). (Task 1 id 안정성 테스트)
5. 등시선 레이어 둘을 함께 켜거나 하나를 숨긴다 → 숨긴 것은 안 그려지고 켠 것은 레이어 순서대로. (Task 3 `lockedFeatureCollection` 테스트)

---

### Task 1: 등시선 계산 (순수 함수)

**Files:**
- Create: `scripts/isochrone/targets.ts`, `scripts/isochrone/build.ts`
- Test: `tests/isochrone.test.ts`

**Interfaces:**
- Consumes (`scripts/transit/build.ts`): `Stop`, `baseName`, `walkSeconds(m)`, `WALK_LIMIT_M`, `STOP_PREFIX`, `coord`; `FeatureRow` (`src/db/mappers.ts`).
- Produces:
  - `targets.ts`: `export interface IsoTarget { name: string; code: string }`, `export const ISO_TARGETS: IsoTarget[]`.
  - `build.ts`:
    - `export const BAND_BREAKS = [0,10,20,30,40,50,60,70,80,90]`, `MAX_MIN = 90`, `CELL_KM = 0.2`, `NO_VALUE = 9999`
    - `export const PALETTE: string[]` (9색, 가까운 띠부터) 기본값 `['#081d58','#253494','#225ea8','#1d91c0','#41b6c4','#7fcdbb','#a8dcb5','#d4eeb3','#f0f9c0']` — Task 4 에서 화면 보고 조정 가능
    - `export const isoLayerName = (t: IsoTarget) => \`${t.name}까지 지하철 소요시간\``
    - `export interface TimedStop { stop: Stop; seconds: number }`
    - `export function reachable(stops: Stop[], toTarget: Map<string, number>): TimedStop[]` — `seconds/60 <= MAX_MIN` 인 역만
    - `export function buildStationIndex(stations: TimedStop[]): StationIndex` — 약 2km 버킷 공간 색인(불투명 타입)
    - `export function cellSeconds(point: [number, number], index: StationIndex): number | undefined`
    - `export function reachBbox(stations: TimedStop[]): [number, number, number, number]` — 역 bbox + 사방 2km
    - `export function gridMinutes(bbox, cellKm: number, index: StationIndex): FeatureCollection<Point, { min: number }>` — `pointGrid` + 칸마다 `cellSeconds/60`, 없으면 `NO_VALUE`
    - `export function bandRows(grid, t: IsoTarget, layerId: string, projectId: string, now: string): FeatureRow[]`
    - `export function stationRows(stations: TimedStop[], t: IsoTarget, layerId: string, projectId: string, now: string): FeatureRow[]`

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/isochrone.test.ts`

```ts
const s = (id: string, name: string, lng: number, lat: number): Stop => ({ id, name, lng, lat })

test('cellSeconds: 도보 + 역 최소, 2km 밖 역은 무시', () => {
  const a = s('RS_ACC1_S-1-A', '가', 127.0, 37.5)
  const idx = buildStationIndex([{ stop: a, seconds: 300 }])
  const p = destination([127.0, 37.5], 0.72, 90, { units: 'kilometers' }).geometry.coordinates as [number, number]
  assert.equal(Math.round(cellSeconds(p, idx)!), Math.round(300 + walkSeconds(720)))
  const far = destination([127.0, 37.5], 2.5, 90, { units: 'kilometers' }).geometry.coordinates as [number, number]
  assert.equal(cellSeconds(far, idx), undefined)
})

test('cellSeconds: 두 역 중 합이 작은 쪽', () => { /* 가까운데 느린 역(1800s, 300m) vs 먼데 빠른 역(0s, 1500m) → 0 + walkSeconds(1500) */ })

test('reachable: 90분 초과 역 제외', () => { /* 5399s 포함, 5401s 제외 */ })

test('stationRows: 이름 합치기·최솟값·제목·90분 컷·id 안정', () => {
  const t = { name: '시청', code: 'ch' }
  const st = [
    { stop: s('RS_ACC1_S-1-0151', '시청(1호선)', 126.977, 37.5655), seconds: 0 },
    { stop: s('RS_ACC1_S-1-0201', '시청(2호선)', 126.975, 37.5636), seconds: 30 },
    { stop: s('RS_ACC1_S-1-0222', '강남', 127.0276, 37.4979), seconds: 1500 },
  ]
  const rows = stationRows(st, t, 'L', 'P', 'now')
  assert.deepEqual(rows.map((r) => r.title).sort(), ['강남 25분', '시청 0분'])
  assert.deepEqual(rows.find((r) => r.title === '시청 0분')!.properties, {})
  assert.deepEqual(stationRows(st, t, 'L', 'P', 'later').map((r) => r.id), rows.map((r) => r.id))
  assert.ok(rows.every((r) => r.id.startsWith('ftr_iso_ch_stn_') && r.layer_id === 'L'))
})

test('bandRows: 역 하나 주변 → 0~10…30~40분 띠, 2km 밖은 칠하지 않음', () => {
  const t = { name: '역삼', code: 'ys' }
  const st = [{ stop: s('RS_ACC1_S-1-0221', '역삼', 127.0364, 37.5007), seconds: 0 }]
  const idx = buildStationIndex(st)
  const rows = bandRows(gridMinutes(reachBbox(st), 0.1, idx), t, 'L', 'P', 'now')
  assert.deepEqual(rows.map((r) => r.title), ['역삼 0~10분', '역삼 10~20분', '역삼 20~30분', '역삼 30~40분'])
  assert.equal(rows[0].properties.color, PALETTE[0])
  assert.equal(rows[0].id, 'ftr_iso_ys_band_0')
  const far = destination([127.0364, 37.5007], 2.3, 0, { units: 'kilometers' })
  assert.ok(rows.every((r) => !booleanPointInPolygon(far, r.geometry as Polygon | MultiPolygon)))
  // 좌표 소수 6자리 이하
  assert.ok(JSON.stringify(rows[0].geometry).match(/\.\d{7,}/) === null)
})
```

(walkSeconds(2000m) ≈ 36분이라 30~40 띠까지 나오고 40 이상은 없다.)

- [ ] **Step 2: 실패 확인** — `node --test tests/isochrone.test.ts` → 모듈 없음으로 FAIL

- [ ] **Step 3: `targets.ts`·`build.ts` 구현**
  - 색인: 경위도를 약 2km 버킷(`lat` 0.018°, `lng` 0.0227°)으로 나눈 `Map<string, TimedStop[]>`, 조회는 주변 3×3 버킷 → `turf.distance`(m) ≤ `WALK_LIMIT_M` 만.
  - `bandRows`: `isobands(grid, BAND_BREAKS, { zProperty: 'min' })` → 띠별로 `simplify({ tolerance: 0.0003 })` → `truncate({ precision: 6 })`. 빈 띠(좌표 없음)는 버린다.
    id `ftr_iso_${code}_band_${lo}`, `parent_id: null`, `derived_from: null`, `blocks: []`, geometry 는 isobands 결과 그대로(MultiPolygon).
  - `stationRows`: `baseName` 으로 묶어 최소 초 역 하나, 좌표 `coord(stop)` 를 소수 6자리로, id `ftr_iso_${code}_stn_${그 이름 그룹에서 id 사전순 첫 stop 의 STOP_PREFIX 뒤}` (최소 역이 바뀌어도 id 유지), 분 = `Math.round(seconds/60)`.

- [ ] **Step 4: 통과 확인** — `node --test tests/isochrone.test.ts` → PASS, `node --test tests/*.test.ts` 전체 PASS

- [ ] **Step 5: 커밋** — `git add scripts/isochrone tests/isochrone.test.ts && git commit -m "feat(isochrone): 역·격자 소요시간과 10분 띠 계산"`

---

### Task 2: 등시선 스크립트 (서버 쓰기)

**Files:**
- Create: `scripts/isochrone/run.ts`
- Modify: `CLAUDE.md` (명령 표·스크립트 순서 설명에 한 줄)

**Interfaces:**
- Consumes: Task 1 전부; `readGtfs` (`scripts/transit/gtfs.ts`); `tripSequences`, `boardWaits`, `buildWaitGraph`, `stationSecondsTo`, `targetStops`, `STATION_POINT_RADIUS` (`scripts/transit/build.ts`); `supabaseClient`, `readLayers`, `readLayerFeatures`, `ensureLayer`, `upsertFeatures` (`scripts/lead50/sb.ts`).
- Produces: `node scripts/isochrone/run.ts <projectId> <GTFS_DataSet 경로> [--dry-run]`.

- [ ] **Step 1: `run.ts` 작성** — 흐름은 `scripts/transit/run.ts` 1~2절과 같다 (인자 검사·`.env` 로드·GTFS→그래프, `served` 역만).
  지역마다: `stationSecondsTo(graph, targetStops(stops, t.name))` → `reachable` → 색인 → `gridMinutes(reachBbox, CELL_KM)` → `bandRows` + `stationRows`.
  모두 계산한 뒤에만 쓴다. 레이어: `ensureLayer(sb, projectId, layers, { name: isoLayerName(t), color: '#1e3a8a', visible: false }, \`lyr_iso_${t.code}_${tag}\`, dryRun, () => [])`,
  그다음 `locked !== true || style.pointRadius !== STATION_POINT_RADIUS` 면 `PATCH layers?id=eq.<id>` `{ locked: true, style }` (`ensureLayer` 는 `locked: false` 로 만든다 — 스펙 R8).
  도형 교체: 서버 기존 도형 중 rows 에 없는 id 는 100개씩 DELETE (transit `replaceLayer` 와 같은 방식, 이 파일 안에 둔다).
  리포트(JSON stdout): 지역별 `stations`, `bands: { title, km2 }[]`(`turf.area`/1e6 반올림), `payloadBytes`(rows JSON 길이), `gridCells`, `ms`,
  검산 `ysGangnamMin`(역삼 레이어의 `RS_ACC1_S-1-0222` 분), `dryRun`, `deleted`.

- [ ] **Step 2: dry-run** — `node scripts/isochrone/run.ts 92e81c2e-<전체 uuid> "대중교통GTFS(2025년 기준)/202503_GTFS_DataSet" --dry-run`
  기대: 지역 3개 모두 bands 9개 이하·`ysGangnamMin` 1~3·`payloadBytes` < 2,000,000·예외 없음. 넘으면 `CELL_KM`·simplify 허용오차를 키워 다시.
  (프로젝트 uuid 전체는 `.env` 또는 HANDOFF 기록에서 확인한다.)

- [ ] **Step 3: CLAUDE.md** — 명령 블록에 `node scripts/isochrone/run.ts <projectId> <GTFS_DataSet 경로> [--dry-run]   # 역삼·여의도·시청 등시선 잠긴 레이어 3개. 독립 실행. 스펙 docs/superpowers/specs/2026-12-09-isochrone-layers-design.md` 추가.

- [ ] **Step 4: 커밋** — `git add scripts/isochrone/run.ts CLAUDE.md && git commit -m "feat(isochrone): 등시선 레이어 스크립트"` (아직 실제 쓰기는 하지 않는다 — Task 4 에서 앱 준비 뒤에 쓴다. 잠긴 레이어를 모르는 배포본이 띠를 Terra Draw 에 올리려 하면 거부 경고만 쌓인다.)

---

### Task 3: 앱 — 잠긴 레이어 그림 전용

**Files:**
- Create: `src/lockedLayers.ts`
- Modify: `src/map/MapView.tsx` (load 핸들러 소스·층 추가, Terra Draw 동기화 이펙트, `pointLabels` 이펙트, 새 `locked` 소스 이펙트), `src/store/useStore.ts` (`init`·`removeLayer`·`setActiveLayer`)
- Test: `tests/lockedLayers.test.ts`

**Interfaces:**
- Consumes: `Feature`, `Layer` (`src/types.ts`), `FilterCond`·`matches` (`src/filter.ts`).
- Produces (`src/lockedLayers.ts`):
  - `export function drawTargetId(layers: Layer[], activeId: string | null): string | null` — active 가 있고 잠기지 않았으면 그대로, 아니면 `order` 순 첫 비잠금 레이어, 없으면 `null`.
  - `export function passesFilter(f: Feature, lockedIds: Set<string>, selectedId: string | null, conds: FilterCond[]): boolean` — 잠긴 레이어 도형은 항상 true, 그 외 `f.id === selectedId || matches(f, conds)`.
  - `export function lockedFeatureCollection(features: Feature[], layers: Layer[]): FeatureCollection` — 보이는 잠긴 레이어의 `!derivedFrom` 도형, 레이어 `order` 오름차순, properties `{ color: f.properties.color(문자열 '#…'일 때) ?? layer.style.color, radius: layer.style.pointRadius }`.

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/lockedLayers.test.ts` (`node --test` 로 `src/` 순수 모듈을 직접 import — `tests/filter.test.ts` 가 하는 방식)
  - `drawTargetId`: `[A(locked, order0), B(order1)]` + active `A` → `'B'`; active `B` → `'B'`; active `null` → `'B'`; 전부 잠김 → `null`.
  - `passesFilter`: 조건 `{ key: 'entryPrice', op: 'lte', value: 5 }` 일 때 잠긴 레이어 도형(entryPrice 없음) → true; 일반 레이어 같은 도형 → false; 일반 레이어지만 selectedId → true.
  - `lockedFeatureCollection`: 숨긴 잠긴 레이어 도형 제외, 비잠금 레이어 도형 제외, `order` 2·1 레이어 도형이 1→2 순, `properties.color` 있는 띠는 그 색, 없는 역은 레이어 색, `radius` = 레이어 `pointRadius`.
  조건 예: `{ id: 'c1', key: 'entryPrice', op: 'lte', value: '5' }` (value 는 문자열).

- [ ] **Step 2: 실패 확인** — `node --test tests/lockedLayers.test.ts` → FAIL

- [ ] **Step 3: `src/lockedLayers.ts` 구현** — `matches` 는 `import { matches } from './filter.ts'` 처럼 **확장자를 붙여** import 한다(`node --test` 가 런타임에 확장자 없는 경로를 못 푼다, `allowImportingTsExtensions` 켜져 있음). 타입 import 는 확장자 없어도 된다. → `node --test tests/lockedLayers.test.ts` PASS

- [ ] **Step 4: `MapView.tsx` 연결**
  - load 핸들러: `rings-line` 바로 뒤(→ `ring-labels`·`point-icons`·`point-labels`·Terra Draw 보다 아래, 배경지도보다 위)에 소스 `locked` 와 층
    `locked-fill`(`filter: ['==', ['geometry-type'], 'Polygon']`, `fill-color: ['get','color']`, `fill-opacity: 0.35`),
    `locked-line`(Polygon, `line-color: ['get','color']`, `line-width: 1`),
    `locked-circle`(Point, `circle-color: ['get','color']`, `circle-radius: ['get','radius']`, `circle-stroke-color: '#fff'`, `circle-stroke-width: 1`).
    (`geometry-type` 은 MultiPolygon 도 'Polygon' 으로 본다.) 클릭 핸들러는 달지 않는다.
  - Terra Draw 동기화 이펙트: `hidden` 에 잠긴 레이어 id 를 더한다 (주석: 잠긴 레이어는 `locked` 소스가 그린다, 스펙 R1).
  - `pointLabels` 이펙트: `(f.id === selectedId || matches(...))` 를 `passesFilter(f, lockedIds, selectedId, activeConditions)` 로.
  - 새 이펙트 `[features, layers, mapReady]`: `locked` 소스에 `lockedFeatureCollection(features, layers)` setData.
  - 주석으로 CLAUDE.md "세 곳이 같은 activeFilter" 규칙의 의도적 예외임을 남긴다 (스펙 R4).

- [ ] **Step 5: `useStore.ts`** — `init` 의 `activeLayerId: drawTargetId(ensured, null)`, `removeLayer` 의 대체 id 를 `drawTargetId(rest, activeLayerId === id ? null : activeLayerId)`,
  `setActiveLayer(id)` 는 `drawTargetId(get().layers, id)` 가 `id` 일 때만 반영(잠긴 레이어면 무시).

- [ ] **Step 6: 검사** — `npm run typecheck` PASS, `node --test tests/*.test.ts` PASS, CLAUDE.md 저장 게이트 자체 점검(TS2345) 유지.

- [ ] **Step 7: 커밋** — `git add src/lockedLayers.ts src/map/MapView.tsx src/store/useStore.ts tests/lockedLayers.test.ts && git commit -m "feat(map): 잠긴 레이어는 Terra Draw 밖에서 그림으로만, 필터 건너뜀"`

---

### Task 4: 실제 쓰기 · 브라우저 확인 · 기록

**Files:**
- Modify: `scripts/isochrone/build.ts` (팔레트·`CELL_KM`·투명도 조정이 필요할 때만), `src/map/MapView.tsx` (투명도 조정 시), `docs/HANDOFF.md`, `CLAUDE.md` (알려진 불일치·아키텍처 한 단락)
- Create: `docs/screenshots/iso-*.png`, `docs/log/2026-12-09.md`

- [ ] **Step 1: 실제 쓰기** — Task 2 Step 2 명령에서 `--dry-run` 을 빼고 실행. 리포트의 `deleted` 0(첫 실행), 다시 실행해 레이어당 도형 수가 같고 `deleted` 0 인지 확인 (Review Focus 4).

- [ ] **Step 2: 브라우저 확인 (Playwright MCP, `npm run dev`)** — 프로젝트 링크로 열고:
  1. 레이어 3개를 하나씩 켜서 띠 9색·역 라벨 `역명 N분`·기준역 `0분` 확인, 스크린샷 `iso-ys.png`·`iso-yd.png`·`iso-ch.png`.
  2. 월간선도50 레이어와 역삼 레이어를 함께 켜고 띠 안의 단지 점 클릭 → 단지 정보 페이지 (Review Focus 2). 화면 좌표는 매번 다시 계산(CLAUDE.md 함정).
  3. 띠를 끌어 본다 → 지도만 움직이고 띠는 그대로.
  4. 진입가 버튼(예: 5억 이하)을 켠다 → 단지는 줄고 띠·역 라벨은 그대로 (Review Focus 1), 스크린샷 `iso-filter.png`.
  5. 레이어 패널에서 역삼 레이어를 누른 뒤 점 찍기 → 다른 레이어에 생기고 지도에 남는다 (Review Focus 3). 확인 뒤 그 점은 지운다.
  6. 두 등시선 레이어 동시 켜기·하나 숨기기 (Review Focus 5). 콘솔에 `[map] 도형을 지도에 올리지 못했다` 경고가 없어야 한다.
  배경 지명이 안 읽히면 `fill-opacity`·팔레트를 조정하고 1번 스크린샷을 다시 찍는다.

- [ ] **Step 3: 빌드** — `npm run build` PASS.

- [ ] **Step 4: 기록** — `docs/log/2026-12-09.md`(무엇을·리포트 수치·조정값), `docs/HANDOFF.md` 상태 한 단락(레이어 3개, 지역 추가 방법, 잠금은 지도 한정),
  CLAUDE.md "구현 아키텍처" 에 잠긴 레이어 단락(Terra Draw 제외·`locked` 소스·필터 예외·`drawTargetId`).

- [ ] **Step 5: 커밋** — `git add docs scripts/isochrone src/map/MapView.tsx CLAUDE.md && git commit -m "docs: 등시선 레이어 기록과 스크린샷"`. push(=배포)는 사용자 확인 뒤.
