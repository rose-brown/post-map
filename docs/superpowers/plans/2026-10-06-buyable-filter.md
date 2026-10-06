# "살 수 있는 아파트" 필터 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 월간선도50 단지에 회사 출퇴근(차·셔틀·종로5가 지하철)·거래 지속성 숫자 필드와 필터 버튼을 붙이고, 최대 매수가를 계산하는 예산 페이지를 배포본에 추가한다.

**Architecture:** 단지 속성은 기존 스크립트 패턴(`scripts/transit`)대로 Node 스크립트가 Supabase 에 직접 쓰고(스크립트 소유 키), 앱은 스키마 필드·`presets` 를 읽어 필터 버튼으로 보여 줄 뿐 고치지 않는다.
차 소요시간은 OSRM table 서비스, 종로5가는 기존 GTFS 그래프에 목적지 하나 추가, 거래 건수는 이미 저장된 거래 블록에서 계산한다.
예산 계산기는 지도 앱 밖의 정적 페이지(`public/budget/`)로 Vite 가 그대로 배포한다.

**Tech Stack:** Node 22 (`.ts` 타입 제거 실행), `node:test`, `@turf/turf`, Supabase REST(`scripts/lead50/sb.ts`), OSRM 공개 서버, 순수 HTML+ES 모듈.

**Spec:** `docs/superpowers/specs/2026-10-06-buyable-filter-design.md` (결정 번호 A1~A10, B1~B5, C1~C2 를 그대로 인용한다)

## Global Constraints

- 저장 좌표계 EPSG:4326, 좌표는 소수점 7자리로 자른다 (Terra Draw 는 9자리 초과를 거부).
- 거리는 측지 계산 `turf.distance` (불변 규칙 3). 픽셀·위경도 차 금지.
- 도메인 값(캠퍼스 이름·레이어 이름·규제 값)은 데이터 파일에만 둔다 — `scripts/commute/targets.ts`, `public/budget/rules.js` (불변 규칙 6). `src/` 는 고치지 않는다.
- 값이 없으면 속성 키를 두지 않는다 (`null`·`0` 을 넣지 않는다).
- 스크립트는 자기 키만 쓴다(lead50 스펙 D7). 쓰기 전에 항상 `--dry-run`.
- OSRM 데모 서버: 비상업, **초당 1건 이하** — 요청 사이 1.1초. 출처 `© OpenStreetMap contributors (ODbL), OSRM` 을 스크립트 주석에 남긴다.
- 테스트 실행: Windows 에서는 `node --test tests/*.test.ts` (따옴표 glob 은 "tests 0" 으로 통과한 척한다).
- 커밋 메시지 끝:
  ```
  Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_011XGhYWK7km1D94J7BZqdwu
  ```
- 프로젝트 id: `92e81c2e-4607-4449-aa37-3dd8ed38bf46`. GTFS 경로: `대중교통GTFS(2025년 기준)/` 아래 `stops.txt` 가 있는 디렉터리.

## Review Focus

1. **OSRM 이 경로를 못 찾은 단지** (`durations` 값 `null`, 섬·도로 단절) — 그 필드 키가 없어야 하고 `0분` 이 되면 안 된다 → Task 1 `carMinutes` 테스트.
2. **OSRM 요청이 중간에 실패** — 일부 단지만 새 값이면 단지마다 기준이 달라진다. 3회 재시도 후 아무것도 쓰지 않고 중단해야 한다 → Task 2 `fetchWithRetry` 테스트.
3. **셔틀 탑승지에서 3km 넘는 단지 / 셔틀 레이어 자체가 없음** — 키 없음, 스크립트는 계속 → Task 1 `nearestMeters`·`commuteProps` 테스트.
4. **기존 대출 원리금이 DSR 여유를 넘는 사람** — DSR 대출 0, 매수가는 자기자본만으로(음수 금지) → Task 5 테스트.
5. **LTV 가 비었거나(미확인) 부대비용률이 LTV 이상** — 0 나누기·음수 없이 그 제약을 "제약 없음"으로 → Task 5 테스트.

---

## File Structure

| 파일 | 책임 | Task |
|---|---|---|
| `scripts/commute/targets.ts` (새) | 캠퍼스·셔틀 레이어 이름, 필드 key/label (도메인 데이터) | 1 |
| `scripts/commute/build.ts` (새) | 순수 함수: 스키마, 배치, 차 분, 셔틀 거리, 속성 교체 | 1 |
| `scripts/commute/run.ts` (새) | 서버 읽기 → OSRM table → 원본 단지에 쓰기 | 2 |
| `scripts/transit/build.ts` | 종로5가 목적지, 사본이 출퇴근 키를 복사 | 3 |
| `scripts/presets/presets.ts` | 새 필드 버튼 값 | 4, 7 |
| `public/budget/calc.js` (새) | 순수 계산 (원리금균등 역산, 최대 매수가) | 5 |
| `public/budget/rules.js` (새) | 규제 시나리오 값·기준일·출처 | 6 |
| `public/budget/index.html` (새) | 입력 폼·결과 | 6 |
| `scripts/lead50/build.ts` | `trades12m` 스키마·계산 | 7 |
| `docs/research/2026-10-06-location-sources.md` (새) | 학교·상권 소스 판정 | 8 |
| `CLAUDE.md`, `docs/HANDOFF.md`, `docs/log/2026-10-06.md` | 명령·순서·기록 | 9 |
| 테스트 | `tests/commute.test.ts`(새), `tests/budget.test.ts`(새), `tests/transit.test.ts`, `tests/presets.test.ts`, `tests/lead50.test.ts` | 각 Task |

---

### Task 1: 출퇴근 순수 모듈 (스펙 A2·A4·A5·A7)

**Files:**
- Create: `scripts/commute/targets.ts`, `scripts/commute/build.ts`
- Test: `tests/commute.test.ts`

**Interfaces:**
- Produces (Task 2·3 가 쓴다):
  - `CAR_TARGETS: { key: string; label: string; sites: string[] }[]`, `SHUTTLE_TARGETS: { key: string; label: string; layer: string }[]`, `SHUTTLE_MAX_M = 3000`
  - `COMMUTE_SCHEMA: PropertySchemaField[]`, `COMMUTE_KEYS: Set<string>`, `appendCommuteSchema(existing: PropertySchemaField[]): PropertySchemaField[]`
  - `chunk<T>(xs: T[], n: number): T[][]`
  - `carMinutes(row: (number | null)[], destIndex: Map<string, number>): Properties` — `row` = 한 출발지의 도착지별 초, `destIndex` = 사업장 제목 → 열 번호
  - `nearestMeters(point: [number, number], stops: [number, number][]): number | undefined`
  - `shuttleProps(point: [number, number], stopsByKey: Map<string, [number, number][]>): Properties`
  - `withCommute(f: FeatureRow, props: Properties, now: string): FeatureRow`

- [ ] **Step 1: 데이터 파일 작성** — `scripts/commute/targets.ts`

```ts
/**
 * 출퇴근 목적지 (스펙 2026-10-06-buyable-filter A1, 사용자 선택). 도메인 값은 여기에만 둔다 (불변 규칙 6).
 * sites = 사업장 레이어(scripts/sites)의 도형 제목. 여럿이면 가까운 쪽 (A4: 기흥·화성).
 * layer = 셔틀 레이어(scripts/shuttle) 이름 — 그 레이어의 Point 가 탑승지다.
 */
export interface CarTarget { key: string; label: string; sites: string[] }
export interface ShuttleTarget { key: string; label: string; layer: string }

export const CAR_TARGETS: CarTarget[] = [
  { key: 'carIcheon', label: '차로 하이닉스 이천', sites: ['SK하이닉스 이천캠퍼스'] },
  { key: 'carSuwon', label: '차로 삼성 수원', sites: ['삼성전자 수원 디지털시티'] },
  { key: 'carGiheungHwaseong', label: '차로 삼성 기흥·화성', sites: ['삼성 기흥캠퍼스', '삼성전자 화성캠퍼스'] },
  { key: 'carPyeongtaek', label: '차로 삼성 평택', sites: ['삼성전자 평택캠퍼스'] },
]

export const SHUTTLE_TARGETS: ShuttleTarget[] = [
  { key: 'shuttleIcheon', label: '셔틀 탑승지까지 (하이닉스 이천)', layer: 'SK하이닉스 이천 셔틀 탑승지 (비공식)' },
  { key: 'shuttleSuwon', label: '셔틀 탑승지까지 (삼성 수원)', layer: '삼성전자 수원 셔틀 탑승지 (비공식)' },
  { key: 'shuttlePyeongtaek', label: '셔틀 탑승지까지 (삼성 평택)', layer: '삼성전자 평택 셔틀 탑승지 (비공식)' },
]

/** 이보다 멀면 셔틀 거리를 저장하지 않는다 (A5 — "탑승지 38km" 는 정보가 아니다). */
export const SHUTTLE_MAX_M = 3000
```

