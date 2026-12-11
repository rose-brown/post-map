# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **이어서 작업한다면 `docs/HANDOFF.md` 를 먼저 읽어라.** 현재 상태·남은 일·사용자가 이미 내린 결정이 거기 있다.
> 세션별 상세 기록은 `docs/log/YYYY-MM-DD.md`.

## 이 저장소의 성격

한 디렉터리에 두 가지가 같이 있다.

1. **앱** (루트) — Vite + React 19 + TS strict + Tailwind v4 + MapLibre + Terra Draw.
   Phase 1(`docs/prompts/02-...` 완료 기준 10개)과 Phase 3(Supabase 다기기 동기화)이 구현돼 있다. **Phase 2 는 목록 필터(F-71 일부)와 필터 버튼만** 있고
   나머지(2-A 공간연산·Undo 는 설계·계획만, 테이블 뷰·파일 업로드·배경지도·경로)는 미착수다.
   Phase 3 은 PRD 대로가 아니라 축소판이다 — 설계는 `docs/superpowers/specs/2026-09-27-phase3-multidevice-sync-design.md`.
2. **프롬프트 세트와 문서** (`docs/`) — 이 제품을 단계적으로 만들기 위한 프롬프트, PRD, 디자인 참조 목업.

`docs/prd-view.html` 은 `PRD.md` 를 **상대경로로 fetch** 한다. 둘을 떼어놓으면 뷰어가 깨진다.

- git 저장소는 https://github.com/rose-brown/post-map (`main`). 현재 진행 상황은 `docs/HANDOFF.md`.
- Phase 2 를 요청받으면 `docs/prompts/03-Phase2-...` 를 따르되, 이제는 **기존 코드를 확장**하는 것이지
  빈 디렉터리에서 새로 시작하는 것이 아니다.

## 명령

```bash
npm run dev         # Vite dev 서버 (기본 5173). 검색·지오코딩 프록시는 여기서만 동작한다
npm run build       # tsc -b && vite build
npm run typecheck   # tsc -b --noEmit
npm test            # node --test 'tests/**/*.test.ts' — 순수 함수(매퍼·링크 결정·lead50·transit)만. glob 따옴표 필수
                    # Windows(cmd)에서는 따옴표 glob 이 안 풀려 "tests 0" 으로 통과한 척한다 → node --test tests/*.test.ts
node --test tests/mappers.test.ts   # 단일 파일. Node 22 가 .ts 를 타입 제거로 바로 돌린다
node scripts/lead50/run.ts <projectId> [--only 코드,…] [--dry-run]   # 월간선도50 갱신 (월 1회). 스펙 docs/superpowers/specs/2026-09-27-lead50-layer-design.md
node scripts/lead50/top9.ts <projectId> [--dry-run]   # TOP9 사본만 다시 맞춤 (Supabase 키만 필요). run.ts 가 끝에서 자동으로 부른다
node scripts/lead50/price.ts <projectId> [--dry-run]  # 진입가 구간 레이어 6개 (3/5/6.5/8/12억) + 원본의 entryPrice·ageYears. 거래 블록에서 계산, run.ts 가 끝에서 자동으로 부른다
node scripts/presets/run.ts <projectId> [--dry-run]   # 필터 버튼 값을 모든 레이어 스키마에 (lead50 run.ts 가 끝에서 부른다, transit 뒤에는 수동). 실행 뒤 앱 탭은 새로고침
node scripts/transit/run.ts <projectId> <GTFS_DataSet 경로> [--dry-run]   # 지하철 호선 24(역만) + 역세권·선릉/여의도/시청 30분·1시간 레이어. lead50 갱신 뒤 다시 돌린다. 스펙 docs/superpowers/specs/2026-09-29-transit-layers-design.md
node scripts/isochrone/run.ts <projectId> <GTFS_DataSet 경로> [--dry-run]   # 역삼·여의도·시청 등시선 잠긴 레이어 3개. 독립 실행. 스펙 docs/superpowers/specs/2026-12-09-isochrone-layers-design.md
```

스크립트 순서: `lead50/run.ts` 는 끝에서 `top9 → price → presets` 를 알아서 부른다. `price.ts` 만 따로 돌렸으면 `top9.ts`(사본에 새 속성 전달) → `presets/run.ts` 순으로 잇고,
`transit/run.ts` 뒤에도 `presets/run.ts` 를 다시 돌린다. 모두 스크립트 소유 키만 쓴다(lead50 스펙 D7). 쓰기 전에 항상 `--dry-run`.
**lead50 `SCHEMA` 에 필드를 더하면 `transit/run.ts` 도 다시 돌려야** 교통 사본 레이어 7개(역 500m·선릉/여의도/시청)에 그 필드가 붙는다 — 사본은 만들 때의 스키마·속성을 복사한다 (2026-09-30 진입가 금액 버튼이 선릉 1시간 이내에만 없었다).

