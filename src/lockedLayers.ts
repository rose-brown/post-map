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

/** 필터 통과 여부. 잠긴 레이어 도형은 필터를 건너뛴다 — 스크립트가 만든 그림이라 속성 조건과 무관하다 (스펙 R4). */
export function passesFilter(f: Feature, lockedIds: Set<string>, selectedId: string | null, conds: FilterCond[]): boolean {
  if (lockedIds.has(f.layerId)) return true
  return f.id === selectedId || matches(f, conds)
}

/** `locked` 소스용. 보이는 잠긴 레이어의 도형을 레이어 order 오름차순(나중이 위)으로 담는다. */
export function lockedFeatureCollection(features: Feature[], layers: Layer[]): FeatureCollection {
  const shown = layers.filter((l) => l.locked && l.visible).sort((a, b) => a.order - b.order)
  const out: FeatureCollection['features'] = []
  for (const l of shown) {
    for (const f of features) {
      if (f.layerId !== l.id || f.derivedFrom) continue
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
