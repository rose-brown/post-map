# 인수인계 — 2026-12-10

다른 세션에서 이어서 작업하기 위한 기록. **먼저 `CLAUDE.md` 를 읽어라.**
이 문서는 "지금 어디까지 했고 다음에 뭘 해야 하는가"만 담는다.
세션별 전체 기록은 **`docs/log/YYYY-MM-DD.md`** (최근: `2026-12-10.md` 등시선 필터·레이어 그룹핑·동심원 수정, `2026-12-09.md` 등시선, `2026-09-30.md` 필터·버튼, `2026-09-29.md` 지하철·진입가, `2026-09-27.md` Phase 3·월간선도50).

---

## 지금 상태 한 줄

**Phase 3(다기기 동기화)는 완료됐다 — 서버 RLS·Storage 실측과 브라우저 다기기 확인까지 끝났다.**
Phase 2 는 **목록 필터(F-71 일부)와 필터 버튼만** 됐다 — 2-A(공간연산·Undo)는 설계·계획만, 나머지는 미착수. 배포본 https://rose-brown.github.io/post-map/ 에 반영돼 있다.

**월간선도50 레이어 (2026-09-27, 2026-09-29 개편)** — 서울 25구 + 경기 44 지역의 KB 시세총액 상위 단지 3,288개가
프로젝트 `92e81c2e-…` 의 순위 구간 레이어 5개("월간선도50 TOP1~10 (시세총액)" … "TOP41~50")와 "순위 밖"에 나뉘어 있다
(실거래 매칭 97.6%, Top 10 ★). 순위 1~9 사본 레이어 "월간선도50 TOP9 (시세총액)" 은 핀에 숫자. 기록 `docs/superpowers/plans/2026-09-29-lead50-top9-layer.md`.
데이터는 **202608 기준**이다 — KB 는 202609 를 냈다. 이 PC(Windows)의 `.env` 에는 `MOLIT_KEY`·Supabase 키가 모두 있다.
월 1회 `node scripts/lead50/run.ts <projectId> --dry-run` → 리포트 확인 → 옵션 없이 실행.
설계 `docs/superpowers/specs/2026-09-27-lead50-layer-design.md`, 계획 `docs/superpowers/plans/2026-09-27-lead50-layer.md`.

**지하철 레이어 (2026-09-29)** — 같은 프로젝트에 호선 레이어 24개(역 798, 노선색, 점 반지름 3 — 선은 배경지도와 어긋나 없앴다)와 필터 레이어 7개
("역 500m 이내", "선릉/여의도/시청 30분·1시간 이내", 모두 `(월간선도50)` 사본)가 있다. **교통 레이어는 전부 기본 숨김**(사용자 요청). 원본 단지에는
`nearestStation·stationDistance·minSeolleung·minYeouido·minCityHall` 속성이 붙었다 (2km 안에 역이 없는 434개는 키 없음).
출처는 KTDB GTFS 2025-03 (평일 1일, **07~09시 배차 기반 대기 포함** — 2026-09-30, 선릉 30분 444 → 245). **월간선도50 을 갱신하면 `scripts/transit/run.ts` 도 다시 돌린다.**
TOP9 사본에는 교통 속성이 원래 없다(소요시간 버튼이 안 뜬다) — 설계상 lead50 키만 복사한다.

**진입가 구간 레이어 (2026-09-29)** — "진입가 3억 미만 / 3~5억 / 5~6.5억 / 6.5~8억 / 8~12억 / 12억 이상 (월간선도50)" 6개 (468/634/444/329/523/810, 기본 숨김).
진입가 = 평형별 최근 거래 중 최저 (`entryTrade`). 거래 없는 80단지는 없다. lead50 스펙 D13, `scripts/lead50/price.ts`.
설계 `docs/superpowers/specs/2026-09-29-transit-layers-design.md`, 기록 `docs/log/2026-09-29.md`.