배포: **`main` 에 push 하면** `.github/workflows/deploy.yml` 이 빌드해 GitHub Pages(`/post-map/`)에 올린다.
빌드 env 는 Actions 시크릿 `VITE_VWORLD_KEY`·`VITE_SUPABASE_URL`·`VITE_SUPABASE_ANON_KEY`.
`gh-pages` 브랜치는 옛 수동 배포본일 뿐 서비스되지 않는다 — 거기에 올리지 마라.
배포본에는 dev 프록시가 없어 검색·지오코딩이 자동으로 꺼진다 (`providers/geocoding.ts` 의 `DEV || VITE_SEARCH_PROXY`).

**UI 테스트 러너는 없다.** Phase 1 검증은 Playwright MCP 로 브라우저를 직접
몰아서 했고(완료 기준 10개), 결과 스크린샷이 `docs/screenshots/` 에 있다. 동작을 바꿨으면 같은 방식으로
직접 확인해라 — "타입이 통과하니 된다"로 끝내지 마라. 이 프로젝트에서 실제로 난 버그는 대부분 타입을 통과했다.

**저장 게이트 자체 점검** (불변 규칙 1이 아직 살아 있는지 확인하는 사실상의 테스트):

```bash
cat > src/__gate.ts <<'EOF'
import { fromProvider } from './persist/persistable'
import { geocoder } from './providers/geocoding'
export const x = fromProvider(geocoder, { a: 1 })
EOF
npx tsc -b --force        # TS2345 가 나야 정상 ('false' is not assignable to type 'true')
rm src/__gate.ts
```

## 구현 아키텍처 — 여러 파일을 읽어야 보이는 것

### 저장 게이트 (불변 규칙 1이 타입으로 강제되는 경로)

`persist/persistable.ts` → `providers/geocoding.ts` → `db/repo.ts` 세 파일을 같이 봐야 보인다.

- `repo.ts` 의 모든 저장 함수는 `Persistable<T>` 만 받는다.
- `Persistable<T>` 를 만드는 길은 둘뿐이다: `userInput()` (사용자가 직접 입력·클릭한 값) 과
  `fromProvider(p, v)` — 이때 `p` 는 `ProviderPersistence<true>` 여야 한다.
- `geocoder` 는 `GeocodingProvider<false>` 로 **타입에 박혀** 있다. 저장 경로에 끼우면 컴파일이 깨진다.
- 그래서 검색 결과로 만드는 Feature 는 **좌표만** 저장되고, 주소·장소명은 `displayOnly()` 로 화면에만 쓴다
  (`ui/SearchBox.tsx`, 표시는 `ui/InfoPage.tsx` 의 `address-hint`).

약관에서 저장 허용이 확인되면 `geocoding.ts` 의 `canPersistResults` 한 줄만 `true` 로 바꾸면
`SearchBox` 의 이미 존재하는 분기가 살아나 제목·주소가 함께 저장된다.

### 지오메트리 소유권 — Terra Draw 와 스토어가 나눠 갖는다

가장 헷갈리는 부분이다. `map/MapView.tsx` 와 `store/useStore.ts` 를 같이 읽어야 한다.

- **사용자가 그린 도형**은 Terra Draw 가 소유한다. `idStrategy` 로 TD 의 id 를 우리 `Feature.id` 와
  **같은 값**으로 맞춰 둬서 두 쪽을 id 로 대응시킨다.
- **스토어가 진실의 원천**이다. TD 의 `finish` / `change(type==='update')` 이벤트를 받아 스토어에 반영하고,
  반대로 스토어에 있는데 TD 에 없는 도형(예: 검색으로 만든 point)은 동기화 이펙트가 `addFeatures` 로 채운다.
  이 동기화는 "한 번만 올린다"가 아니라 **매번 빠진 것을 채우는** 방식이어야 한다.
- **동심원 링은 Terra Draw 에 넣지 않는다.** 파생 도형이라 편집 대상이 아니고,
  `rings` / `ringLabels` 라는 별도 MapLibre GeoJSON 소스로 그린다. 그래서 TD 에 올릴 때는 항상
  `!f.derivedFrom` 으로 거르고, 지도에 그릴 때는 `visibleRings` (`map/rings.ts`) 로 보이는 레이어의 링만 추린다.
- 링은 `parentId` 로 중심 point 를 참조한다. 중심을 지우면 `removeFeature` 가 cascade 로 같이 지우고,
  중심을 끌면 `change` 핸들러가 링을 다시 그린다.

### 저장 경로 (`db/repo.ts`) — 서버가 진실의 원천 (Phase 3)