- [ ] **Step 2: 실패하는 테스트 작성** — `tests/commute.test.ts`

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { COMMUTE_KEYS, COMMUTE_SCHEMA, appendCommuteSchema, carMinutes, chunk, nearestMeters, shuttleProps, withCommute } from '../scripts/commute/build.ts'
import type { FeatureRow } from '../src/db/mappers.ts'

test('COMMUTE_SCHEMA: 차 4 + 셔틀 3, 모두 number, 단위 분/m', () => {
  assert.deepEqual(COMMUTE_SCHEMA.map((f) => f.key), ['carIcheon', 'carSuwon', 'carGiheungHwaseong', 'carPyeongtaek', 'shuttleIcheon', 'shuttleSuwon', 'shuttlePyeongtaek'])
  for (const f of COMMUTE_SCHEMA) assert.equal(f.type, 'number')
  assert.equal(COMMUTE_SCHEMA[0].unit, '분')
  assert.equal(COMMUTE_SCHEMA[4].unit, 'm')
  assert.equal(COMMUTE_KEYS.size, 7)
})

test('appendCommuteSchema: 뒤에 붙이고, 이미 있으면 사용자 필드 유지, 두 번 불러도 같다', () => {
  const s = appendCommuteSchema([{ key: 'memo', label: '메모', type: 'text' }, { key: 'carIcheon', label: '이천(분)', type: 'number' }])
  assert.equal(s[0].key, 'memo')
  assert.equal(s.find((f) => f.key === 'carIcheon')!.label, '이천(분)')
  assert.equal(s.length, 8)
  assert.equal(appendCommuteSchema(s).length, 8)
})

test('chunk: 100개씩, 나머지는 마지막에', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]])
  assert.deepEqual(chunk([], 3), [])
})

test('carMinutes: 초 → 분 반올림, 여러 사업장이면 짧은 쪽, null 이면 키 없음', () => {
  const dest = new Map([['SK하이닉스 이천캠퍼스', 0], ['삼성전자 수원 디지털시티', 1], ['삼성 기흥캠퍼스', 2], ['삼성전자 화성캠퍼스', 3], ['삼성전자 평택캠퍼스', 4]])
  const p = carMinutes([3300, null, 1800, 1200, 2729], dest)
  assert.deepEqual(p, { carIcheon: 55, carGiheungHwaseong: 20, carPyeongtaek: 45 })
  assert.equal('carSuwon' in p, false)
})

test('carMinutes: 사업장 좌표가 없으면(destIndex 에 없음) 그 필드는 키 없음', () => {
  assert.deepEqual(carMinutes([600], new Map([['SK하이닉스 이천캠퍼스', 0]])), { carIcheon: 10 })
})

test('nearestMeters: 측지 거리 최솟값, 탑승지가 없으면 undefined', () => {
  // 위도 0.01도 ≈ 1112m
  const m = nearestMeters([127, 37], [[127, 37.02], [127, 37.01]])!
  assert.ok(Math.abs(m - 1112) < 5, String(m))
  assert.equal(nearestMeters([127, 37], []), undefined)
})

test('shuttleProps: 3km 이하만, m 반올림, 레이어가 없으면 키 없음', () => {
  const stops = new Map<string, [number, number][]>([['shuttleIcheon', [[127, 37.01]]], ['shuttleSuwon', [[127, 37.05]]]])
  const p = shuttleProps([127, 37], stops)
  assert.equal(p.shuttleIcheon, Math.round(nearestMeters([127, 37], [[127, 37.01]])!))
  assert.equal('shuttleSuwon' in p, false)        // 5.5km
  assert.equal('shuttlePyeongtaek' in p, false)   // 레이어 없음
})

test('withCommute: 출퇴근 키만 교체하고 나머지 속성·블록은 둔다', () => {
  const f = {
    id: 'ftr_1', project_id: 'p', layer_id: 'l', parent_id: null, geometry: { type: 'Point', coordinates: [127, 37] },
    title: 't', properties: { rank: 3, memo: '사용자', carIcheon: 99, shuttleSuwon: 10 }, blocks: [{ id: 'b', type: 'text', text: 'x' }],
    derived_from: null, created_at: 'c', updated_at: 'u',
  } as unknown as FeatureRow
  const r = withCommute(f, { carIcheon: 50 }, 'now')
  assert.deepEqual(r.properties, { rank: 3, memo: '사용자', carIcheon: 50 })
  assert.equal(r.updated_at, 'now')
  assert.equal(r.blocks.length, 1)
})
```

- [ ] **Step 3: 실패 확인**

Run: `node --test tests/commute.test.ts`
Expected: FAIL — `Cannot find module '.../scripts/commute/build.ts'`

- [ ] **Step 4: 구현** — `scripts/commute/build.ts`

```ts
/**
 * 출퇴근 필드 순수 함수 (스펙 2026-10-06-buyable-filter A2·A4·A5·A7). 런타임 import 는 turf 와 데이터 파일뿐.
 * 차 소요시간은 OSRM(OpenStreetMap 도로, 정체 미반영)의 초를 분으로, 셔틀 거리는 측지 거리(불변 규칙 3).
 */
import { distance } from '@turf/turf'
import { CAR_TARGETS, SHUTTLE_MAX_M, SHUTTLE_TARGETS } from './targets.ts'
import type { FeatureRow } from '../../src/db/mappers.ts'
import type { Properties, PropertySchemaField } from '../../src/types.ts'

export const COMMUTE_SCHEMA: PropertySchemaField[] = [
  ...CAR_TARGETS.map((t): PropertySchemaField => ({ key: t.key, label: t.label, type: 'number', unit: '분' })),
  ...SHUTTLE_TARGETS.map((t): PropertySchemaField => ({ key: t.key, label: t.label, type: 'number', unit: 'm' })),
]
export const COMMUTE_KEYS = new Set(COMMUTE_SCHEMA.map((f) => f.key))

/** 원본 레이어 스키마 뒤에 붙인다. 이미 있으면 그 필드 객체(사용자가 고친 라벨)를 유지. */
export function appendCommuteSchema(existing: PropertySchemaField[]): PropertySchemaField[] {
  const have = new Set(existing.map((f) => f.key))
  return [...existing, ...COMMUTE_SCHEMA.filter((f) => !have.has(f.key))]
}

export function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n))
  return out
}

/** 한 출발지의 도착지별 초 → 필드. 사업장이 여럿이면 짧은 쪽. 경로 없음(null)·좌표 없음은 키를 두지 않는다. */
export function carMinutes(row: (number | null)[], destIndex: Map<string, number>): Properties {
  const out: Properties = {}
  for (const t of CAR_TARGETS) {
    const secs = t.sites.map((s) => destIndex.get(s)).filter((i): i is number => i !== undefined)
      .map((i) => row[i]).filter((v): v is number => typeof v === 'number')
    if (secs.length) out[t.key] = Math.round(Math.min(...secs) / 60)
  }
  return out
}

export function nearestMeters(point: [number, number], stops: [number, number][]): number | undefined {
  let best = Infinity
  for (const s of stops) best = Math.min(best, distance(point, s, { units: 'meters' }))
  return Number.isFinite(best) ? best : undefined
}

/** stopsByKey = 셔틀 필드 key → 그 캠퍼스 탑승지 좌표. SHUTTLE_MAX_M 이하만 저장. */
export function shuttleProps(point: [number, number], stopsByKey: Map<string, [number, number][]>): Properties {
  const out: Properties = {}
  for (const t of SHUTTLE_TARGETS) {
    const m = nearestMeters(point, stopsByKey.get(t.key) ?? [])
    if (m !== undefined && m <= SHUTTLE_MAX_M) out[t.key] = Math.round(m)
  }
  return out
}

