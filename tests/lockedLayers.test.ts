import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  drawTargetId, extractBandBins, lockedFeatureCollection, matchesBandRange, passesFilter,
} from '../src/lockedLayers.ts'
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

test('matchesBandRange & lockedFeatureCollection & passesFilter: 구간 필터링', () => {
  const ls = [layer('L1', 1, { locked: true }, '#111111')]
  const b1 = feat('b1', 'L1', { bandMin: 0, bandMax: 10, color: '#ff0000' })
  const b2 = feat('b2', 'L1', { bandMin: 10, bandMax: 20, color: '#00ff00' })
  const p1 = feat('p1', 'L1', { bandValue: 8 })
  const p2 = feat('p2', 'L1', { bandValue: 15 })
  const p3 = feat('p3', 'L1', { bandValue: 25 })

  assert.equal(matchesBandRange(b1, null), true)
  assert.equal(matchesBandRange(b1, [10, 20]), false)
  assert.equal(matchesBandRange(b2, [10, 20]), true)
  assert.equal(matchesBandRange(p1, [10, 20]), false)
  assert.equal(matchesBandRange(p2, [10, 20]), true)

  const fc = lockedFeatureCollection([b1, b2, p1, p2, p3], ls, [10, 20])
  assert.deepEqual(fc.features.map((f) => f.properties?.color), ['#00ff00', '#111111'])

  const lockedIds = new Set(['L1'])
  assert.equal(passesFilter(p1, lockedIds, null, [], [10, 20]), false)
  assert.equal(passesFilter(p2, lockedIds, null, [], [10, 20]), true)
})

test('extractBandBins: 보이는 잠긴 레이어에서 띠와 구간별 포인트 수를 집계한다', () => {
  const ls = [
    layer('L1', 1, { locked: true, visible: true }),
    layer('L2', 2, { locked: true, visible: false }),
    layer('L3', 3, { locked: false, visible: true }),
  ]
  const fs = [
    feat('b2', 'L1', { bandMin: 10, bandMax: 20, bandUnit: '분', color: '#222222' }),
    feat('b1', 'L1', { bandMin: 0, bandMax: 10, bandUnit: '분', color: '#111111' }),
    feat('b3', 'L2', { bandMin: 20, bandMax: 30, bandUnit: '분', color: '#333333' }),
    feat('p0', 'L1', { bandValue: 0 }),
    feat('p1', 'L1', { bandValue: 9 }),
    feat('p2', 'L1', { bandValue: 10 }),
    feat('p3', 'L1', { bandValue: 20 }),
    feat('p4', 'L2', { bandValue: 25 }),
  ]
  const bins = extractBandBins(fs, ls)
  assert.deepEqual(bins, [
    { min: 0, max: 10, color: '#111111', count: 2, unit: '분' },
    { min: 10, max: 20, color: '#222222', count: 2, unit: '분' },
  ])
})