쓰기는 **500ms 디바운스 배치**로 Supabase 에 간다. 매 키 입력마다 요청하지 않는다.
따라서 **서버를 직접 읽기 직전에는 `flush()` 를 불러야 한다** — 내보내기가 그렇게 한다.
`onSaveState()` 구독이 상단바의 "저장됨 · 방금" / "저장 실패 · 다시 시도"(`retryFlush`) 를 만들고,
`hasUnsaved()` 가 `beforeunload` 경고를 건다. **온라인 우선**이라 오프라인 큐가 없다 (알고 고른 트레이드오프).
`repo.ts` 공개 함수 시그니처는 Phase 1 과 같아서 스토어·UI 는 저장소 교체를 모른다.

IndexedDB(`db/db.ts`, Dexie)는 읽기 경로에서 빠졌다. 남은 용도는 `db/migrate-local.ts` 의 **이관 원본**뿐이고,
이관은 복사만 하고 로컬을 지우지 않는다 (F-81).

### 프로젝트 링크 = 권한 (Phase 3) — 로그인이 없다

`db/project-link.ts` → `ui/StartGate.tsx` → `db/supabase.ts` → `supabase/schema.sql` 을 같이 봐야 보인다.

- 어느 프로젝트를 열지는 `?p=<uuid>` → localStorage → 없음 순으로 정한다. 정해지면 URL·localStorage 양쪽에 남긴다.
  없으면 `StartGate` 가 "로컬 기록 서버로 복사" 또는 "새로 시작"을 묻는다. **다른 기기는 링크 없이는 같은 지도를 못 연다**
  — 그래서 상단바에 "링크 복사" 버튼이 있다.
- `setActiveProject(id)` 가 모든 요청에 `x-project-id` 헤더를 붙이는 클라이언트를 만든다. RLS 정책은
  `request.headers` 의 그 값과 행의 `project_id` 를 비교한다. 헤더가 없으면 NULL 비교로 0건 — 목록 열람이 막힌다.
- 새 프로젝트 uuid 는 **클라이언트가 만든다** (`createProject`). 헤더 없는 INSERT 예외 정책은 두지 않는다 (아래 함정 참조).
- 이미지: Storage 버킷 `blobs` 는 public, 경로 `{projectId}/{blobId}`. 읽기는 URL, 쓰기·삭제·목록은 경로 첫 폴더 = 헤더인 정책.
  메타는 `public.blobs` 테이블. FK cascade 는 메타만 지우므로 피처·레이어 삭제 전에 `purgeBlobsOfFeatures` 가 객체를 먼저 지운다.
- `geometry` 는 PostGIS 가 아니라 **jsonb** 다 (스펙 D6 — 공간 연산이 전부 클라이언트 turf).
- 스키마·정책 변경: Supabase MCP(`.mcp.json`)의 `apply_migration` 으로 원격에 넣고 **`supabase/schema.sql` 도 같이 고친다**.
  둘이 어긋나지 않게 유지한다. 정책은 SQL 로 확인하지 말고 anon 역할로 **실제로 막히는 것을** 봐라
  (`begin; set local role anon; select set_config('request.headers','{...}',true); ...; rollback;`).

### 지도 준비 시점

`MapView` 의 모든 이펙트는 `mapReady` 상태로 게이트한다. **`map.isStyleLoaded()` 를 게이트로 쓰지 마라** —
타일 로딩 중 false 로 흔들려서, 그걸로 막았더니 동심원이 영구히 렌더되지 않았다.

### 목록 필터와 버튼 (Phase 2-B 의 F-71 일부)

`src/filter.ts` → `ui/FilterBar.tsx`·`ui/FeatureList.tsx` → `map/MapView.tsx` → `scripts/presets` 를 같이 봐야 보인다.
스펙 `docs/superpowers/specs/2026-09-30-list-filter-design.md`(D1~D11), `…-filter-buttons-design.md`(E1~E13).

- 조건은 스토어 `filters` 에만 있다(저장 안 함, 새로고침하면 사라짐). 판정 `matches` 는 순수 함수이고 **세 곳이 같은 `activeFilter` 결과를 쓴다**:
  목록 행, Terra Draw 동기화 이펙트(걸러진 도형은 숨긴 레이어와 같은 `removeFeatures` 경로), 아이콘 소스 `pointIcons`. 새 표시 경로를 만들면 여기에도 걸어라.
