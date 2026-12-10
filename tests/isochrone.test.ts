import { test } from 'node:test'
import assert from 'node:assert/strict'
import { area, booleanPointInPolygon, destination } from '@turf/turf'
import type { MultiPolygon, Polygon } from 'geojson'
import {
  MIN_BAND_AREA_M2, PALETTE, bandRows, buildStationIndex, cellSeconds, gridMinutes, reachBbox, reachable, renest, stationRows,
} from '../scripts/isochrone/build.ts'
import { walkSeconds } from '../scripts/transit/build.ts'
import type { Stop } from '../scripts/transit/build.ts'

const s = (id: string, name: string, lng: number, lat: number): Stop => ({ id, name, lng, lat })
const at = (o: [number, number], km: number, bearing: number) =>
  destination(o, km, bearing, { units: 'kilometers' }).geometry.coordinates as [number, number]

test('cellSeconds: 도보 + 역 최소, 2km 밖 역은 무시', () => {
  const a = s('RS_ACC1_S-1-A', '가', 127.0, 37.5)
  const idx = buildStationIndex([{ stop: a, seconds: 300 }])
  const p = at([127.0, 37.5], 0.72, 90)
  assert.equal(Math.round(cellSeconds(p, idx)!), Math.round(300 + walkSeconds(720)))
  assert.equal(cellSeconds(at([127.0, 37.5], 2.5, 90), idx), undefined)
})

test('cellSeconds: 두 역 중 합이 작은 쪽', () => {
  // 지점 p 에서 가까운 역(0m, 1800s) vs 먼 역(1500m, 0s) → 0 + walkSeconds(1500)
  const origin: [number, number] = [127.0, 37.5]
  const p = at(origin, 1.5, 0)
  const nearSlow = s('RS_ACC1_S-1-N', '가까운데 느림', p[0], p[1])
  const farFast = s('RS_ACC1_S-1-F', '먼데 빠름', origin[0], origin[1])
  const idx = buildStationIndex([{ stop: nearSlow, seconds: 1800 }, { stop: farFast, seconds: 0 }])
  assert.ok(Math.abs(cellSeconds(p, idx)! - walkSeconds(1500)) < 1)
})

test('reachable: 90분 초과 역 제외', () => {
  const a = s('RS_ACC1_S-1-A', 'a', 0, 0), b = s('RS_ACC1_S-1-B', 'b', 0, 0)
  const r = reachable([a, b], new Map([['RS_ACC1_S-1-A', 5399], ['RS_ACC1_S-1-B', 5401]]))
  assert.deepEqual(r.map((x) => x.stop.id), ['RS_ACC1_S-1-A'])
})

test('stationRows: 이름 합치기·최솟값·제목·90분 컷·id 안정', () => {
  const t = { name: '시청', code: 'ch' }
  const st = [
    { stop: s('RS_ACC1_S-1-0151', '시청(1호선)', 126.977, 37.5655), seconds: 0 },
    { stop: s('RS_ACC1_S-1-0201', '시청(2호선)', 126.975, 37.5636), seconds: 30 },
    { stop: s('RS_ACC1_S-1-0222', '강남', 127.0276, 37.4979), seconds: 1500 },
    { stop: s('RS_ACC1_S-1-0999', '먼역', 127.5, 37.4), seconds: 5401 },
  ]
  const rows = stationRows(st, t, 'L', 'P', 'now')
  assert.deepEqual(rows.map((r) => r.title).sort(), ['강남 25분', '시청 0분'])
  assert.deepEqual(rows.find((r) => r.title === '시청 0분')!.properties, { bandValue: 0, bandUnit: '분' })
  assert.deepEqual(rows.find((r) => r.title === '강남 25분')!.properties, { bandValue: 25, bandUnit: '분' })
  assert.deepEqual(stationRows(st, t, 'L', 'P', 'later').map((r) => r.id), rows.map((r) => r.id))
  assert.ok(rows.every((r) => r.id.startsWith('ftr_iso_ch_stn_') && r.layer_id === 'L'))
  // 최소 역이 바뀌어도 id 유지
  const swapped = [{ ...st[0], seconds: 100 }, st[1], st[2]]
  assert.equal(stationRows(swapped, t, 'L', 'P', 'now').find((r) => r.title.startsWith('시청'))!.id,
    rows.find((r) => r.title === '시청 0분')!.id)
})