**목록 필터 (2026-09-30)** — Phase 2-B 의 F-71 만 먼저 했다. 목록 헤더 `필터` 로 number·text 스키마 필드에 AND 조건
(`이상/이하/사이/포함`), 목록·지도가 같이 걸러진다. 조건은 저장하지 않는다. 동기는 `docs/book/Location.json` 입지 체크리스트로
월간선도50 을 좁혀 보는 것. 진입가·입주년차 숫자 필드(스펙 7절 0순위)는 필터 버튼 작업에서 했다.
설계 `docs/superpowers/specs/2026-09-30-list-filter-design.md`, 계획 `docs/superpowers/plans/2026-09-30-list-filter.md`, 기록 `docs/log/2026-09-30.md`.

**필터 버튼 (2026-09-30)** — 아실식 항목별 버튼(진입가 금액·총세대수·입주년차·평당시세·역까지·선릉/여의도/시청). 값은 `scripts/presets/presets.ts`,
스키마 `presets` 로 들어간다. 진입가 금액·총세대수는 **구간** 버튼(진입가 구간 레이어와 같은 경계, 값은 억 둘째 자리 내림). 원본 단지에 `entryPrice`(억)·`ageYears`(년차) 숫자 속성 추가(`price.ts`). PC 우측 패널 접기.
스크립트로 스키마를 바꾼 뒤에는 앱 탭을 새로고침한다. 설계 `docs/superpowers/specs/2026-09-30-filter-buttons-design.md`.
같은 항목 버튼은 여러 개를 켤 수 있다(OR). 점 클릭으로 정보 페이지가 안 열리던 것(정보 페이지를 닫아도 Terra Draw 선택이 남음)은 고쳤다. PC 는 최소 1100×600 — 작은 창에서는 페이지가 스크롤된다. 교통 레이어 31개는 레이어 목록 맨 아래로 옮겼다.

**등시선 레이어 (2026-12-09, 2026-12-10 개선)** — "역삼/여의도/시청까지 지하철 소요시간" **잠긴** 레이어 3개(기본 숨김, 각 띠 9 + 역 608~611).
10분 띠 0~90분(MultiPolygon, 9색 고대비 팔레트 + 흰색 케이싱 `locked-line-casing`, `bandMin`/`bandMax`/`bandUnit`) + 역 점 `역명 N분` 라벨(`bandValue`/`bandUnit`). 출처는 지하철 레이어와 같은 KTDB GTFS·대기 그래프. `node scripts/isochrone/run.ts <projectId> <GTFS> [--dry-run]` — 독립 실행(월간선도50 과 무관).
**지역 추가 = `scripts/isochrone/targets.ts` 에 `{ name, code }` 한 줄 + 스크립트 재실행** (name 은 GTFS 역 이름 괄호 앞).
잠금(`layer.locked`)은 **지도 한정**이다 — 잠긴 레이어는 Terra Draw 밖 MapLibre `locked` 소스로 그려져 클릭·드래그를 잡지 않고 일반 속성 필터를 건너뛰며 그리기 대상이 되지 않는다.
목록 행 → 정보 페이지 편집·삭제, 레이어 패널 이름·색·삭제는 막지 않는다(스펙 R7).
**2026-12-10 추가 (`dac2827`)**: 잠긴 띠 레이어를 켜면 상단 중앙에 10분 단위 분포 바 차트 + 이중 범위 슬라이더(`ui/BandFilter.tsx`, `bandRange`)가 떠서 띠·역·목록을 구간 필터링한다. `LayerPanel` 은 이름 패턴 기반 자동 그룹핑(`src/layerGroups.ts`) + 상단 `표시 중` 고정 + 켜진 행 강조를 적용했고, 숨긴 레이어의 동심원이 지도에 남던 버그도 `visibleRings` 로 수정했다. 설계 `docs/superpowers/specs/2026-12-09-isochrone-layers-design.md`, 기록 `docs/log/2026-12-09.md` · `2026-12-10.md`.

`npm test` (111개) 통과 · `npm run typecheck` 통과 · `npm run build` 통과.
`main` 은 원격과 같고 GitHub Pages 배포 완료 (`dac2827`).

---

## 1. 직전에 풀린 것 (자세한 기록은 `docs/log/2026-09-27.md` 9절)