- 지도에서는 **선택된 도형이 필터를 건너뛴다**(목록은 아님) — 없으면 필터 중 새로 찍은 점이 `finish → select` 직후 지워진다. 동심원(`rings`)은 거르지 않는다.
- 대상은 보이는 레이어의 number·text 스키마 필드를 key 로 합친 것(같은 key 는 먼저 나온 정의). 필드가 안 보이게 된 조건은 지우지 않고 "적용 안 됨".
- **버튼 값은 데이터다** — 스키마 필드의 `presets`. 값 표는 `scripts/presets/presets.ts` 에만 있고 `presets/run.ts` 가 key 로 모든 레이어에 덮어쓴다(앱은 편집하지 않는다).
  버튼으로 만든 조건은 `preset: true` 이고 **같은 key 끼리 OR**, 직접 입력 조건·다른 key 는 AND. 구간 버튼의 `between` 은 양끝 포함이라 상한을 데이터 정밀도 한 칸 아래로 둔다
  (진입가 `entryPrice` 는 억 둘째 자리 **내림** — 진입가 구간 레이어 `[하한, 상한)` 과 개수가 같다).
- 목록이 수천 행이라 `Row` 는 `memo`, `goTo` 는 `useCallback`, 필터는 `useDeferredValue` 로 늦춰 쓴다. 빼면 필터 입력 한 글자에 1초 넘게 걸렸다.

### 잠긴 레이어 — Terra Draw 밖에서 그림으로만 (등시선)

`src/lockedLayers.ts` → `map/MapView.tsx` → `store/useStore.ts` → `scripts/isochrone/run.ts` 를 같이 봐야 보인다. 스펙 `docs/superpowers/specs/2026-12-09-isochrone-layers-design.md`(R1~R8).

- `layer.locked` 인 레이어의 도형은 **Terra Draw 에 올리지 않는다** — 동기화 이펙트에서 숨긴 레이어와 같은 제외 경로. Terra Draw 는 구멍 있는 Polygon·MultiPolygon 을 거부하고, 올리면 클릭을 가로챈다.
- 대신 GeoJSON 소스 `locked` + 층 `locked-fill`(fill-opacity 0.42)·`locked-line-casing`(흰색 외곽선)·`locked-line`·`locked-circle` 이 그린다(`lockedFeatureCollection`, 색은 도형 `properties.color` ?? 레이어 색). 클릭 핸들러는 일부러 없다 → 밑의 단지 점 클릭이 그대로 Terra Draw 로 간다. 라벨은 기존 `pointLabels` 가 그린다.
- 잠긴 레이어 도형은 **일반 속성 필터를 건너뛰지만(`passesFilter`), 구간 필터(`bandRange`, 미저장)는 따른다** — 단지에 진입가 필터를 걸어도 띠·역이 남고, 반대로 `ui/BandFilter.tsx` 바 차트·슬라이더(`extractBandBins`, `matchesBandRange`)로 `bandMin`/`bandMax`/`bandValue`/`bandUnit` (`RESERVED_PROPERTY_KEYS` 포함) 기반 구간만 좁히면 `locked` 소스·`pointLabels`·`FeatureList` 가 같이 걸러진다.
- 새 도형의 대상 레이어는 `drawTargetId` — 잠긴 레이어는 활성 레이어가 될 수 없다(첫 잠기지 않은 레이어로). 안 그러면 그린 점이 TD 에서 바로 빠져 사라진 것처럼 보인다.
- 잠금은 **지도 한정**: 목록 → 정보 페이지 편집·삭제, 레이어 패널 이름·색·삭제는 막지 않는다. 앱에 잠금을 켜고 끄는 UI 는 없다 — 스크립트가 `PATCH layers {locked:true}` 로 켠다(`ensureLayer` 는 `locked:false` 로 만든다).
- 띠는 turf `isobands` 결과를 **`renest` 로 다시 묶어** 쓴다 — isobands 가 구멍을 엉뚱한 폴리곤에 붙여 시청 80~90분 띠가 시청역을 덮었다(2026-12-09). MapLibre 는 감기 방향으로 껍질·구멍을 가르므로 방향도 맞춘다.

### 레이어 그룹핑과 표시 상태 (`src/layerGroups.ts` · `ui/LayerPanel.tsx`)

- `groupLayers` 는 도메인 용어 없이(`불변 규칙 6`) `LayerStyle.group` 또는 레이어 이름의 공백·괄호 패턴 빈도(2개 이상 모인 접두/접미)로 유사 레이어를 묶고, 단독·기본 이름(`레이어 N`)은 `일반` 으로 분류한다.
- `LayerPanel` 상단에는 현재 켜진 레이어만 모아 `표시 중` 섹션으로 고정하고, 각 행은 켜짐(`visible`) 여부와 그리기 대상(`activeLayerId`)·잠금(`locked`)을 배경·좌측 색 막대·굵은 글씨·배지로 구분한다.

## 제품 아키텍처 (문서를 읽어야 보이는 부분)