/** 원본 행의 출퇴근 키만 교체 (스크립트 소유 키, lead50 D7 과 같은 규칙). */
export function withCommute(f: FeatureRow, props: Properties, now: string): FeatureRow {
  const properties: Properties = {}
  for (const [k, v] of Object.entries(f.properties)) if (!COMMUTE_KEYS.has(k)) properties[k] = v
  return { ...f, properties: { ...properties, ...props }, updated_at: now }
}
```

- [ ] **Step 5: 통과 확인**

Run: `node --test tests/commute.test.ts` → Expected: PASS (8 tests)
Run: `npm run typecheck` → Expected: 에러 없음

- [ ] **Step 6: 커밋**

```bash
git add scripts/commute/targets.ts scripts/commute/build.ts tests/commute.test.ts
git commit -m "feat(commute): 출퇴근 필드 순수 모듈 (차 분·셔틀 거리·스키마)"   # + Global Constraints 의 꼬리 두 줄
```

---

### Task 2: 출퇴근 스크립트 — OSRM table → 원본 단지 (스펙 A3·A7·A10)

**Files:**
- Create: `scripts/commute/run.ts`, `scripts/commute/osrm.ts`
- Test: `tests/commute.test.ts` (osrm 부분 추가)

**Interfaces:**
- Consumes: Task 1 의 `CAR_TARGETS`, `SHUTTLE_TARGETS`, `appendCommuteSchema`, `carMinutes`, `chunk`, `shuttleProps`, `withCommute`; `scripts/transit/build.ts` 의 `isComplex(f: FeatureRow): boolean`; `scripts/lead50/build.ts` 의 `BAND_LAYERS`, `OUT_LAYER`; `scripts/lead50/sb.ts` 의 `supabaseClient`, `readLayers`, `readLayerFeatures`, `findLayer`, `upsertFeatures`
- Produces: `tableUrl(dests: [number, number][], sources: [number, number][]): string`, `fetchWithRetry(url: string, tries?: number, waitMs?: number, f?: typeof fetch): Promise<OsrmTable>`, `type OsrmTable = { code: string; durations: (number | null)[][] }`

- [ ] **Step 1: 실패하는 테스트 추가** — `tests/commute.test.ts` 끝에

```ts
import { fetchWithRetry, tableUrl } from '../scripts/commute/osrm.ts'

test('tableUrl: 도착지 먼저, sources/destinations 인덱스, duration 만', () => {
  const u = tableUrl([[127.4, 37.2]], [[127.0, 37.5], [127.1, 37.4]])
  assert.equal(u, 'https://router.project-osrm.org/table/v1/driving/127.4,37.2;127,37.5;127.1,37.4?sources=1;2&destinations=0&annotations=duration')
})

test('fetchWithRetry: 실패 2번 뒤 성공하면 결과, 3번 모두 실패하면 throw', async () => {
  let n = 0
  const flaky = (async () => { n++; return n < 3 ? new Response('busy', { status: 429 }) : Response.json({ code: 'Ok', durations: [[60]] }) }) as typeof fetch
  assert.deepEqual((await fetchWithRetry('u', 3, 0, flaky)).durations, [[60]])
  const bad = (async () => Response.json({ code: 'InvalidQuery', message: 'x' })) as typeof fetch
  await assert.rejects(fetchWithRetry('u', 3, 0, bad), /OSRM/)
})
```

- [ ] **Step 2: 실패 확인**

Run: `node --test tests/commute.test.ts` → Expected: FAIL — `Cannot find module '.../osrm.ts'`

- [ ] **Step 3: 구현** — `scripts/commute/osrm.ts`

```ts
/**
 * OSRM table 서비스 (공개 데모 서버, OpenStreetMap 도로 — © OpenStreetMap contributors (ODbL), OSRM).
 * 응답 형식은 OSRM v5 API 문서 그대로: durations[i][j] = sources[i] → destinations[j] 초, 경로가 없으면 null.
 * 2026-10-06 실호출: 출발 150 × 도착 1 이 200 Ok. 정책: 비상업, 초당 1건 이하 — 호출하는 쪽이 1.1초 간격을 둔다.
 */
export type OsrmTable = { code: string; durations: (number | null)[][] }

export function tableUrl(dests: [number, number][], sources: [number, number][]): string {
  const coords = [...dests, ...sources].map((c) => c.join(',')).join(';')
  const src = sources.map((_, i) => dests.length + i).join(';')
  const dst = dests.map((_, i) => i).join(';')
  return `https://router.project-osrm.org/table/v1/driving/${coords}?sources=${src}&destinations=${dst}&annotations=duration`
}

/** 실패(HTTP 오류·code≠Ok)는 tries 번까지 다시 시도하고, 그래도 안 되면 throw — 일부만 쓰지 않기 위해 호출자는 중단한다. */
export async function fetchWithRetry(url: string, tries = 3, waitMs = 2000, f: typeof fetch = fetch): Promise<OsrmTable> {
  let last = ''
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, waitMs))
    const res = await f(url)
    const body = res.ok ? ((await res.json()) as OsrmTable & { message?: string }) : undefined
    if (body?.code === 'Ok' && Array.isArray(body.durations)) return body
    last = res.ok ? `${body?.code} ${body?.message ?? ''}` : `HTTP ${res.status}`
  }
  throw new Error(`OSRM table 실패 (${tries}회): ${last}`)
}
```

- [ ] **Step 4: 통과 확인**

Run: `node --test tests/commute.test.ts` → Expected: PASS (10 tests)

- [ ] **Step 5: 실행 스크립트** — `scripts/commute/run.ts`

```ts
/**
 * 출퇴근 필드 (스펙 docs/superpowers/specs/2026-10-06-buyable-filter-design.md A).
 *   node scripts/commute/run.ts <projectId> [--dry-run]
 * 원본 단지(월간선도50 구간 레이어 + 순위 밖)에 캠퍼스별 차 소요시간(OSRM, 정체 미반영)과 셔틀 탑승지 거리(3km 이하)를 붙인다.
 * 도로 데이터 © OpenStreetMap contributors (ODbL), 경로 계산 OSRM 공개 서버(비상업·초당 1건 이하).
 * 모든 요청이 성공한 뒤에만 쓴다. 순서(A10): lead50/run.ts → 이 스크립트 → lead50/price.ts → transit/run.ts → presets/run.ts
 */
import { fileURLToPath } from 'node:url'
import { CAR_TARGETS, SHUTTLE_TARGETS } from './targets.ts'
import { appendCommuteSchema, carMinutes, chunk, shuttleProps, withCommute } from './build.ts'
import { fetchWithRetry, tableUrl } from './osrm.ts'
import { isComplex } from '../transit/build.ts'
import { BAND_LAYERS, OUT_LAYER } from '../lead50/build.ts'
import { findLayer, readLayerFeatures, readLayers, supabaseClient, upsertFeatures } from '../lead50/sb.ts'
import type { Point } from 'geojson'
import type { FeatureRow, LayerRow } from '../../src/db/mappers.ts'
import type { Properties } from '../../src/types.ts'

/** FeatureRow.geometry 는 Geometry 라 coordinates 가 바로 안 잡힌다 (GeometryCollection) — Point 만 다루므로 단언한다. */
const pt = (f: FeatureRow) => (f.geometry as Point).coordinates as [number, number]

const [projectId] = process.argv.slice(2)
const dryRun = process.argv.includes('--dry-run')
if (!projectId || !/^[0-9a-f-]{36}$/.test(projectId)) {
  console.error('usage: node scripts/commute/run.ts <projectId> [--dry-run]')
  process.exit(2)
}
process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)))
const sb = supabaseClient(projectId)
const now = new Date().toISOString()
const layers = await readLayers(sb, projectId)
const skipped: string[] = []