- 새 프로젝트 INSERT 42501 → 원인은 정책 누락이 아니라 `RETURNING` 이 SELECT 정책에 걸린 것.
  uuid 를 클라이언트가 만들어 헤더에 먼저 박도록 고쳤고, 헤더 없는 INSERT 예외 정책을 없앴다.
- Storage 삭제 403 (이미지 달린 피처 삭제가 실패하던 버그) → 헤더 범위 SELECT 정책 추가.
  Storage 도 헤더를 받는 것이 실측돼 업로드·삭제 정책도 프로젝트 폴더로 조였다.
- **D9 판정: 헤더 없는 Storage 목록 열람은 `[]`** — 스펙 3절에 기록했다.
- 원격 DB 는 `supabase/schema.sql` 과 일치한다 (MCP `apply_migration` 3건). security advisors 경고 0건.
- 브라우저 확인(이관·F-81 로컬 보존·A↔B 동기화·오프라인 실패/재시도/beforeunload) 전부 통과.
  스크린샷 `docs/screenshots/p3-0*.png`.

## 2. 그다음 남은 일 (사람 판단이 필요한 것)

- **입지 체크리스트 데이터 추가** (`docs/book/Location.json`, 목록 필터 스펙 7절): 초품아(학교 위치) → 거래 지속성(국토부 12개월) →
  상권·학원(소상공인 상가정보) → 마트·병원·공원. 소스는 전부 미확인 추정 — 각각 실호출로 확인하고 불변 규칙 1(저장 허용)을 먼저 본다.
- **git 작성자**: 이 PC 에서 커밋이 `Metanet` 으로 찍혀 2026-09-30 커밋 전부가 그 이름으로 push 됐다 (4번 표의 `rose-brown` 고정은 이 PC 에 없다). 앞으로 바꿀지 사용자 결정 대기.
- 알고 남긴 것: 옛 탭이 레이어를 행 전체로 저장해 스크립트가 바꾼 스키마를 덮을 수 있다(`CLAUDE.md` 알려진 문제). 선택된 채 PC 우측 패널을 접고
  같은 도형을 다시 누르면 안 펴진다.
- 다음 Phase 2 후보: 2-A (계획 `docs/superpowers/plans/2026-09-23-phase2a-geo-ops-undo.md` 가 있다) 또는 2-B 나머지(테이블 뷰).

## 3. Phase 3 에서 무엇을 했는지 (짧게)

PRD 의 Phase 3 을 그대로 하지 않았다. **로그인(F-80)·사람 단위 공유·역할(F-82·F-83)을 뺐다.**

- **온라인 우선** — 서버가 진실의 원천. 신호가 없으면 새 입력이 막힌다 (알고 고른 트레이드오프).
- **비밀 링크** — 프로젝트 uuid 를 `?p=` URL 과 `x-project-id` 헤더로. 링크를 아는 사람이 곧 권한이고
  읽고 쓰고 **지운다**.
- **PostGIS 안 씀** — `geometry` 는 jsonb. PRD 4.4 와 어긋나는 유일한 지점이고 이유는 스펙 D6 에 있다.
- `repo.ts` 공개 함수 14개 시그니처 유지. 스토어·UI·지도는 거의 그대로.

설계는 `docs/superpowers/specs/2026-09-27-phase3-multidevice-sync-design.md`.

### 계획 문서의 오류 두 개 (읽을 때 주의)

- **`unwrap()` 은 존재하지 않는다.** `Persistable<T>` 는 브랜드 타입이라 구조적으로 이미 `T` 다.
  만들면 저장 게이트를 우회하는 경로가 된다.
- **`SaveState` 는 문자열 유니온**이고 이미 `'error'` 가 있었다. 객체로 바꾸면 시그니처가 깨진다.

## 4. 저장소 정보

| 항목 | 값 |
|---|---|
| 계정 | `rose-brown` (gh 활성 계정) |
| 저장소 | https://github.com/rose-brown/post-map (Public) |
| 기본 브랜치 | `main` |
| 배포 주소 | https://rose-brown.github.io/post-map/ (`main` push 시 Actions 가 배포) |
| Supabase | `ckwgtniqpynibyjebdia` (리전 서울) |
| 로컬 경로 | `/Volumes/nut/rs/map` |