**계층**: `Project → Layer → Feature`. Feature 는 GeoJSON geometry + `properties`(레이어 `PropertySchema` 필드)
+ `blocks`(노션형 자유 블록 배열). `Template` = 스키마 필드 묶음 + 블록 프리셋.
`properties` 는 스키마 필드와 스키마 밖 자유 필드를 **둘 다 허용**하되, 테이블 조회·필터·집계 대상은 스키마 필드뿐이다.
값이 없으면 **키를 아예 저장하지 않는다**(`null` 을 넣지 않는다).

**Phase 경계 = 저장소 경계**였다: Phase 1~2 는 IndexedDB, Phase 3 부터 Supabase. **Phase 3 을 먼저 했으므로 Phase 2 는 서버 저장 위에서 만든다**
(PostGIS 는 쓰지 않는다 — geometry 는 jsonb, 스펙 D6).
`db/db.ts` 의 스키마 버전과 `db/migrations.ts` 는 이제 이관 직전에 옛 로컬 데이터를 올리는 데 쓰인다
(`migrateLocalToServer` 가 `runMigrations()` 를 먼저 부른다).

**어댑터 경계**: `GeocodingProvider` / `BasemapProvider` 인터페이스로 제공자를 갈아끼운다.
단, **인터페이스만 정의하고 구현체는 Phase당 하나씩만** 만든다 — 과설계 금지가 명시돼 있다.

## 불변 규칙 (어기면 설계가 깨진다)

1. **`canPersistResults`** — 가장 중요한 제약. 저장이 불허인 제공자의 응답이 저장소(서버)로 흘러가면
   **타입 수준에서 막혀야** 한다. 외부 API를 새로 붙일 때마다 저장 허용 여부를 먼저 확인한다.
   **예외 하나:** `scripts/lead50` 은 KB 응답을 앱 게이트 밖에서 Supabase 에 직접 저장한다 (약관 미확인, 사용자 결정 — 스펙 D2).
2. 저장 좌표계는 **EPSG:4326 단일**. 변환은 업로드·표시 단계에서만, 원본 좌표계는 메타데이터로 보존.
3. 거리·면적은 **측지 계산**(`map/rings.ts` 의 `turf.circle`). 픽셀·단순 위경도 차 금지.
4. **API 키를 클라이언트 번들에 넣지 않는다.** 검색·지오코딩 키는 `vite.config.ts` 의 dev 프록시 뒤에 있다
   (배포용 서버 프록시는 아직 없다 — 원래 계획은 Supabase Edge Function). 예외는 둘이고 이유를 주석에 남겼다:
   도메인 등록 방식인 VWorld 타일 키, 공개 전제인 Supabase publishable 키(방어선은 RLS, `db/supabase.ts`).
5. 모든 지오메트리는 **GeoJSON** 으로 주고받는다. 내부 표현을 따로 만들지 않는다.
6. **도메인 용어를 코드에 박지 않는다.** 매물·단지·임장 같은 말은 `src/templates/*.ts` 데이터로만 존재하고,
   코드 분기로 도메인을 구분하지 않는다.
7. 모바일 우선. 좁아지면 지도가 줄어드는 게 아니라 패널이 바텀시트가 된다(3단 스냅).
   터치 타깃 44px 은 `pointer: coarse` 미디어쿼리가 아니라 레이아웃 조건으로 보장한다.

## 이미 물린 함정

Phase 1 구현 중 실제로 시간을 잡아먹은 것들이다. 같은 것을 다시 밟지 마라.

- **`optimizeDeps.exclude: ['maplibre-gl']` 를 지우지 마라.** Vite 사전 번들링이 MapLibre 워커 경로를 깨서
  `maplibre-gl-worker.mjs` 가 404 가 된다. 그러면 **벡터 레이어만** 렌더되지 않는다 —
  래스터 배경지도는 멀쩡해서 원인이 안 보인다.
- **Terra Draw 는 소수점 9자리를 넘는 좌표를 조용히 거부한다** (`excessive precision`). VWorld 는 14자리를 준다.
  외부 좌표는 제공자 경계에서 절삭한다. `addFeatures()` 의 반환값(검증 결과)을 버리지 마라.
- **zustand 셀렉터 안에서 파생 배열·객체를 만들지 마라.** 매 렌더마다 새 참조가 나와 무한 루프가 난다.
  스토어에서는 안정적인 배열만 받고 `useMemo` 로 파생해라.
- **`maplibre-gl` v6 에는 default export 가 없다.** `import { Map as MapLibreMap, NavigationControl, ... }`.
- **사각형·원 도구는 드래그가 아니라 클릭 → 이동 → 클릭** 이다. 하단 힌트 알약이 이걸 안내한다.
- **Terra Draw select 모드의 `flags` 는 모드 이름으로 키를 잡는다** (`polygon`, `linestring`, …).
  꼭짓점 편집은 `flags[mode].feature.coordinates.draggable`.
