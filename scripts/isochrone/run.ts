/**
 * 주요 지역(역삼·여의도·시청)까지 지하철 소요시간 등시선 레이어. 사용법:
 *   node scripts/isochrone/run.ts <projectId> <GTFS 디렉터리> [--dry-run]
 * 지역마다 잠긴 레이어 하나: 10분 띠(MultiPolygon) + 역 점. 독립 실행 — 월간선도50 과 무관.
 * 모두 계산한 뒤에만 쓴다. 스펙: docs/superpowers/specs/2026-12-09-isochrone-layers-design.md
 */
import { fileURLToPath } from 'node:url'
import { area } from '@turf/turf'
import { STATION_POINT_RADIUS, boardWaits, buildWaitGraph, stationSecondsTo, targetStops, tripSequences } from '../transit/build.ts'
import { readGtfs } from '../transit/gtfs.ts'
import { CELL_KM, bandRows, buildStationIndex, gridMinutes, isoLayerName, reachBbox, reachable, stationRows } from './build.ts'
import { ISO_TARGETS } from './targets.ts'
import { ensureLayer, readLayerFeatures, readLayers, supabaseClient, upsertFeatures } from '../lead50/sb.ts'
import type { FeatureRow } from '../../src/db/mappers.ts'

const [projectId, gtfsDir] = process.argv.slice(2)
const dryRun = process.argv.includes('--dry-run')
if (!projectId || !/^[0-9a-f-]{36}$/.test(projectId) || !gtfsDir || gtfsDir.startsWith('--')) {
  console.error('usage: node scripts/isochrone/run.ts <projectId> <GTFS 디렉터리> [--dry-run]')
  process.exit(2)
}
process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)))
const sb = supabaseClient(projectId)
const now = new Date().toISOString()
const tag = projectId.slice(0, 8)

/* ---------- 1. GTFS → 그래프 → 지역별 행 (쓰기 없음) ---------- */
console.error('GTFS 읽는 중…')
const gtfs = await readGtfs(gtfsDir)
const trips = tripSequences(gtfs.stopTimes)
const badIds = gtfs.stops.filter((s) => /[>|]/.test(s.id)).map((s) => s.id)
if (badIds.length) throw new Error(`stop id 에 '>' 또는 '|' 가 있다: ${badIds.slice(0, 5).join(', ')}`)
const { waits } = boardWaits(trips)
const graph = buildWaitGraph(trips, gtfs.transfers, waits)
const served = new Set(gtfs.stopTimes.map((st) => st.stopId))
const servedStops = gtfs.stops.filter((s) => served.has(s.id))

const layers = await readLayers(sb, projectId)
const existedIds = new Set(layers.map((l) => l.id))

interface Plan { code: string; layerId: string; rows: FeatureRow[]; stations: number; bands: { title: string; km2: number }[]; gridCells: number; ms: number; ysGangnamMin?: number }
const plans: Plan[] = []
for (const t of ISO_TARGETS) {
  const t0 = Date.now()
  const toTarget = stationSecondsTo(graph, targetStops(gtfs.stops, t.name))
  const stations = reachable(servedStops, toTarget)
  const grid = gridMinutes(reachBbox(stations), CELL_KM, buildStationIndex(stations))
  const layerId = `lyr_iso_${t.code}_${tag}`
  const bands = bandRows(grid, t, layerId, projectId, now)
  const stns = stationRows(stations, t, layerId, projectId, now)
  plans.push({
    code: t.code, layerId, rows: [...bands, ...stns], stations: stns.length, gridCells: grid.features.length, ms: Date.now() - t0,
    bands: bands.map((b) => ({ title: b.title, km2: Math.round(area({ type: 'Feature', properties: {}, geometry: b.geometry as never }) / 1e6) })),
    ysGangnamMin: t.code === 'ys' ? Math.round((toTarget.get('RS_ACC1_S-1-0222') ?? NaN) / 60) : undefined,
  })
}

/* ---------- 2. 쓰기 ---------- */
let deleted = 0
for (const [i, t] of ISO_TARGETS.entries()) {
  const p = plans[i]
  const layer = await ensureLayer(sb, projectId, layers, { name: isoLayerName(t), color: '#1e3a8a', visible: false }, p.layerId, dryRun, () => [])
  // ensureLayer 는 locked:false·점 반지름 6 으로 만든다 — 잠금과 작은 점은 여기서 맞춘다 (스펙 R8).
  if (layer.locked !== true || layer.style.pointRadius !== STATION_POINT_RADIUS) {
    layer.locked = true
    layer.style = { ...layer.style, pointRadius: STATION_POINT_RADIUS }
    if (!dryRun) await sb(`layers?id=eq.${layer.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ locked: true, style: layer.style }) })
  }
  const keep = new Set(p.rows.map((r) => r.id))
  const existing = existedIds.has(layer.id) ? await readLayerFeatures(sb, layer.id) : []
  const stale = existing.filter((f) => !f.derived_from && !keep.has(f.id))
  deleted += stale.length
  if (dryRun) continue
  await upsertFeatures(sb, p.rows)
  for (let k = 0; k < stale.length; k += 100) {
    const ids = stale.slice(k, k + 100).map((f) => `"${f.id}"`).join(',')
    await sb(`features?id=in.(${ids})`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
  }
}

const ys = plans.find((p) => p.code === 'ys')
console.log(JSON.stringify({
  regions: Object.fromEntries(plans.map((p, i) => [ISO_TARGETS[i].name, {
    stations: p.stations, bands: p.bands, payloadBytes: JSON.stringify(p.rows).length, gridCells: p.gridCells, ms: p.ms,
  }])),
  ysGangnamMin: ys?.ysGangnamMin,
  dryRun,
  deleted,
}, null, 2))
console.error(dryRun ? 'dry-run — 쓰지 않았다' : '기록 완료')
