import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { groupLayers } from '../layerGroups'
import type { PropertySchemaField, PropertyType } from '../types'

const TYPES: PropertyType[] = [
  'text',
  'number',
  'date',
  'select',
  'multiselect',
  'boolean',
  'url',
  'phone',
]

const PALETTE = ['#2563eb', '#db2777', '#15803d', '#b45309', '#7c3aed', '#0891b2']

export function LayerPanel() {
  const layers = useStore((s) => s.layers)
  const features = useStore((s) => s.features)
  const activeLayerId = useStore((s) => s.activeLayerId)
  const setActiveLayer = useStore((s) => s.setActiveLayer)
  const addLayer = useStore((s) => s.addLayer)
  const updateLayer = useStore((s) => s.updateLayer)
  const removeLayer = useStore((s) => s.removeLayer)
  const reorderLayer = useStore((s) => s.reorderLayer)

  const [schemaFor, setSchemaFor] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const seededRef = useRef(false)

  const countsById = useMemo(() => {
    const m = new Map<string, number>()
    for (const f of features) {
      if (f.derivedFrom) continue
      m.set(f.layerId, (m.get(f.layerId) ?? 0) + 1)
    }
    return m
  }, [features])

  const count = (layerId: string) => countsById.get(layerId) ?? 0

  const groups = useMemo(() => groupLayers(layers), [layers])
  const visibleLayers = useMemo(() => layers.filter((l) => l.visible), [layers])
  const indexById = useMemo(() => new Map(layers.map((l, i) => [l.id, i])), [layers])
  const groupIdByLayer = useMemo(() => {
    const m = new Map<string, string>()
    for (const g of groups) {
      for (const l of g.layers) m.set(l.id, g.id)
    }
    return m
  }, [groups])

  // 최초 로드 시 한 번만 표시 중인 그룹과 일반 그룹을 펼쳐 둔다.
  // 이후 레이어 켜기/끄기 중에는 사용자가 연/닫은 그룹 상태를 유지한다.
  useEffect(() => {
    if (seededRef.current || groups.length === 0) return
    seededRef.current = true
    const init: Record<string, boolean> = {}
    for (const g of groups) {
      init[g.id] = g.visibleCount > 0 || g.id === '일반'
    }
    setOpenGroups(init)
  }, [groups])

  const isGroupOpen = (id: string) => openGroups[id] ?? true

  const toggleGroup = (id: string) =>
    setOpenGroups((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }))

  return (
    <div className="flex h-full flex-col" data-testid="layer-panel">
      <div className="flex flex-none items-center gap-2 border-b border-line px-4 py-3">
        <span className="text-sm font-semibold">레이어</span>
        <span className="text-xs text-ink-mut">{layers.length}</span>
        <div className="flex-1" />
        <button
          onClick={() => addLayer()}
          className="rounded-lg bg-surface-sub px-2.5 py-1.5 text-xs font-medium hover:bg-line-soft"
          data-testid="add-layer"
        >
          ＋ 레이어
        </button>
      </div>

      {visibleLayers.length > 0 && (
        <div
          className="flex-none border-b border-line bg-brand-soft/45 px-2.5 py-2"
          data-testid="visible-layers-section"
        >
          <div className="mb-1.5 flex items-center gap-1.5 px-1">
            <span className="text-[11px] font-semibold text-ink">표시 중</span>
            <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
              {visibleLayers.length}
            </span>
          </div>
          <div className="flex max-h-44 flex-col gap-1 overflow-y-auto pr-0.5">
            {visibleLayers.map((layer) => (
              <div
                key={layer.id}
                className="flex items-center gap-1.5 rounded-lg border border-brand/25 bg-surface px-2 py-1 shadow-2xs"
                data-testid="visible-layer-item"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: layer.style.color }}
                  aria-hidden
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!layer.locked) setActiveLayer(layer.id)
                    const gid = groupIdByLayer.get(layer.id)
                    if (gid) setOpenGroups((prev) => ({ ...prev, [gid]: true }))
                  }}
                  className="min-w-0 flex-1 truncate text-left text-[12px] font-bold text-ink"
                  title={layer.name}
                >
                  {layer.name}
                </button>
                <span className="shrink-0 text-[10px] tabular-nums text-ink-mut">
                  {count(layer.id)}
                </span>
                <button
                  type="button"
                  onClick={() => updateLayer(layer.id, { visible: false })}
                  title="숨기기"
                  aria-label={`${layer.name} 숨기기`}
                  className="shrink-0 rounded px-1 text-[11px] text-ink-mut hover:bg-surface-sub hover:text-ink"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {groups.map((group) => {
          const open = isGroupOpen(group.id)
          return (
            <div key={group.id} className="mb-2">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={open}
                data-testid="layer-group-header"
                className="mb-1 flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-surface-sub"
              >
                <span className="w-3 shrink-0 text-[10px] text-ink-mut">{open ? '▾' : '▸'}</span>
                <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink">
                  {group.label}
                </span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    group.visibleCount > 0
                      ? 'bg-brand-soft text-brand'
                      : 'bg-surface-sub text-ink-mut'
                  }`}
                >
                  {group.visibleCount}/{group.layers.length}
                </span>
              </button>

              {open &&
                group.layers.map((layer) => {
                  const i = indexById.get(layer.id) ?? 0
                  const isActive = layer.id === activeLayerId
                  return (
                    <div
                      key={layer.id}
                      className={`mb-1.5 rounded-xl border p-2.5 transition-colors ${
                        layer.visible
                          ? 'border-brand/50 bg-brand-soft/80'
                          : 'border-line bg-surface'
                      } ${isActive ? 'ring-1 ring-brand/40' : ''}`}
                      style={
                        layer.visible
                          ? { borderLeftWidth: 4, borderLeftColor: layer.style.color }
                          : undefined
                      }
                      data-testid="layer-row"
                      data-visible={layer.visible}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateLayer(layer.id, { visible: !layer.visible })}
                          title={layer.visible ? '숨기기' : '보이기'}
                          aria-pressed={layer.visible}
                          className={`touch-target flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                            layer.visible
                              ? 'bg-brand text-white'
                              : 'border border-line bg-surface-sub text-ink-mut'
                          }`}
                          data-testid="toggle-visible"
                        >
                          {layer.visible ? '◉' : '○'}
                        </button>

                        <input
                          value={layer.name}
                          onChange={(e) => updateLayer(layer.id, { name: e.target.value })}
                          onFocus={() => setActiveLayer(layer.id)}
                          className={`min-w-0 flex-1 bg-transparent text-[13px] ${
                            layer.visible ? 'font-bold text-ink' : 'font-normal text-ink-mut'
                          }`}
                          data-testid="layer-name"
                        />

                        {isActive && (
                          <span className="shrink-0 rounded bg-brand/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                            그리기
                          </span>
                        )}
                        {layer.locked && (
                          <span className="shrink-0 rounded bg-surface-sub px-1.5 py-0.5 text-[10px] text-ink-mut">
                            잠금
                          </span>
                        )}

                        <span className="shrink-0 text-[11px] tabular-nums text-ink-mut">
                          {count(layer.id)}
                        </span>

                        <button
                          onClick={() => reorderLayer(layer.id, -1)}
                          disabled={i === 0}
                          className="px-1 text-xs text-ink-mut disabled:opacity-30"
                          aria-label="위로"
                        >
                          ▲
                        </button>
                        <button
                          onClick={() => reorderLayer(layer.id, 1)}
                          disabled={i === layers.length - 1}
                          className="px-1 text-xs text-ink-mut disabled:opacity-30"
                          aria-label="아래로"
                        >
                          ▼
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {PALETTE.map((c) => (
                          <button
                            key={c}
                            onClick={() => updateLayer(layer.id, { style: { ...layer.style, color: c } })}
                            className={`h-4 w-4 rounded-full ring-offset-1 ${
                              layer.style.color === c ? 'ring-2 ring-ink' : ''
                            }`}
                            style={{ background: c }}
                            aria-label={`색상 ${c}`}
                          />
                        ))}
                        <div className="flex-1" />
                        <button
                          onClick={() => setSchemaFor(schemaFor === layer.id ? null : layer.id)}
                          className="shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] text-ink-mut hover:bg-surface-sub"
                          data-testid="open-schema"
                        >
                          속성 스키마 {layer.schema.length > 0 && `(${layer.schema.length})`}
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm(`"${layer.name}" 레이어와 도형 ${count(layer.id)}개를 삭제할까요?`)) removeLayer(layer.id)
                          }}
                          disabled={layers.length <= 1}
                          className="shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] text-danger disabled:opacity-30"
                        >
                          삭제
                        </button>
                      </div>

                      {schemaFor === layer.id && <SchemaEditor layerId={layer.id} />}
                    </div>
                  )
                })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SchemaEditor({ layerId }: { layerId: string }) {
  const layer = useStore((s) => s.layers.find((l) => l.id === layerId))
  const addSchemaField = useStore((s) => s.addSchemaField)
  const removeSchemaField = useStore((s) => s.removeSchemaField)
  const updateSchemaField = useStore((s) => s.updateSchemaField)

  const [label, setLabel] = useState('')
  const [type, setType] = useState<PropertyType>('text')

  if (!layer) return null

  const add = () => {
    const trimmed = label.trim()
    if (!trimmed) return
    const key = `f_${trimmed.replace(/\s+/g, '_').toLowerCase()}_${Math.random().toString(36).slice(2, 5)}`
    const field: PropertySchemaField = { key, label: trimmed, type }
    if (type === 'select' || type === 'multiselect') field.options = ['선택지 1', '선택지 2']
    addSchemaField(layerId, field)
    setLabel('')
  }

  return (
    <div className="mt-2 rounded-lg border border-line bg-surface p-2" data-testid="schema-editor">
      {layer.schema.map((f) => (
        <div key={f.key} className="mb-1 flex items-center gap-1.5">
          <input
            value={f.label}
            onChange={(e) => updateSchemaField(layerId, f.key, { label: e.target.value })}
            className="min-w-0 flex-1 rounded border border-line px-1.5 py-1 text-[12px]"
          />
          <select
            value={f.type}
            onChange={(e) =>
              updateSchemaField(layerId, f.key, { type: e.target.value as PropertyType })
            }
            className="rounded border border-line px-1 py-1 text-[11px]"
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input
            value={f.unit ?? ''}
            placeholder="단위"
            onChange={(e) => updateSchemaField(layerId, f.key, { unit: e.target.value })}
            className="w-14 rounded border border-line px-1.5 py-1 text-[11px]"
          />
          <button
            onClick={() => removeSchemaField(layerId, f.key)}
            className="px-1 text-[11px] text-ink-mut"
            aria-label="필드 삭제"
          >
            ✕
          </button>
        </div>
      ))}

      <div className="mt-1.5 flex items-center gap-1.5">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="새 필드 이름"
          className="min-w-0 flex-1 rounded border border-line px-1.5 py-1 text-[12px]"
          data-testid="new-field-label"
        />
        <select
          value={type}
          onChange={(e) => setType(e.target.value as PropertyType)}
          className="rounded border border-line px-1 py-1 text-[11px]"
        >
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button
          onClick={add}
          className="rounded-md bg-brand px-2 py-1 text-[11px] font-medium text-white"
          data-testid="add-field"
        >
          추가
        </button>
      </div>
    </div>
  )
}
