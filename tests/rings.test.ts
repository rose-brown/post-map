import { test } from 'node:test'
import assert from 'node:assert/strict'
import { visibleRings } from '../src/map/rings.ts'
import type { Feature, Layer } from '../src/types.ts'

const layer = (id: string, visible: boolean): Layer => ({
  id,
  projectId: 'p',
  name: id,
  kind: 'vector',
  visible,
  order: 0,
  schema: [],
  locked: false,
  style: { color: '#2563eb', opacity: 0.25, strokeWidth: 2, pointRadius: 6 },
})

const feat = (id: string, layerId: string, isRing: boolean): Feature => ({
  id,
  layerId,
  title: id,
  blocks: [],
  createdAt: '',
  updatedAt: '',
  geometry: { type: 'Point', coordinates: [127, 37.5] },
  properties: {},
  ...(isRing ? { derivedFrom: { op: 'ring' as const, sourceIds: ['p1'], params: { radius: 5000 } } } : {}),
})

test('visibleRings: 숨긴 레이어의 동심원은 제외하고 보이는 레이어의 동심원만 반환한다', () => {
  const layers = [layer('L_ON', true), layer('L_OFF', false)]
  const features = [
    feat('r_on', 'L_ON', true),
    feat('r_off', 'L_OFF', true),
    feat('pt_on', 'L_ON', false),
  ]
  const res = visibleRings(features, layers)
  assert.deepEqual(res.map((f) => f.id), ['r_on'])
})
