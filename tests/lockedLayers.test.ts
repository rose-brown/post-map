import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawTargetId, lockedFeatureCollection, passesFilter } from '../src/lockedLayers.ts'
import type { Feature, Layer } from '../src/types.ts'
import type { FilterCond } from '../src/filter.ts'

const layer = (id: string, order: number, o: Partial<Layer> = {}, color = '#123456'): Layer => ({
  id, projectId: 'p', name: id, kind: 'vector', visible: true, order, schema: [], locked: false,
  style: { color, opacity: 1, strokeWidth: 1, pointRadius: 7 }, ...o,
})
const feat = (id: string, layerId: string, properties: Feature['properties'] = {}, extra: Partial<Feature> = {}): Feature => ({
  id, layerId, title: id, blocks: [], createdAt: '', updatedAt: '',
  geometry: { type: 'Point', coordinates: [0, 0] }, properties, ...extra,
})

test('drawTargetId: 잠긴 레이어는 건너뛴다', () => {
  const ls = [layer('A', 0, { locked: true }), layer('B', 1)]
  assert.equal(drawTargetId(ls, 'A'), 'B')
  assert.equal(drawTargetId(ls, 'B'), 'B')
  assert.equal(drawTargetId(ls, null), 'B')
  assert.equal(drawTargetId([layer('A', 0, { locked: true })], 'A'), null)
})

test('passesFilter: 잠긴 레이어 도형은 항상 통과', () => {
  const conds: FilterCond[] = [{ id: 'c1', key: 'entryPrice', op: 'lte', value: '5' }]
  const f = feat('f', 'A')
  assert.equal(passesFilter(f, new Set(['A']), null, conds), true)
  assert.equal(passesFilter(f, new Set(), null, conds), false)
  assert.equal(passesFilter(f, new Set(), 'f', conds), true)
})

test('lockedFeatureCollection: 보이는 잠긴 레이어만, order 순, 색·반경', () => {
  const ls = [
    layer('L2', 2, { locked: true }, '#222222'),
    layer('L1', 1, { locked: true }, '#111111'),
    layer('H', 3, { locked: true, visible: false }),
    layer('N', 4),
  ]
  const fs = [
    feat('a', 'L2'),
    feat('b', 'L1', { color: '#abcdef' }),
    feat('c', 'H'),
    feat('d', 'N'),
    feat('e', 'L1', {}, { derivedFrom: { op: 'ring', sourceIds: [], params: {} } }),
  ]
  const fc = lockedFeatureCollection(fs, ls)
  assert.deepEqual(fc.features.map((f) => f.properties?.color), ['#abcdef', '#222222'])
  assert.equal(fc.features[1].properties?.radius, 7)
})