- **HTML5 drag-and-drop 을 쓰지 마라** — 터치에서 동작하지 않는다. 블록 순서 변경은 포인터 이벤트로 구현돼 있다.
- **스토어 선택을 풀 때 Terra Draw 선택도 풀어야 한다.** 안 풀면 TD 가 그 도형을 선택된 채로 들고 있어 같은 점을 다시 눌러도 `select` 이벤트가 오지 않았다 — 정보 페이지가 안 열렸다 (`MapView` 선택 동기화 이펙트, 2026-09-30).
- **스토어에서 도형을 지울 때 Terra Draw 에도 알려야 한다.** 스토어·서버만 고치면
  도형이 지도에 계속 그려져서 "삭제가 안 된다"로 보인다. 지금은 동기화 이펙트가 양방향이라
  (`syncedIds` 기준으로 고아 제거) 정보 페이지 삭제·레이어 삭제·cascade 가 모두 덮인다.
  새 삭제 경로를 만들 때 이 이펙트를 우회하지 마라.
- **숨긴 레이어의 도형은 Terra Draw 에 올리지 않는다** (`MapView` 동기화 이펙트). 투명하게만 두면 점이 남고 클릭도 잡혔다.
  그리고 **도형마다 `updateFeatureProperties` 를 부르지 마라** — 호출마다 TD 가 전체를 다시 그려 3,950 도형에서 13초가 걸렸다.
  추가·제거(`addFeatures`/`removeFeatures`)는 배치 한 번이다. 아이콘·색은 올릴 때 넣고 바뀐 것만 알린다.
- **서버는 한 응답을 1000행으로 자른다** (PostgREST max-rows). `loadAll` 은 페이지를 이어 받는다.
  목록을 읽는 새 경로도 같은 처리가 필요하다 (`featureIdsOfLayers` 는 아직 1000행에서 잘린다).
- **비동기 초기화는 직렬화해야 한다.** `useStore.init()` 은 `initPromise` 로 묶여 있다. 이 가드가 없으면
  StrictMode 이중 마운트가 프로젝트를 두 개 만들고, 도형이 들어간 프로젝트와 화면이 로드한 프로젝트가 갈린다.
- **Playwright 로 지도를 클릭할 때**: 정보 패널이 열리면 지도가 리사이즈되므로 화면 좌표를 **매번 다시** 계산해라.
  패널 폭 전환 애니메이션 중에 측정하면 잘못된 값을 읽는다.
- **RLS + `INSERT … RETURNING`**: 반환 행도 SELECT 정책(`using`)을 통과해야 한다. 그래서 헤더 없는
  INSERT 정책을 따로 둬도 supabase-js `.insert().select()`·`Prefer: return=representation` 은 42501 이다.
  새 프로젝트 uuid 는 클라이언트가 만들어 헤더에 먼저 박는다 (`repo.ts` 의 `createProject`).
- **Storage 삭제에도 SELECT 정책이 필요하다.** 없으면 `remove()` 가 403 이다. Storage API 도
  `x-project-id` 헤더를 `request.headers` 로 넘긴다(실측) — 정책은 `storage.foldername(name)[1]` 로 조인다.
- **Playwright 로 앱 상태를 볼 때 전역을 새로 노출하지 마라.** 스토어는 콘솔에서 `import()` 하되 URL 은
  `performance.getEntriesByType('resource')` 에서 `/store/useStore` 를 찾아 쓴다 — HMR 뒤에는 `?t=` 가 붙어서 고정 경로로 import 하면 앱과 다른 빈 인스턴스가 온다.
  지도·Terra Draw 인스턴스는 `.maplibregl-map` 요소의 `__reactFiber…` 에서 `.return` 을 타고 올라가 훅의 ref(`getCanvas`·`getSnapshot` 을 가진 것)를 찾는다.
- **Git Bash 에서 `BASE_PATH=/` 는 `/Program Files/Git/` 로 바뀐다.** 배포 빌드를 로컬에서 볼 때는 `BASE_PATH=./ npx vite build --outDir …` + `vite preview --outDir …`
  (`vite preview` 는 `base` 를 `/` 로 보므로 기본 빌드 `/post-map/` 은 흰 화면이다).
- **Claude in Chrome 확장은 localhost 를 사이트 권한으로 막는다.** Playwright MCP 가 없으면
  `~/.npm/_npx/*/node_modules/playwright` + `~/Library/Caches/ms-playwright` 캐시 브라우저를
  `executablePath` 로 지정해 스크립트로 몬다. 다기기는 `localhost` 와 `127.0.0.1` 두 오리진으로 흉내 낸다.

