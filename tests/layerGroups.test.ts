import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupLayers } from '../src/layerGroups.ts'
import type { Layer } from '../src/types.ts'

const mkLayer = (id: string, name: string, visible = false, group?: string): Layer => ({
  id,
  projectId: 'p',
  name,
  kind: 'vector',
  visible,
  order: 0,
  schema: [],
  locked: false,
  style: { color: '#2563eb', opacity: 0.25, strokeWidth: 2, pointRadius: 6, ...(group ? { group } : {}) },
})

test('groupLayers: 유사한 이름 패턴끼리 그룹핑하고 기본/단독 레이어는 일반으로 묶는다', () => {
  const layers = [
    mkLayer('1', '관광지', false),
    mkLayer('2', '회사', true),
    mkLayer('3', '레이어 4', false),
    mkLayer('4', '레이어 6', false),
    mkLayer('5', '월간선도50 TOP9 (시세총액)', true),
    mkLayer('6', '월간선도50 TOP1~10 (시세총액)', false),
    mkLayer('7', '진입가 3억 미만 (월간선도50)', false),
    mkLayer('8', '진입가 3~5억 (월간선도50)', false),
    mkLayer('9', '지하철 1호선', false),
    mkLayer('10', '지하철 2호선', false),
    mkLayer('11', '역 500m 이내 (월간선도50)', false),
    mkLayer('12', '선릉 30분 이내 (월간선도50)', false),
    mkLayer('13', '삼성 사업장', true),
    mkLayer('14', 'SK 사업장', true),
    mkLayer('15', 'SK하이닉스 이천 셔틀 탑승지 (비공식)', true),
    mkLayer('16', '삼성전자 수원 셔틀 탑승지 (비공식)', true),
    mkLayer('17', '역삼까지 지하철 소요시간', true),
    mkLayer('18', '여의도까지 지하철 소요시간', false),
  ]

  const groups = groupLayers(layers)
  assert.deepEqual(
    groups.map((g) => ({ id: g.id, count: g.layers.length, visible: g.visibleCount })),
    [
      { id: '일반', count: 4, visible: 1 },
      { id: '월간선도50', count: 2, visible: 1 },
      { id: '진입가', count: 2, visible: 0 },
      { id: '지하철', count: 2, visible: 0 },
      { id: '이내 (월간선도50)', count: 2, visible: 0 },
      { id: '사업장', count: 2, visible: 2 },
      { id: '셔틀 탑승지', count: 2, visible: 2 },
      { id: '지하철 소요시간', count: 2, visible: 1 },
    ],
  )
})

test('groupLayers: style.group 이 지정되어 있으면 우선 사용한다', () => {
  const layers = [
    mkLayer('1', '단독 A', true, '즐겨찾기'),
    mkLayer('2', '단독 B', false, '즐겨찾기'),
    mkLayer('3', '단독 C', false),
  ]
  const groups = groupLayers(layers)
  assert.deepEqual(
    groups.map((g) => [g.id, g.layers.map((l) => l.id)]),
    [
      ['즐겨찾기', ['1', '2']],
      ['일반', ['3']],
    ],
  )
})