test('bandRows: 역 하나 주변 → 0~10…30~40분 띠, 2km 밖은 칠하지 않음', () => {
  const t = { name: '역삼', code: 'ys' }
  const st = [{ stop: s('RS_ACC1_S-1-0221', '역삼', 127.0364, 37.5007), seconds: 0 }]
  const idx = buildStationIndex(st)
  const rows = bandRows(gridMinutes(reachBbox(st), 0.1, idx), t, 'L', 'P', 'now')
  assert.deepEqual(rows.map((r) => r.title), ['역삼 0~10분', '역삼 10~20분', '역삼 20~30분', '역삼 30~40분'])
  assert.equal(rows[0].properties.color, PALETTE[0])
  assert.equal(rows[0].properties.bandMin, 0)
  assert.equal(rows[0].properties.bandMax, 10)
  assert.equal(rows[0].properties.bandUnit, '분')
  assert.equal(rows[0].id, 'ftr_iso_ys_band_0')
  const far = destination([127.0364, 37.5007], 2.3, 0, { units: 'kilometers' })
  assert.ok(rows.every((r) => !booleanPointInPolygon(far, r.geometry as Polygon | MultiPolygon)))
  assert.ok(rows.every((r) => JSON.stringify(r.geometry).match(/\.\d{7,}/) === null))
})

test('bandRows: 큰 띠 안의 실 같은 조각도 폴리곤 단위로 버린다', () => {
  const t = { name: '시청', code: 'ch' }
  const b = at([127.0, 37.5], 3.0, 90)
  const st = [
    { stop: s('RS_ACC1_S-1-A', 'A', 127.0, 37.5), seconds: 2400 },
    { stop: s('RS_ACC1_S-1-B', 'B', b[0], b[1]), seconds: 4300 },
  ]
  const rows = bandRows(gridMinutes(reachBbox(st), 0.2, buildStationIndex(st)), t, 'L', 'P', 'now')
  assert.ok(rows.length > 0)
  for (const r of rows) {
    for (const poly of (r.geometry as MultiPolygon).coordinates) {
      assert.ok(area({ type: 'Polygon', coordinates: poly }) >= MIN_BAND_AREA_M2, `${r.title} 조각이 너무 작다`)
    }
  }
})

test('renest: 엉뚱한 폴리곤에 붙은 구멍을 자기를 감싼 껍질로 옮기고 감기 방향을 맞춘다', () => {
  const sq = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]
  const big = sq(0, 0, 10, 10)
  const hole = sq(4, 4, 6, 6)
  const island = sq(4.5, 4.5, 5.5, 5.5) // 구멍 안의 섬 — 다시 껍질
  const far = sq(20, 0, 22, 2)
  // isobands 처럼 구멍이 멀리 있는 폴리곤에 붙어 있다
  const out = renest([[big], [far, hole], [island]])
  const mp: MultiPolygon = { type: 'MultiPolygon', coordinates: out }
  const inside = (p: [number, number]) => out.some((poly) => booleanPointInPolygon(p, { type: 'Polygon', coordinates: poly }))
  assert.equal(inside([4.2, 4.2]), false, '구멍 안')
  assert.equal(inside([5, 5]), true, '섬')
  assert.equal(inside([1, 1]), true)
  assert.equal(inside([21, 1]), true)
  assert.equal(out.length, 3)
  const signed = (r: number[][]) => r.slice(1).reduce((a, p, i) => a + (r[i][0] * p[1] - p[0] * r[i][1]), 0)
  for (const poly of mp.coordinates) {
    assert.ok(signed(poly[0]) > 0, '껍질은 반시계')
    for (const h of poly.slice(1)) assert.ok(signed(h) < 0, '구멍은 시계')
  }
})
