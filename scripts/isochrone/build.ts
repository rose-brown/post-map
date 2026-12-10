/**
 * 등시선 레이어의 순수 함수. I/O 없음 — tests/isochrone.test.ts 가 직접 돌린다.
 * 면 시간 = min(도보 + 역까지 초), 도보는 transit 의 walkSeconds·WALK_LIMIT_M 를 그대로 쓴다.
 */
import { area, booleanPointInPolygon, distance, isobands, pointGrid, simplify, truncate } from '@turf/turf'
import type { Feature, FeatureCollection, MultiPolygon, Point } from 'geojson'
import { STOP_PREFIX, WALK_LIMIT_M, baseName, coord, walkSeconds } from '../transit/build.ts'
import type { Stop } from '../transit/build.ts'
import type { FeatureRow } from '../../src/db/mappers.ts'
import type { IsoTarget } from './targets.ts'

export const BAND_BREAKS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90]
export const MAX_MIN = 90
export const CELL_KM = 0.2
/** 2km 안에 역이 없는 칸 — 어떤 띠에도 들지 않는 큰 값. */
export const NO_VALUE = 9999
/** NO_VALUE 칸과 맞닿은 가장자리에 생기는 실 같은 조각(폴리곤 단위)을 버리는 면적(㎡). */
export const MIN_BAND_AREA_M2 = 5000

/** 인접한 10분 띠가 배경지도 위에서도 뚜렷하게 구분되는 9색 팔레트. */
export const PALETTE: string[] = [
  '#dc2626', // 0~10분 (빨강)
  '#f97316', // 10~20분 (주황)
  '#facc15', // 20~30분 (노랑)
  '#16a34a', // 30~40분 (초록)
  '#0891b2', // 40~50분 (청록)
  '#2563eb', // 50~60분 (파랑)
  '#7c3aed', // 60~70분 (보라)
  '#db2777', // 70~80분 (분홍)
  '#475569', // 80~90분 (슬레이트)
]

export const isoLayerName = (t: IsoTarget) => `${t.name}까지 지하철 소요시간`

export interface TimedStop { stop: Stop; seconds: number }

/** 90분 이하로 닿는 역만. */
export const reachable = (stops: Stop[], toTarget: Map<string, number>): TimedStop[] => {
  const out: TimedStop[] = []
  for (const stop of stops) {
    const seconds = toTarget.get(stop.id)
    if (seconds !== undefined && seconds / 60 <= MAX_MIN) out.push({ stop, seconds })
  }
  return out
}

/* ---------- 공간 색인 (약 2km 버킷) ---------- */

const LAT_STEP = 0.018
const LNG_STEP = 0.0227

export type StationIndex = Map<string, TimedStop[]>

const bucket = (lng: number, lat: number): [number, number] => [Math.floor(lng / LNG_STEP), Math.floor(lat / LAT_STEP)]

export function buildStationIndex(stations: TimedStop[]): StationIndex {
  const index: StationIndex = new Map()
  for (const s of stations) {
    const [bx, by] = bucket(s.stop.lng, s.stop.lat)
    const key = `${bx},${by}`
    const list = index.get(key)
    if (list) list.push(s)
    else index.set(key, [s])
  }
  return index
}

/** 한 지점의 소요 초. 2km 안 역이 없으면 undefined. */
export function cellSeconds(point: [number, number], index: StationIndex): number | undefined {
  const [bx, by] = bucket(point[0], point[1])
  let best: number | undefined
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const list = index.get(`${bx + dx},${by + dy}`)
      if (!list) continue
      for (const s of list) {
        const m = distance(point, [s.stop.lng, s.stop.lat], { units: 'kilometers' }) * 1000
        if (m > WALK_LIMIT_M) continue
        const sec = walkSeconds(m) + s.seconds
        if (best === undefined || sec < best) best = sec
      }
    }
  }
  return best
}

/** 역 bbox + 사방 2km. */
export function reachBbox(stations: TimedStop[]): [number, number, number, number] {
  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
  for (const { stop } of stations) {
    minLng = Math.min(minLng, stop.lng); maxLng = Math.max(maxLng, stop.lng)
    minLat = Math.min(minLat, stop.lat); maxLat = Math.max(maxLat, stop.lat)
  }
  const padLat = WALK_LIMIT_M / 1000 / 111.32
  const padLng = padLat / Math.cos(((minLat + maxLat) / 2) * Math.PI / 180)
  return [minLng - padLng, minLat - padLat, maxLng + padLng, maxLat + padLat]
}

export function gridMinutes(
  box: [number, number, number, number], cellKm: number, index: StationIndex,
): FeatureCollection<Point, { min: number }> {
  const grid = pointGrid(box, cellKm, { units: 'kilometers' }) as FeatureCollection<Point, { min?: number }>
  for (const f of grid.features) {
    const sec = cellSeconds(f.geometry.coordinates as [number, number], index)
    f.properties = { min: sec === undefined ? NO_VALUE : sec / 60 }
  }
  return grid as FeatureCollection<Point, { min: number }>
}

/* ---------- 고리 다시 묶기 ---------- */

type Ring = number[][]
const signedArea = (r: Ring) => {
  let a = 0
  for (let i = 1; i < r.length; i++) a += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]
  return a / 2
}
const ringBox = (r: Ring) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  return [x0, y0, x1, y1]
}
/** b 가 a 안에 있나. 고리끼리 한 점에서 맞닿을 수 있어 꼭짓점 몇 개의 안·밖 다수결로 본다. */
function ringInside(b: Ring, a: Ring): boolean {
  const poly = { type: 'Polygon' as const, coordinates: [a] }
  const step = Math.max(1, Math.floor((b.length - 1) / 7))
  let inside = 0, outside = 0
  for (let i = 0; i < b.length - 1; i += step) {
    const p = b[i]
    if (booleanPointInPolygon(p, poly, { ignoreBoundary: true })) inside++
    else if (!booleanPointInPolygon(p, poly)) outside++
  }
  return inside > outside
}