/* 1. 캠퍼스 좌표 (사업장 레이어) */
const siteLayers = layers.filter((l) => l.id.startsWith('lyr_site_'))
const sitePoints = new Map<string, [number, number]>()
for (const l of siteLayers) for (const f of await readLayerFeatures(sb, l.id)) {
  if (f.geometry.type === 'Point') sitePoints.set(f.title, pt(f))
}
const destTitles = [...new Set(CAR_TARGETS.flatMap((t) => t.sites))].filter((s) => {
  if (!sitePoints.has(s)) skipped.push(`사업장 좌표 없음: ${s}`)
  return sitePoints.has(s)
})
const destIndex = new Map(destTitles.map((s, i) => [s, i]))
const dests = destTitles.map((s) => sitePoints.get(s)!)

/* 2. 셔틀 탑승지 */
const stopsByKey = new Map<string, [number, number][]>()
for (const t of SHUTTLE_TARGETS) {
  const l = findLayer(layers, t.layer)
  if (!l) { skipped.push(`셔틀 레이어 없음: ${t.layer}`); continue }
  stopsByKey.set(t.key, (await readLayerFeatures(sb, l.id)).filter((f) => f.geometry.type === 'Point').map(pt))
}

/* 3. 원본 단지 */
const sources = [...BAND_LAYERS, OUT_LAYER].map((d) => findLayer(layers, d.name)).filter((l): l is LayerRow => !!l)
if (!sources.length) throw new Error('월간선도50 레이어가 없다 — scripts/lead50/run.ts 를 먼저 돌려라')
const originals: FeatureRow[] = []
for (const l of sources) originals.push(...(await readLayerFeatures(sb, l.id)).filter(isComplex))

/* 4. OSRM — 전부 받은 뒤에만 쓴다 */
const car = new Map<string, Properties>()
if (dests.length) {
  const batches = chunk(originals, 100)
  for (const [i, batch] of batches.entries()) {
    await new Promise((r) => setTimeout(r, 1100))
    const t = await fetchWithRetry(tableUrl(dests, batch.map(pt)))
    batch.forEach((f, j) => car.set(f.id, carMinutes(t.durations[j], destIndex)))
    console.error(`OSRM ${i + 1}/${batches.length}`)
  }
}

/* 5. 계산·리포트 */
const updated = originals.map((f) => withCommute(f, { ...(car.get(f.id) ?? {}), ...shuttleProps(pt(f), stopsByKey) }, now))
const keys = [...CAR_TARGETS, ...SHUTTLE_TARGETS].map((t) => t.key)
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[xs.length >> 1] : null)
const report = {
  complexes: updated.length,
  fields: Object.fromEntries(keys.map((k) => {
    const v = updated.map((f) => f.properties[k]).filter((x): x is number => typeof x === 'number')
    return [k, { count: v.length, median: median(v) }]
  })),
  samples: updated.filter((f) => ['잠실엘스', '헬리오시티', '광교중흥S-클래스'].includes(f.title))
    .map((f) => ({ title: f.title, ...Object.fromEntries(keys.filter((k) => k in f.properties).map((k) => [k, f.properties[k]])) })),
  skipped,
  dryRun,
}
console.log(JSON.stringify(report, null, 2))
if (dryRun) { console.error('dry-run — 쓰지 않았다'); process.exit(0) }