git 작성자는 이 저장소에서만 `rose-brown <h.keum.123@gmail.com>` 로 고정했다
(전역은 `jisu_you` 로 남아 있다 — 다른 프로젝트 영향을 피했다).

## 5. CI 배포 — 동작한다 (2026-09-27 전환)

`main` push → `CI · Deploy to Pages` 가 빌드하고 Pages 에 올린다. **이제 `gh-pages` 브랜치에 수동으로 올리지 마라** —
Pages 소스가 `build_type=workflow` 라 그 브랜치는 서비스되지 않는다 (옛 배포본 보관용으로만 남아 있다).

- Actions 시크릿: `VITE_VWORLD_KEY`(`.env` 의 `03125282-…`), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Supabase 시크릿이 비면 빌드 단계에서 `exit 1` 로 멈춘다 (앱이 시작 화면 오류가 되는 빌드로 덮어쓰지 않게)
- `github-pages` 환경 허용 브랜치: `gh-pages`, `main`
- 키 교체: `printf '%s' '새키' | gh secret set VITE_VWORLD_KEY -R rose-brown/post-map` (TTY 가 아니면 `--body "$K"`)
  → `gh workflow run "CI · Deploy to Pages" -R rose-brown/post-map --ref main`

참고: `actions/checkout@v4`·`setup-node@v4`·`upload-artifact@v4` 가 Node 20 지원 종료 경고를 낸다. 급하지 않다.

## 6. VWorld 키 — 노출된 키를 그대로 쓰기로 했다 (2026-09-27 사용자 결정)

두 키가 공개 저장소에 노출돼 있다 (git 히스토리·배포 번들). **재발급하지 않고 유지한다.**
감수한 것: 제3자가 키를 가져가 쿼터를 소진하거나 다른 도메인에서 쓸 수 있다. 증상이 보이면(배경지도·검색 실패)
그때 재발급하고 5번의 명령으로 시크릿을 교체한다. 다시 권하지 마라.

| 키 | 남아 있는 위치 |
|---|---|
| `03125282-…` (타일) | `.env.example` 과거 커밋, `docs/prd-view.html` |
| `B29A6DC8-…` (검색) | `docs/HANDOFF.md` 과거 커밋, `docs/prd-view.html` |

지금 `.env` 는 두 값이 **같다**(`03125282-…`). `vite.config.ts` 주석의 경고가 그대로 적용된다 —
같은 값이면 타일 URL 에서 이미 노출되므로 dev 프록시가 검색 키를 가려주지 못한다.

VWorld 신청은 **2건으로 나눈다.** 타일용은 `WMTS/TMS API` 만, 검색용은 `검색 API` + `지오코더 API`.
발급 후 **타일용 키에 `rose-brown.github.io` 도메인 등록**이 필요하다 — 안 하면 배포본 배경지도가 빈 화면이다.

## 7. 로컬 실행

```bash
cd /Volumes/nut/rs/map
npm install          # fresh clone 이면 필요하다
npm run dev          # http://localhost:5173
npm test             # node --test 'tests/**/*.test.ts' — 순수 함수만
npm run typecheck
```

`.env` 는 있다(커밋 안 됨). `VITE_SUPABASE_URL`·`VITE_SUPABASE_ANON_KEY` 가 채워져 있다.
앱은 `/`, PRD 뷰어는 `/docs/prd-view.html`.

**Node 22.23.0 실측**: `.ts` 를 타입 제거로 실행한다. 단 `node --test tests/`(디렉터리 인자)는
`MODULE_NOT_FOUND` 로 실패하므로 glob 을 따옴표로 감싸야 한다.

## 8. Supabase MCP

연결돼 있다 (`/mcp` 에서 Authenticate 완료). `execute_sql` 로 대시보드 없이 SQL 을 돌리고,
DDL 은 `apply_migration` 으로 넣은 뒤 `supabase/schema.sql` 에도 반영한다.