## 확인된 KTDB GTFS 사실 (2025-03판 실측, `scripts/transit`)

- 원본은 저장소 루트의 `대중교통GTFS(2025년 기준)/` 에 두되 **커밋하지 않는다** (`.gitignore`, 1.4GB·재배포 조건 미확인).
- 수도권 도시철도 = `route_id` 접두사 `RR_ACC1_S-1-`, 역 = `RS_ACC1_S-1-`. `route_type` 은 KTDB 자체 코드라 보지 않는다.
- 역은 호선별로 따로 있다 (`시청(1호선)`). 직결 구간은 두 호선이 같은 stop_id 를 쓴다 (4호선·수인분당, 경의중앙·서해선).
- **급행 표시 없이 역을 건너뛰는 운행**이 일반 route 안에 섞여 있다 — 선을 그릴 때 건너뛴 현을 걸러야 한다 (`lineStopOrders`).
- `shapes.txt` 가 없다. 선은 역을 운행 순서로 이은 것이다. 나머지는 스펙 3절.
- **7호선 남행(`07-1D`)은 16시 이후 75회뿐이다**(북행 `07-1U` 204회) — 원본 결함. 대기시간은 창 안에 한 방향만 없으면 반대 방향 배차를 쓴다.
- 대기시간 = 방향별 07~09시 배차간격 ÷ 2, 탈 때마다 (정류장 `P:`·열차 위 `R:a>b` 그래프, 스펙 `2026-09-30-transit-wait`). 정점 키에 `>`·`|` 를 쓴다. 대기를 바꾸면 `price.ts`·`top9.ts` 도 다시 돌린다 — 사본이 원본 속성을 복사한다.

## 확인된 KB 데이터허브 · 국토부 실거래 API 사실 (실호출로 확인, `scripts/lead50`)

자세한 것은 스펙 3.1. 다시 조사하지 않아도 되는 요점만:

- **KB 내부 API 는 한글 파라미터 키까지 인코딩해야 한다** (`URLSearchParams`). `curl --data-urlencode` 는 값만 인코딩해 본문 없는 400.
- 지역 목록은 시도 한 번 조회로 **평면 목록**(시와 하위 구가 같이). 시 코드로 다시 내려가면 시도 전체가 또 온다.
- 지역 순위는 TOP 코드와 무관하게 최대 50. 화성시 신설 4개 구는 KB 가 500 → 화성시로 대체.
- 국토부 `serviceKey` 는 **디코딩된 값**. Encoding 키를 그대로 넣으면 403 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR`.
- 화성시 거래는 신설 구 코드(41591/41593/41595/41597)로만 나온다. `41590` 은 0건.
- 실거래 매칭은 **(법정동명, 지번)**. 이름 매칭은 오매칭을 냈다. 읍·면은 국토부가 "가평읍 대곡리" 라 KB `구주소` 에서 리까지 만든다.

## 확인된 VWorld API 사실 (추측이 아니라 실호출로 확인)

발급 키 하나가 **타일·검색·지오코딩에 모두** 동작한다. 아래는 다시 조사하지 않아도 된다.

- 타일 `https://api.vworld.kr/req/wmts/1.0.0/{key}/{layer}/{z}/{y}/{x}.{ext}` — **z/y/x 순서**,
  GoogleMapsCompatible(EPSG:3857), 최대 줌 19. Base·midnight·white·Hybrid=png, Satellite=jpeg.
  위성에는 지명이 없어 Hybrid 를 겹쳐야 한다.
- 검색 `/req/search` (`type=place` | `type=address` + `category=road|parcel`), 지오코딩 `/req/address`
  (`request=getcoord`), 역지오코딩 (`request=getaddress`, `type=both`). 응답 구조는
  `src/providers/geocoding.ts` 상단 주석에 실측 그대로 적어 뒀다.
- 레이어명·줌 범위의 1차 출처는 `.../WMTSCapabilities.xml` 이다.

**여전히 미확인**: 이용약관 원문·상업적 이용 가능 여부·쿼터 (vworld.kr 크롤링 차단).

## 프롬프트 합성 규칙 (`docs/prompts/` 세트의 핵심 구조)

`00-공통-컨텍스트.md` 는 프롬프트가 아니라 **모든 Phase 프롬프트 앞에 전문이 그대로 붙는 컨텍스트 블록**이다.
실제 투입 단위는 항상 `00 전문 + NN 전문` 이다. 따라서:

- 스택·불변 규칙·데이터 모델처럼 **모든 Phase에 걸리는 내용은 `00`에만** 둔다. Phase 파일에서 재서술하면 중복으로 들어간다.
- Phase 파일은 `완료 기준` → `구현 범위` → `하지 말 것` → `결과 보고` 구조를 지킨다. `하지 말 것`이 Phase 경계를 강제하는 장치다.
- `01`은 대화용(Claude), `02` 이후는 Claude Code 투입용이다.