/* 6. 쓰기 */
for (const l of sources) {
  await sb(`layers?id=eq.${l.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ schema: appendCommuteSchema(l.schema) }) })
}
await upsertFeatures(sb, updated)
console.error('기록 완료 — 이어서 lead50/price.ts → transit/run.ts → presets/run.ts')
```

- [ ] **Step 6: 타입 검사 + dry-run**

Run: `npm run typecheck` → Expected: 에러 없음
Run: `node scripts/commute/run.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46 --dry-run`
Expected: `OSRM 1/33` … `33/33`, 리포트에서
- `fields.carIcheon.count` ≈ 3,288 (단지 수와 거의 같다; 수십 개 모자란 것은 섬·도로 단절일 수 있다 — 표본 확인)
- `samples` 의 잠실엘스 `carIcheon` 50~60 (셔틀 노선 OSRM 값 55.6km·63분은 세 단지 경유라 단독은 더 짧다), 헬리오시티 ≈ 55
- `shuttleIcheon` count 는 수백 단위 이하(탑승지 21곳 반경 3km)
- `skipped` 가 비어 있음
값이 벗어나면 쓰지 말고 원인(좌표 순서 lng,lat / 인덱스)을 먼저 찾는다.

- [ ] **Step 7: 커밋** (아직 서버에 쓰지 않는다 — Task 9 에서 순서대로 실행)

```bash
git add scripts/commute/osrm.ts scripts/commute/run.ts tests/commute.test.ts
git commit -m "feat(commute): OSRM table 로 캠퍼스 차 소요시간·셔틀 거리를 원본 단지에"
```

---

### Task 3: 종로5가 지하철 목적지 + 교통 사본이 출퇴근 키를 복사 (스펙 A6·A9)

**Files:**
- Modify: `scripts/transit/build.ts:277-291` (`Target`, `TARGETS`, `TRANSIT_SCHEMA`), `:315-319` (`filterSchema`), `:349-351` (`copyRow`)
- Test: `tests/transit.test.ts`

**Interfaces:**
- Consumes: Task 1 `COMMUTE_KEYS`, `COMMUTE_SCHEMA`
- Produces: `TARGETS[3] = { name: '종로5가', key: 'minJongno5ga', code: 'jn' }`, `FILTER_LAYERS` 9개(`jn30`, `jn60` 추가)

- [ ] **Step 1: 테스트 수정·추가** — `tests/transit.test.ts`

`FILTER_LAYERS` 테스트(79행 근처)를 바꾼다:

```ts
test('FILTER_LAYERS: 역세권 1 + 기준역 4 × 2 구간, 누적', () => {
  assert.equal(FILTER_LAYERS.length, 9)
  const by = (s: string) => FILTER_LAYERS.find((l) => l.suffix === s)!
  assert.equal(by('st500').name, '역 500m 이내 (월간선도50)')
  assert.equal(by('yd60').name, '여의도 1시간 이내 (월간선도50)')
  assert.equal(by('jn30').name, '종로5가 30분 이내 (월간선도50)')
  assert.equal(by('jn30').pick({ minJongno5ga: 30 }), true)
  assert.equal(by('jn30').pick({ minJongno5ga: 31 }), false)
  assert.equal(by('ch30').pick({ minCityHall: 30 }), true)
  assert.equal(by('ch30').pick({ minCityHall: 31 }), false)
  assert.equal(by('ch60').pick({ minCityHall: 31 }), true)
  assert.equal(by('st500').pick({ stationDistance: 501 }), false)
  assert.equal(by('st500').pick({}), false)
})
```

스키마 테스트의 `assert.equal(s.at(-1)!.key, 'minCityHall')` 를 `assert.equal(s.at(-1)!.key, 'minJongno5ga')` 로 바꾼다.

새 테스트 두 개를 파일 끝에 추가 (`row()` 는 이 파일 위쪽 헬퍼 — `p` 로 속성을 덮어쓴다):

```ts
test('copyRow: 출퇴근 키도 사본에 복사한다 (스펙 A9)', () => {
  const layer = FILTER_LAYERS.find((l) => l.suffix === 'sl30')!
  const c = copyRow(row({ properties: { rank: 3, kbComplexId: '1', carIcheon: 55, shuttleSuwon: 800, memo: '사용자' } }), layer, 'lyr_f', 'now')
  assert.deepEqual(c.properties, { rank: 3, kbComplexId: '1', carIcheon: 55, shuttleSuwon: 800 })
})

test('filterSchema: 사본 레이어 스키마에 출퇴근 필드가 number 로 있다', () => {
  const f = filterSchema([])
  assert.equal(f.find((x) => x.key === 'carGiheungHwaseong')?.type, 'number')
  assert.equal(f.find((x) => x.key === 'minJongno5ga')?.unit, '분')
})
```

`row()` 헬퍼가 `properties` 를 통째로 덮어쓰지 않는 형태라면(파일 위쪽 정의를 먼저 읽는다), 위 테스트에서는 `{ ...row(), properties: {...} }` 로 만든다.

- [ ] **Step 2: 실패 확인**

Run: `node --test tests/transit.test.ts` → Expected: FAIL — `FILTER_LAYERS.length` 7 !== 9 등

- [ ] **Step 3: 구현** — `scripts/transit/build.ts`

import 추가 (파일 위쪽, 기존 import 아래):

```ts
import { COMMUTE_KEYS, COMMUTE_SCHEMA } from '../commute/build.ts'
```

`Target`·`TARGETS`·`TRANSIT_SCHEMA` 를 바꾼다:

```ts
export interface Target { name: string; key: 'minSeolleung' | 'minYeouido' | 'minCityHall' | 'minJongno5ga'; code: string }
export const TARGETS: Target[] = [
  { name: '선릉', key: 'minSeolleung', code: 'sl' },
  { name: '여의도', key: 'minYeouido', code: 'yd' },
  { name: '시청', key: 'minCityHall', code: 'ch' },
  // 사용자 요청 2026-10-06 (스펙 buyable-filter A6). GTFS RS_ACC1_S-1-0154 (1호선) 실측.
  { name: '종로5가', key: 'minJongno5ga', code: 'jn' },
]
```

```ts
export const TRANSIT_SCHEMA: PropertySchemaField[] = [
  { key: 'nearestStation', label: '가까운 역', type: 'text' },
  { key: 'stationDistance', label: '역까지', type: 'number', unit: 'm' },
  { key: 'minSeolleung', label: '선릉까지', type: 'number', unit: '분' },
  { key: 'minYeouido', label: '여의도까지', type: 'number', unit: '분' },
  { key: 'minCityHall', label: '시청까지', type: 'number', unit: '분' },
  { key: 'minJongno5ga', label: '종로5가까지', type: 'number', unit: '분' },
]
```

`filterSchema` 의 base 에 출퇴근 스키마를 더한다:

```ts
export function filterSchema(existing: PropertySchemaField[]): PropertySchemaField[] {
  const base = [...LEAD50_SCHEMA, ...TRANSIT_SCHEMA, ...COMMUTE_SCHEMA]
  const keys = new Set(base.map((f) => f.key))
  return [...base.map((f) => existing.find((e) => e.key === f.key) ?? f), ...existing.filter((e) => !keys.has(e.key))]
}
```

`copyRow` 의 허용 조건:

```ts
  for (const [k, v] of Object.entries(f.properties)) if (LEAD50_KEYS.has(k) || TRANSIT_KEYS.has(k) || COMMUTE_KEYS.has(k) || k === 'icon') properties[k] = v
```

`copyRow` 위 주석 "월간선도50 필드·아이콘·거래 블록·우리 속성만 복사" 뒤에 ` + 출퇴근 속성(scripts/commute)` 을 붙인다.

- [ ] **Step 4: 통과 확인**

Run: `node --test tests/transit.test.ts tests/commute.test.ts` → Expected: PASS
Run: `npm run typecheck` → Expected: 에러 없음
Run: `node scripts/transit/run.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46 "<GTFS 디렉터리>" --dry-run`
Expected: 리포트 `filters` 에 `종로5가 30분 이내 (월간선도50)`·`종로5가 1시간 이내 (월간선도50)` 이 있고, `samples` 에 `minJongno5ga` 가 보인다. 1시간 이내 수가 시청 1시간 이내와 비슷한 규모(같은 도심권)여야 한다.

- [ ] **Step 5: 커밋**

```bash
git add scripts/transit/build.ts tests/transit.test.ts
git commit -m "feat(transit): 종로5가 소요시간, 교통 사본이 출퇴근 키도 복사"
```

---

### Task 4: 출퇴근 필터 버튼 (스펙 A8)

**Files:**
- Modify: `scripts/presets/presets.ts:12-31`
- Test: `tests/presets.test.ts:21`

**Interfaces:**
- Consumes: 키 이름 `carIcheon`·`carSuwon`·`carGiheungHwaseong`·`carPyeongtaek`·`shuttleIcheon`·`shuttleSuwon`·`shuttlePyeongtaek`(Task 1), `minJongno5ga`(Task 3)

- [ ] **Step 1: 테스트 수정** — `tests/presets.test.ts` 의 키 목록 단정문을 바꾸고 값 단정을 추가

```ts
  assert.deepEqual(Object.keys(PRESETS).sort(), ['ageYears', 'carGiheungHwaseong', 'carIcheon', 'carPyeongtaek', 'carSuwon', 'entryPrice', 'entryPrice40', 'entryPrice59', 'entryPrice84', 'entryPriceUnder40', 'households', 'minCityHall', 'minJongno5ga', 'minSeolleung', 'minYeouido', 'pricePerPyeong', 'shuttleIcheon', 'shuttlePyeongtaek', 'shuttleSuwon', 'stationDistance'])
```

같은 테스트 안의 `assert.ok(list.length >= 4, key)` 는 셔틀 버튼이 3개라 깨진다 → `assert.ok(list.length >= 3, key)` 로 바꾼다. 그리고 테스트 끝에:

```ts
  assert.deepEqual(PRESETS.carIcheon.map((p) => p.label), ['30분', '45분', '1시간', '1시간30분'])
  assert.deepEqual(PRESETS.carIcheon.map((p) => p.value), ['30', '45', '60', '90'])
  assert.deepEqual(PRESETS.shuttleSuwon.map((p) => p.label), ['500m', '1km', '2km'])
  assert.equal(PRESETS.minJongno5ga, PRESETS.minSeolleung)
```

- [ ] **Step 2: 실패 확인** — `node --test tests/presets.test.ts` → Expected: FAIL (키 목록 불일치)

- [ ] **Step 3: 구현** — `scripts/presets/presets.ts`

`minutes` 정의 아래에 추가:

```ts
// 출퇴근 (스펙 2026-10-06-buyable-filter A8). 차는 OSRM 분(정체 미반영), 셔틀은 탑승지까지 m (3km 이하만 값이 있다).
const carMinutes = [le('30분', 30), le('45분', 45), le('1시간', 60), le('1시간30분', 90)]
const shuttleMeters = [le('500m', 500), le('1km', 1000), le('2km', 2000)]
```

`PRESETS` 에 추가 (`minCityHall: minutes,` 아래):

```ts
  minJongno5ga: minutes,
  carIcheon: carMinutes,
  carSuwon: carMinutes,
  carGiheungHwaseong: carMinutes,
  carPyeongtaek: carMinutes,
  shuttleIcheon: shuttleMeters,
  shuttleSuwon: shuttleMeters,
  shuttlePyeongtaek: shuttleMeters,
```

- [ ] **Step 4: 통과 확인** — `node --test tests/*.test.ts` → Expected: 전부 PASS

- [ ] **Step 5: 커밋**

```bash
git add scripts/presets/presets.ts tests/presets.test.ts
git commit -m "feat(presets): 출퇴근(차·셔틀·종로5가) 필터 버튼"
```

---

### Task 5: 예산 계산 순수 함수 (스펙 B2·B5)

**Files:**
- Create: `public/budget/calc.js`
- Test: `tests/budget.test.ts`

**Interfaces:**
- Produces (Task 6 이 쓴다):
  - `principalFromPayment(annualPayment: number, ratePct: number, years: number): number` — 원리금균등, 만원
  - `maxPrice(input, rule)` → `{ price: number, loan: number, bindBy: 'LTV' | 'DSR' | '한도' | '자기자본' }` (만원, `price` 는 100만원 단위 내림 = 억 둘째 자리)
    - `input = { equity, income, existingAnnualDebt, ratePct, years, costRate }` (만원·만원·만원/년·%·년·비율)
    - `rule = { name: string, ltv: number | null, dsr: number | null, stressAddPct: number | null, cap: number | null }` (비율·비율·%p·만원; `null` = 그 제약 없음/미확인)
  - `toEok(manwon: number): string` — `"7.30"` 형식 (억, 둘째 자리 내림)

- [ ] **Step 1: 실패하는 테스트** — `tests/budget.test.ts`

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { maxPrice, principalFromPayment, toEok } from '../public/budget/calc.js'

const base = { equity: 30000, income: 8000, existingAnnualDebt: 0, ratePct: 4, years: 30, costRate: 0.03 }

test('principalFromPayment: 원리금균등 역산, 금리 0 이면 단순 곱', () => {
  // 월 100만원, 연 4%, 30년 → 약 2억 946만원
  assert.equal(Math.round(principalFromPayment(1200, 4, 30)), 20946)
  assert.equal(principalFromPayment(1200, 0, 10), 12000)
})

test('maxPrice: LTV 가 묶는 경우', () => {
  const r = maxPrice(base, { name: 't', ltv: 0.4, dsr: 1, stressAddPct: 0, cap: null })
  // E/(1+c-LTV) = 30000/0.63 = 47619 → 100만원 내림 47600
  assert.equal(r.price, 47600)
  assert.equal(r.bindBy, 'LTV')
})

test('maxPrice: DSR 가 묶는 경우, 스트레스 금리를 쓴다', () => {
  const r = maxPrice(base, { name: 't', ltv: 0.9, dsr: 0.4, stressAddPct: 1.5, cap: null })
  const L = principalFromPayment(0.4 * 8000, 5.5, 30)
  assert.equal(r.price, Math.floor((30000 + L) / 1.03 / 100) * 100)
  assert.equal(r.bindBy, 'DSR')
})

test('maxPrice: 한도가 묶는 경우', () => {
  const r = maxPrice(base, { name: 't', ltv: 0.9, dsr: 1, stressAddPct: 0, cap: 10000 })
  assert.equal(r.price, Math.floor(40000 / 1.03 / 100) * 100)
  assert.equal(r.bindBy, '한도')
})

test('maxPrice: 기존 부채가 DSR 여유를 넘으면 대출 0, 자기자본만 (음수 아님)', () => {
  const r = maxPrice({ ...base, existingAnnualDebt: 5000 }, { name: 't', ltv: 0.7, dsr: 0.4, stressAddPct: 0, cap: null })
  assert.equal(r.loan, 0)
  assert.equal(r.price, Math.floor(30000 / 1.03 / 100) * 100)
  assert.equal(r.bindBy, 'DSR')
})

test('maxPrice: null 규제는 제약 없음, 1+c-LTV ≤ 0 이면 LTV 제약 없음, 전부 없으면 자기자본', () => {
  const r = maxPrice(base, { name: 't', ltv: null, dsr: null, stressAddPct: null, cap: null })
  assert.equal(r.bindBy, '자기자본')
  assert.equal(r.price, Math.floor(30000 / 1.03 / 100) * 100)
  const r2 = maxPrice({ ...base, costRate: 0 }, { name: 't', ltv: 1, dsr: 0.4, stressAddPct: 0, cap: null })
  assert.equal(r2.bindBy, 'DSR')
  assert.ok(Number.isFinite(r2.price) && r2.price > 0)
})

test('toEok: 억 둘째 자리 내림 문자열', () => {
  assert.equal(toEok(47600), '4.76')
  assert.equal(toEok(73099), '7.30')
})
```

- [ ] **Step 2: 실패 확인** — `node --test tests/budget.test.ts` → Expected: FAIL — `Cannot find module '.../public/budget/calc.js'`

- [ ] **Step 3: 구현** — `public/budget/calc.js`

```js
// 최대 매수가 계산 (스펙 2026-10-06-buyable-filter B2). 순수 함수 — tests/budget.test.ts 가 직접 돌린다.
// 단위: 금액 만원, 금리 %, 비율 0~1. 규제 값(rule)은 rules.js — 여기에는 숫자를 박지 않는다.

/** 연 원리금 상환액으로 갚을 수 있는 최대 원금 (원리금균등, 월 상환). */
export function principalFromPayment(annualPayment, ratePct, years) {
  const m = annualPayment / 12
  const n = years * 12
  const r = ratePct / 100 / 12
  if (m <= 0) return 0
  return r === 0 ? m * n : (m * (1 - (1 + r) ** -n)) / r
}

/**
 * P(1+c) = E + L, L ≤ LTV·P, L ≤ L_DSR, L ≤ 한도 → P_max = 셋 중 최소 (없는 제약은 빼고, 다 없으면 E/(1+c)).
 * 결과 price 는 100만원 단위 내림 — 지도 필터의 진입가(억 둘째 자리 내림)와 같은 정밀도.
 */
export function maxPrice(input, rule) {
  const { equity: E, income, existingAnnualDebt, ratePct, years, costRate: c } = input
  const k = 1 + c
  const cands = [{ by: '자기자본', p: E / k }]
  if (rule.ltv !== null && k - rule.ltv > 0) cands.push({ by: 'LTV', p: E / (k - rule.ltv) })
  let lDsr = Infinity
  if (rule.dsr !== null) {
    const room = Math.max(0, rule.dsr * income - existingAnnualDebt)
    lDsr = principalFromPayment(room, ratePct + (rule.stressAddPct ?? 0), years)
    cands.push({ by: 'DSR', p: (E + lDsr) / k })
  }
  if (rule.cap !== null) cands.push({ by: '한도', p: (E + rule.cap) / k })
  // 자기자본 후보는 대출 제약이 하나도 없을 때만 답이 된다 (대출 제약이 있으면 그것들이 항상 E/k 이상).
  const loanCands = cands.filter((x) => x.by !== '자기자본')
  const best = loanCands.length ? loanCands.reduce((a, b) => (b.p < a.p ? b : a)) : cands[0]
  const price = Math.floor(best.p / 100) * 100
  return { price, loan: Math.max(0, Math.round(price * k - E)), bindBy: best.by }
}

/** 만원 → "7.30" (억, 둘째 자리 내림). */
export function toEok(manwon) {
  return (Math.floor(manwon / 100) / 100).toFixed(2)
}
```

- [ ] **Step 4: 통과 확인** — `node --test tests/budget.test.ts` → Expected: PASS (7 tests).
  "DSR 여유 초과" 케이스에서 `loan` 이 `0` 이 아니라 반올림 오차(`price` 내림 때문에 음수)로 나오면 `Math.max(0, …)` 가 막는지 확인한다.

- [ ] **Step 5: 커밋**

```bash
git add public/budget/calc.js tests/budget.test.ts
git commit -m "feat(budget): 최대 매수가 계산 (LTV·DSR·한도·부대비용)"
```

---

### Task 6: 규제 값 조사 + 예산 페이지 (스펙 B1·B3·B4)

**Files:**
- Create: `public/budget/rules.js`, `public/budget/index.html`

**Interfaces:**
- Consumes: Task 5 `maxPrice`, `toEok`
- Produces: `RULES = { asOf: string, sources: string[], scenarios: Rule[] }` (`Rule` 은 Task 5 의 `rule` 형태)

- [ ] **Step 1: 시행 중인 규제 값 조사 (추측 금지, 스펙 B3)**

WebSearch(`mode: extended`)·WebFetch 로 **금융위원회(fsc.go.kr)·국토교통부(molit.go.kr) 보도자료 원문**에서 오늘(작업일) 시행 중인 값을 찾는다:
1. 주택담보대출 LTV — 규제지역(투기과열·조정대상) / 비규제지역 / 생애최초 (수도권 기준)
2. 차주 단위 DSR 비율 (은행권)
3. 스트레스 DSR 가산 금리 — 수도권 주담대 단계·값
4. 수도권·규제지역 주담대 최대 한도(금액)

값마다 보도자료 URL·시행일을 적는다. **원문에서 확인 못 한 값은 `null`** 로 두고 `note` 에 "미확인" 을 쓴다. 조사 결과를 아래 형식으로 `public/budget/rules.js` 에 쓴다 — 시나리오 개수·이름은 조사 결과대로(규제지역/비규제지역/생애최초가 같으면 합친다).

```js
// 대출 규제 시나리오 (스펙 2026-10-06-buyable-filter B3). 값은 금융위·국토부 보도자료 원문에서 옮긴다 — 추측 금지.
// 확인 못 한 값은 null (calc.js 는 null 을 "제약 없음"으로 계산하므로 페이지가 "미확인" 을 함께 보여 준다).
// 규제가 바뀌면 이 파일만 고친다.
export const RULES = {
  asOf: '2026-10-06',
  sources: [
    // 'https://www.fsc.go.kr/...' — 조사한 보도자료 URL 을 값마다 하나 이상
  ],
  scenarios: [
    // { name: '규제지역(수도권)', ltv: 0.4, dsr: 0.4, stressAddPct: 1.5, cap: 60000, note: 'LTV: …보도자료(2025-..-..) / 한도: …' },
    // { name: '비규제지역', ltv: 0.7, dsr: 0.4, stressAddPct: 1.5, cap: null, note: '…' },
  ],
}
```
(위 주석 속 숫자는 형식 예시다. 실제 값은 조사 결과로만 채운다 — 예시를 그대로 남기지 않는다.)

- [ ] **Step 2: 페이지 작성** — `public/budget/index.html`

```html
<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>예산 계산</title>
<style>
  :root { --bg:#fff; --fg:#1a1c1f; --muted:#6b7280; --line:#e5e7eb; --accent:#2563eb; }
  @media (prefers-color-scheme: dark) { :root { --bg:#111317; --fg:#e8eaed; --muted:#9aa0a6; --line:#2a2d33; --accent:#60a5fa; } }
  body { margin:0; background:var(--bg); color:var(--fg); font:15px/1.5 system-ui, sans-serif; }
  main { max-width:560px; margin:0 auto; padding:16px; }
  h1 { font-size:20px; margin:8px 0 4px; }
  p.lead, .note { color:var(--muted); font-size:13px; }
  label { display:flex; justify-content:space-between; align-items:center; gap:12px; min-height:44px; border-bottom:1px solid var(--line); }
  input { width:9em; font:inherit; padding:6px 8px; text-align:right; background:transparent; color:inherit; border:1px solid var(--line); border-radius:6px; }
  .result { margin-top:16px; padding:12px; border:1px solid var(--line); border-radius:10px; }
  .price { font-size:24px; font-weight:700; }
  code { background:var(--line); padding:1px 6px; border-radius:4px; }
</style>
</head>
<body>
<main>
  <h1>살 수 있는 최대 금액</h1>
  <p class="lead">입력값은 저장하지 않는다. 결과의 <code>진입가 ≤ X.XX</code> 를 지도 목록의 필터 → 직접 입력(진입가 금액, 이하)에 넣는다.</p>
  <form id="f">
    <label>자기자본 (만원) <input name="equity" type="number" inputmode="numeric" value="30000"></label>
    <label>연소득 (만원) <input name="income" type="number" inputmode="numeric" value="8000"></label>
    <label>기존 대출 연 원리금 (만원) <input name="existingAnnualDebt" type="number" inputmode="numeric" value="0"></label>
    <label>대출 금리 (%) <input name="ratePct" type="number" step="0.01" value="4"></label>
    <label>만기 (년) <input name="years" type="number" value="30"></label>
    <label>부대비용 (매수가 대비 %) <input name="costPct" type="number" step="0.1" value="3"></label>
  </form>
  <div id="out"></div>
  <p class="note" id="src"></p>
</main>
<script type="module">
  import { maxPrice, toEok } from './calc.js'
  import { RULES } from './rules.js'
  const form = document.getElementById('f')
  const out = document.getElementById('out')
  document.getElementById('src').textContent = `규제 기준일 ${RULES.asOf} · 출처 ${RULES.sources.join(' , ') || '없음'} · 대출 실행 조건은 금융기관마다 다르다.`
  const fmt = (v, unit) => (v === null ? '미확인' : `${v}${unit}`)
  function render() {
    const d = Object.fromEntries(new FormData(form))
    const input = {
      equity: Number(d.equity), income: Number(d.income), existingAnnualDebt: Number(d.existingAnnualDebt),
      ratePct: Number(d.ratePct), years: Number(d.years), costRate: Number(d.costPct) / 100,
    }
    out.replaceChildren(...RULES.scenarios.map((rule) => {
      const r = maxPrice(input, rule)
      const box = document.createElement('div')
      box.className = 'result'
      box.innerHTML = `<div>${rule.name}</div>
        <div class="price">${toEok(r.price)}억</div>
        <div>대출 ${toEok(r.loan)}억 · 묶는 조건: <b>${r.bindBy}</b></div>
        <div>필터: <code>진입가 ≤ ${toEok(r.price)}</code></div>
        <div class="note">LTV ${fmt(rule.ltv === null ? null : rule.ltv * 100, '%')} · DSR ${fmt(rule.dsr === null ? null : rule.dsr * 100, '%')} · 스트레스 +${fmt(rule.stressAddPct, '%p')} · 한도 ${fmt(rule.cap === null ? null : toEok(rule.cap), '억')}${rule.note ? ' · ' + rule.note : ''}</div>`
      return box
    }))
  }
  form.addEventListener('input', render)
  render()
</script>
</body>
</html>
```

- [ ] **Step 3: 브라우저 확인**

`npm run dev` 가 떠 있는 상태에서 Playwright 로 `http://localhost:5173/budget/` 를 연다 (Vite 는 `public/` 을 루트에 그대로 서빙한다 — 404 면 `http://localhost:5173/budget/index.html`).
- 시나리오마다 결과 상자가 뜨고, 자기자본을 바꾸면 즉시 다시 계산되는지
- 콘솔 에러 없음
- 결과의 `X.XX` 로 지도(`/?p=…`) 목록 필터 → 직접 입력(진입가 금액, 이하) → 목록 헤더 `통과 / 전체` 가 줄어드는지
스크린샷 `docs/screenshots/budget.png`.

`npm run build` 후 `dist/budget/index.html`·`calc.js`·`rules.js` 가 있는지 확인한다 (배포본 `/post-map/budget/`).

- [ ] **Step 4: 커밋**

```bash
git add public/budget/rules.js public/budget/index.html docs/screenshots/budget.png
git commit -m "feat(budget): 예산 계산 페이지와 규제 시나리오 (출처·기준일)"
```

---

### Task 7: 거래 지속성 `trades12m` (스펙 C1)

**Files:**
- Modify: `scripts/lead50/build.ts:68-84` (`SCHEMA`), `:423` (`OWN_PRICE_KEYS`), `:435-460` (`priceRows`)
- Modify: `scripts/presets/presets.ts`
- Test: `tests/lead50.test.ts`, `tests/presets.test.ts`

**Interfaces:**
- Consumes: `parseTradesBlock(text): AreaGroup[]` (`AreaGroup.count` = 해제 제외 건수)
- Produces: 원본·진입가 사본 속성 `trades12m: number` (건)

- [ ] **Step 1: 실패하는 테스트** — `tests/lead50.test.ts` 끝에 (`priceRows`·`TRADES_BLOCK_ID` import 가 없으면 import 줄에 더한다)

```ts
test('SCHEMA: trades12m 은 면적 구간 진입가 뒤, number·건', () => {
  const keys = SCHEMA.map((f) => f.key)
  assert.equal(keys.indexOf('trades12m'), keys.indexOf('entryPrice84') + 1)
  assert.deepEqual(SCHEMA.find((f) => f.key === 'trades12m'), { key: 'trades12m', label: '최근 12개월 거래', type: 'number', unit: '건' })
})

test('priceRows: trades12m = 평형별 (N건) 합, 거래 블록이 없으면 키 없음', () => {
  const text = ['매매 실거래 (최근 12개월)', '59㎡  9억 5,000  26.08.01  10층  (4건)', '84㎡  12억  26.07.15  3층  (7건)'].join('\n')
  const mk = (id: string, blocks: unknown[]) => ({
    id, project_id: 'p', layer_id: 'l', parent_id: null, geometry: { type: 'Point', coordinates: [127, 37] }, title: id,
    properties: { kbComplexId: id, completion: '2010.01' }, blocks, derived_from: null, created_at: 'c', updated_at: 'u',
  })
  const { originals } = priceRows([mk('a', [{ id: TRADES_BLOCK_ID, type: 'text', text }]) as never, mk('b', []) as never], ['l0', 'l1', 'l2', 'l3', 'l4', 'l5'], 'now')
  assert.equal(originals.find((f) => f.id === 'a')!.properties.trades12m, 11)
  const b = originals.find((f) => f.id === 'b')
  assert.equal(b ? 'trades12m' in b.properties : false, false)
})
```
(블록 줄 형식은 `tradesBlock` 이 만드는 형식 그대로다 — `parseTradesBlock` 정규식 `^(\d+)㎡ {2}(.+?) {2}(\d{2})\.(\d{2})\.(\d{2}) {2}(\S+)층 {2}\((\d+)건\)$`. 금액 문자열은 `formatPrice` 결과와 같아야 하니, 테스트가 금액 파싱에서 실패하면 `formatPrice(95000)` 결과를 찍어 줄을 맞춘다.)

`tests/presets.test.ts` 키 목록에 `'trades12m'` 를 정렬 위치(`stationDistance` 뒤)에 더하고 끝에:

```ts
  assert.deepEqual(PRESETS.trades12m.map((p) => [p.label, p.op, p.value]), [['6건~', 'gte', '6'], ['12건~', 'gte', '12'], ['24건~', 'gte', '24']])
```

- [ ] **Step 2: 실패 확인** — `node --test tests/lead50.test.ts tests/presets.test.ts` → Expected: FAIL

- [ ] **Step 3: 구현**

`scripts/lead50/build.ts` `SCHEMA` — `...AREA_BANDS.map(...)` 줄 바로 아래:

```ts
  // 거래 지속성 (스펙 2026-10-06-buyable-filter C1). 거래 블록 (N건) 합 — 해제 거래는 블록을 만들 때 이미 뺐다.
  { key: 'trades12m', label: '최근 12개월 거래', type: 'number', unit: '건' },
```

`OWN_PRICE_KEYS`:

```ts
const OWN_PRICE_KEYS = ['entryTrade', 'entryPrice', 'ageYears', 'trades12m', ...AREA_BANDS.map((b) => b.key)]
```

`priceRows` 안, `setOrDelete(properties, 'ageYears', …)` 줄 바로 아래:

```ts
    setOrDelete(properties, 'trades12m', groups.length ? groups.reduce((s, x) => s + x.count, 0) : undefined)
```

`scripts/presets/presets.ts` `PRESETS` 에:

```ts
  // 거래 지속성 (C1): 최근 12개월 매매 건수 이상.
  trades12m: [ge('6건~', 6), ge('12건~', 12), ge('24건~', 24)],
```

- [ ] **Step 4: 통과 확인** — `node --test tests/*.test.ts` → Expected: 전부 PASS. `npm run typecheck` → 에러 없음.
  `node scripts/lead50/price.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46 --dry-run` → `entryUpdated` 가 거래 있는 단지 수(≈3,200)로 커진다(새 키라 모두 바뀜).

- [ ] **Step 5: 커밋**

```bash
git add scripts/lead50/build.ts scripts/presets/presets.ts tests/lead50.test.ts tests/presets.test.ts
git commit -m "feat(lead50): 최근 12개월 거래 건수 필드와 버튼"
```

---

### Task 8: 학교·상권 데이터 소스 조사 (스펙 C2 — 구현 없음)

**Files:**
- Create: `docs/research/2026-10-06-location-sources.md`

- [ ] **Step 1: 후보별 실호출·약관 확인**

각 후보에 대해 (1) 공식 페이지에서 제공 형식(API/파일)·갱신 주기, (2) 실제 응답 1건(필드명·좌표계), (3) 이용허락(공공누리 유형 또는 약관의 저장·재배포 허용 — 불변 규칙 1), (4) 단지 3,288개에 붙일 때의 비용(요청 수·파일 크기)을 확인한다. API 키가 필요하면 발급 절차만 적고 키를 만들지 않는다.
- 초품아: 공공데이터포털 "전국초중등학교위치표준데이터" (data.go.kr)
- 상권: 소상공인시장진흥공단 상가(상권)정보 (data.go.kr)
- (참고) 마트·병원·공원: 같은 상가정보의 업종 코드로 되는지, 아니면 별도 소스가 필요한지

- [ ] **Step 2: 판정 문서 작성** — `docs/research/2026-10-06-location-sources.md`

후보마다 `## 이름` 아래 `- 형식:` `- 실호출(날짜, 요청 URL에서 키 제외, 응답 발췌):` `- 좌표계:` `- 이용허락(원문 인용 + URL):` `- 저장 가능 판정: 가능 / 불가 / 미확인` `- 붙일 필드 제안(key·단위·버튼):` 을 채우고, 끝에 `## 다음 스펙 후보` 로 구현 순서를 추천한다. 실호출을 못 한 항목은 "미확인" 과 이유를 쓴다.

- [ ] **Step 3: 커밋**

```bash
git add docs/research/2026-10-06-location-sources.md
git commit -m "docs: 학교·상권 데이터 소스 조사"
```

---

### Task 9: 서버 반영(순서대로) · 브라우저 확인 · 문서

**Files:**
- Modify: `CLAUDE.md` (명령 블록·스크립트 순서 문단), `docs/HANDOFF.md` (상단 상태), Create: `docs/log/2026-10-06.md`

- [ ] **Step 1: 스펙 A10 순서로 dry-run → 실행** (각 단계 dry-run 리포트를 보고 이상이 없을 때만 옵션 없이 실행)

```bash
node scripts/commute/run.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46 --dry-run
node scripts/commute/run.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46
node scripts/lead50/price.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46 --dry-run
node scripts/lead50/price.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46
node scripts/lead50/top9.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46        # trades12m 이 lead50 키라 TOP9 사본에도 전달
node scripts/transit/run.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46 "<GTFS 디렉터리>" --dry-run
node scripts/transit/run.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46 "<GTFS 디렉터리>"
node scripts/presets/run.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46 --dry-run
node scripts/presets/run.ts 92e81c2e-4607-4449-aa37-3dd8ed38bf46
```
Expected: 각 단계 "기록 완료", transit 리포트에 종로5가 레이어 2개, presets 리포트에 새 키가 붙은 레이어 수(원본 6 + 진입가 6 + 교통 9 + TOP9 1 이상).

- [ ] **Step 2: 브라우저 확인 (Playwright, CLAUDE.md "UI 테스트 러너는 없다")**

열려 있던 앱 탭은 새로고침한다(스키마가 바뀌었다). `http://localhost:5173/?p=92e81c2e-4607-4449-aa37-3dd8ed38bf46`:
1. 목록 `필터` 에 "차로 하이닉스 이천", "셔틀 탑승지까지 (하이닉스 이천)", "종로5가까지", "최근 12개월 거래" 버튼이 있다.
2. "차로 하이닉스 이천 1시간" + "진입가 금액 5~6.5억" → `통과 / 전체` 가 줄고 지도 점도 같이 준다.
3. 단지(예: 헬리오시티) 정보 페이지에 출퇴근 값이 숫자(분·m)로 보인다("비어 있음" 이면 스키마 누락).
4. 교통 사본 레이어(예: "역 500m 이내") 하나만 켜고 같은 필터 → 버튼이 있고 걸러진다.
스크린샷 `docs/screenshots/buyable-filter.png`.

- [ ] **Step 3: 문서**

`CLAUDE.md` 명령 블록에 추가:

```bash
node scripts/commute/run.ts <projectId> [--dry-run]   # 캠퍼스 차 소요시간(OSRM)·셔틀 탑승지 거리 → 원본 단지. 스펙 docs/superpowers/specs/2026-10-06-buyable-filter-design.md
```

스크립트 순서 문단에 한 줄: `commute/run.ts` 뒤에는 `lead50/price.ts` → `transit/run.ts` → `presets/run.ts` (사본이 만들 때 원본 속성을 복사한다). 예산 페이지는 `public/budget/` (배포본 `/post-map/budget/`), 규제 값은 `public/budget/rules.js` 만 고친다.

`docs/HANDOFF.md` 상단 "지금 상태" 에 출퇴근·예산·거래 건수 한 문단, `docs/log/2026-10-06.md` 에 이 세션 기록(사업장 직원 수, 셔틀 노선, 이 계획의 실행 결과 리포트 수치).

- [ ] **Step 4: 전체 테스트·빌드 후 커밋**

Run: `node --test tests/*.test.ts` → 전부 PASS · `npm run typecheck` · `npm run build` → 성공

```bash
git add CLAUDE.md docs/HANDOFF.md docs/log/2026-10-06.md docs/screenshots/buyable-filter.png
git commit -m "docs: 출퇴근·예산·거래 건수 필터 반영 기록"
```

push 는 사용자 요청이 있을 때만.