/**
 * turf isobands 는 구멍을 엉뚱한 폴리곤에 붙인다 — 그러면 바깥 띠의 껍질이 안쪽 띠를 덮는다
 * (2026-12-09 시청 80~90분 띠가 시청역을 덮었다). 고리를 전부 풀어 포함 깊이로 다시 묶는다:
 * 짝수 깊이 = 껍질(반시계), 홀수 = 바로 바깥 껍질의 구멍(시계). MapLibre 는 감기 방향으로 껍질·구멍을 가른다.
 */
export function renest(coords: MultiPolygon['coordinates']): MultiPolygon['coordinates'] {
  const rings = coords.flat().filter((r) => r.length >= 4)
  const boxes = rings.map(ringBox)
  const areas = rings.map((r) => Math.abs(signedArea(r)))
  const parents: number[][] = rings.map((b, j) => {
    const out: number[] = []
    rings.forEach((a, i) => {
      if (i === j || areas[i] <= areas[j]) return
      const [ax0, ay0, ax1, ay1] = boxes[i], [bx0, by0, bx1, by1] = boxes[j]
      if (bx0 < ax0 || by0 < ay0 || bx1 > ax1 || by1 > ay1) return
      if (ringInside(b, a)) out.push(i)
    })
    return out
  })
  const orient = (r: Ring, ccw: boolean) => ((signedArea(r) > 0) === ccw ? r : [...r].reverse())
  const shells = new Map<number, Ring[]>()
  rings.forEach((r, j) => { if (parents[j].length % 2 === 0) shells.set(j, [orient(r, true)]) })
  rings.forEach((r, j) => {
    const depth = parents[j].length
    if (depth % 2 === 0) return
    const parent = parents[j].find((i) => parents[i].length === depth - 1)
    if (parent !== undefined) shells.get(parent)!.push(orient(r, false))
  })
  return [...shells.values()]
}

/* ---------- 행 만들기 ---------- */

/** 10분 띠 하나당 MultiPolygon 한 행. 빈 띠는 버린다. */
export function bandRows(
  grid: FeatureCollection<Point, { min: number }>, t: IsoTarget, layerId: string, projectId: string, now: string,
): FeatureRow[] {
  const bands = isobands(grid, BAND_BREAKS, { zProperty: 'min' })
  const rows: FeatureRow[] = []
  bands.features.forEach((f, i) => {
    const lo = BAND_BREAKS[i], hi = BAND_BREAKS[i + 1]
    if (f.geometry.coordinates.length === 0) return
    const nested: Feature<MultiPolygon> = { ...f, geometry: { type: 'MultiPolygon', coordinates: renest(f.geometry.coordinates) } }
    const g = truncate(simplify(nested, { tolerance: 0.0003 }), { precision: 6 })
    // 폴리곤 조각마다 면적을 재서 실 같은 조각만 버린다. 큰 띠 안에도 섞여 있다.
    const parts = (g.geometry.coordinates as MultiPolygon['coordinates'])
      .filter((poly) => area({ type: 'Polygon', coordinates: poly }) >= MIN_BAND_AREA_M2)
    if (parts.length === 0) return
    rows.push({
      id: `ftr_iso_${t.code}_band_${lo}`,
      project_id: projectId,
      layer_id: layerId,
      parent_id: null,
      geometry: { type: 'MultiPolygon', coordinates: parts },
      title: `${t.name} ${lo}~${hi}분`,
      properties: { color: PALETTE[i], bandMin: lo, bandMax: hi, bandUnit: '분' },
      blocks: [],
      derived_from: null,
      created_at: now,
      updated_at: now,
    })
  })
  return rows
}

const round6 = (n: number) => Number(n.toFixed(6))

/** 같은 이름(호선 괄호 뗀)의 역은 최소 초 하나로. id 는 이름 그룹의 사전순 첫 stop 기준이라 최소 역이 바뀌어도 유지. */
export function stationRows(
  stations: TimedStop[], t: IsoTarget, layerId: string, projectId: string, now: string,
): FeatureRow[] {
  const groups = new Map<string, TimedStop[]>()
  for (const s of stations) {
    if (s.seconds / 60 > MAX_MIN) continue
    const key = baseName(s.stop.name)
    const g = groups.get(key)
    if (g) g.push(s)
    else groups.set(key, [s])
  }
  const rows: FeatureRow[] = []
  for (const [name, list] of groups) {
    const min = list.reduce((a, b) => (b.seconds < a.seconds ? b : a))
    const first = list.map((s) => s.stop.id).sort()[0]
    const [lng, lat] = coord(min.stop)
    const minutes = Math.round(min.seconds / 60)
    rows.push({
      id: `ftr_iso_${t.code}_stn_${first.slice(STOP_PREFIX.length)}`,
      project_id: projectId,
      layer_id: layerId,
      parent_id: null,
      geometry: { type: 'Point', coordinates: [round6(lng), round6(lat)] },
      title: `${name} ${minutes}분`,
      properties: { bandValue: minutes, bandUnit: '분' },
      blocks: [],
      derived_from: null,
      created_at: now,
      updated_at: now,
    })
  }
  return rows
}