## 작업 규칙 (`docs/prompts/00-공통-컨텍스트.md`에 명시된 것)

- 요청한 범위만 구현한다. "있으면 좋을 것 같아서" 추가하지 않는다.
- 요청이 잘못됐다고 판단되면 **한 문장으로 말하고 요청한 대로 계속 진행**한다. 임의로 범위를 좁히거나 넓히지 않는다.
- 스텁·`TODO`·플레이스홀더를 남기지 않는다. 해당 Phase 의 완료 기준을 전부 충족시킨다.
- **외부 API 응답 형식을 추측하지 않는다.** 공식 문서를 확인하고, 확인 불가하면 그 지점을 코드 주석과 최종 보고에 명시한다.
- 문서는 필요한 만큼만. 커밋은 기능 단위로 쪼갠다.

## `docs/mockup/임장 지도 프로토타입.dc.html`

Design Compiler 목업(`<x-dc>` + `text/x-dc` 스크립트)이다. **실행 가능한 소스가 아니고, 로컬에서 렌더되지도 않는다** —
참조하는 `./support.js` 와 `_ds/wanted-design-system-.../` 가 이 디렉터리에 없다.
임장(부동산) 도메인에 하드코딩돼 있고(`PROP_PRESETS`, `TEMPLATES`, `SEED`), 지도는 좌표가 아니라 `x`/`y` 퍼센트 가짜 지도다.

**계승하는 것은 UI 구조뿐이다**: 핀 선택 → 정보 페이지 → 속성 목록 + 노션형 블록 편집, 템플릿 1클릭 적용, 하단 힌트 알약.
도메인 하드코딩은 스키마·템플릿 데이터로 치환한다.
(갤러리를 `readAsDataURL` 로 다루는 것도 목업 한정이다. 실제 구현은 Blob + `URL.createObjectURL` 이고,
`data:` URL 로 저장하면 용량이 부푼다. 지금은 Blob 을 Storage 에 올린다.)

## 알려진 불일치·미해결

- `README.md` 의 사용 순서 표가 `04-Phase3-...`·`05-Phase4-...` 를 가리키지만 두 파일은 아직 없다. 존재하는 것은 `00`~`03` 이다.
  표의 Phase 3 설명(PostGIS·인증·팀 권한)도 실제 구현(jsonb·비밀 링크·로그인 없음)과 다르다. PRD 4.4 도 마찬가지.
- `canPersistResults` 가 `false` 라 검색 결과의 주소·장소명이 저장되지 않는다 (위 "확인된 VWorld API 사실" 참조).
- `.env` 의 타일 키와 검색 키가 같은 값이라 dev 프록시가 검색 키를 가려주지 못하고, 두 키 모두 공개 저장소에 노출돼 있다.
  **사용자가 재발급하지 않고 유지하기로 결정했다** (HANDOFF 6번) — 다시 권하지 마라.
- 번들이 1.82MB(gzip 494KB)이고 코드 스플리팅을 하지 않았다.
- **스크립트가 레이어 스키마를 바꾼 뒤, 그 전에 열린 탭(다른 기기 포함)이 레이어를 저장하면 옛 스키마로 덮인다** — `repo.ts` 가 레이어를 행 전체로 upsert 한다. 필터 버튼(`presets`)·새 필드가 사라지면 `node scripts/presets/run.ts`·`price.ts` 를 다시 돌린다. 근본 수정(부분 업데이트)은 안 했다.
- **스키마 밖 숫자 속성은 정보 페이지에서 "비어 있음" 으로 보인다** (`InfoPage` 가 자유 필드를 전부 `type: 'text'` 로 그린다). 스크립트가 만드는 레이어는 스키마에 필드를 넣어 피한다.
- 목록(`ui/FeatureList.tsx`)은 우측 패널(모바일은 바텀시트)에 상시 뜨고 필터가 붙어 있지만, 정렬·열·CSV 가 있는 **테이블 뷰**(F-70·72~75)는 여전히 Phase 2 다.
- 레이어 패널의 레이어별 개수는 필터와 무관한 전체 개수다. 걸러진 개수는 목록 헤더(`통과 / 전체`)에만 나온다.
- **등시선 레이어를 켜면 목록(기록)에 띠 9개·역 600여 개가 같이 뜬다** — 잠금이 지도 한정이라서다(스펙 R7). 두 지역을 같이 켜면 띠가 겹쳐 진해지고 역 라벨이 두 벌 나온다. 한 번에 하나만 보는 게 설계 전제다.
