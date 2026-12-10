import type { FeatureCollection } from 'geojson'
import type { Feature, Layer } from './types'
import { matches, type FilterCond } from './filter.ts'

/** 새 도형을 그려 넣을 레이어. 잠긴 레이어는 그림 전용이라 건너뛴다 (스펙 R2). */
export function drawTargetId(layers: Layer[], activeId: string | null): string | null {
  const active = layers.find((l) => l.id === activeId)
  if (active && !active.locked) return active.id
  const first = [...layers].sort((a, b) => a.order - b.order).find((l) => !l.locked)
  return first ? first.id : null
}

export interface BandBin {
  min: number
  max: number
  color: string
  count: number
  unit: string
}

/** 등치선/등시선 띠·점의 구간 필터 통과 여부. 범위 메타데이터가 없으면 통과시킨다. */
export function matchesBandRange(f: Feature, range: [number, number] | null): boolean {
  if (!range) return true
  const [lo, hi] = range
  const { bandMin, bandMax, bandValue } = f.properties
  if (typeof bandMin === 'number' && typeof bandMax === 'number') {
    return bandMin >= lo && bandMax <= hi
  }
  if (typeof bandValue === 'number') {
    return bandValue >= lo && bandValue <= hi
  }
  return true
}

/** 보이는 잠긴 레이어에서 띠 구간(bin)과 구간별 포인트 수를 추출한다. */
export function extractBandBins(features: Feature[], layers: Layer[]): BandBin[] {
  const shown = layers.filter((l) => l.locked && l.visible)
  if (!shown.length) return []
  const shownMap = new Map(shown.map((l) => [l.id, l]))

  const binMap = new Map<string, BandBin>()
  const points: number[] = []

  for (const f of features) {
    const layer = shownMap.get(f.layerId)
    if (!layer || f.derivedFrom) continue
    const { bandMin, bandMax, bandValue, bandUnit, color } = f.properties
    if (typeof bandMin === 'number' && typeof bandMax === 'number') {
      const key = `${bandMin}:${bandMax}`
      if (!binMap.has(key)) {
        binMap.set(key, {
          min: bandMin,
          max: bandMax,
          color: typeof color === 'string' && color.startsWith('#') ? color : layer.style.color,
          count: 0,
          unit: typeof bandUnit === 'string' ? bandUnit : '',
        })
      }
    } else if (typeof bandValue === 'number') {
      points.push(bandValue)
    }
  }

  const bins = [...binMap.values()].sort((a, b) => a.min - b.min || a.max - b.max)
  if (!bins.length) return []

  for (const val of points) {
    for (let i = 0; i < bins.length; i++) {
      const b = bins[i]
      const isLast = i === bins.length - 1
      if (val >= b.min && (isLast ? val <= b.max : val < b.max)) {
        b.count++
        break
      }
    }
  }

  return bins
}

/** 필터 통과 여부. 잠긴 레이어 도형은 속성 조건은 건너뛰되 구간 필터(bandRange)는 적용한다 (스펙 R4 확장). */
export function passesFilter(
  f: Feature,
  lockedIds: Set<string>,
  selectedId: string | null,
  conds: FilterCond[],
  bandRange: [number, number] | null = null,
): boolean {
  if (lockedIds.has(f.layerId)) return matchesBandRange(f, bandRange)
  return f.id === selectedId || matches(f, conds)
}

/** `locked` 소스용. 보이는 잠긴 레이어의 도형을 레이어 order 오름차순(나중이 위)으로 담는다. */
export function lockedFeatureCollection(
  features: Feature[],
  layers: Layer[],
  bandRange: [number, number] | null = null,
): FeatureCollection {
  const shown = layers.filter((l) => l.locked && l.visible).sort((a, b) => a.order - b.order)
  const out: FeatureCollection['features'] = []
  for (const l of shown) {
    for (const f of features) {
      if (f.layerId !== l.id || f.derivedFrom) continue
      if (!matchesBandRange(f, bandRange)) continue
      const c = f.properties.color
      out.push({
        type: 'Feature',
        geometry: f.geometry,
        properties: { color: typeof c === 'string' && c.startsWith('#') ? c : l.style.color, radius: l.style.pointRadius },
      })
    }
  }
  return { type: 'FeatureCollection', features: out }
}
