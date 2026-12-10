import { useMemo, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { extractBandBins } from '../lockedLayers'

/**
 * 잠긴 등치선/등시선 띠 레이어의 구간 분포 바 차트 + 범위 필터.
 * 도메인 용어 없이 도형 properties 의 bandMin/bandMax/bandValue/bandUnit 만 읽는다 (불변 규칙 6).
 */
export function BandFilter() {
  const layers = useStore((s) => s.layers)
  const features = useStore((s) => s.features)
  const bandRange = useStore((s) => s.bandRange)
  const setBandRange = useStore((s) => s.setBandRange)

  const [collapsed, setCollapsed] = useState(false)
  const dragAnchorRef = useRef<number | null>(null)
  const dragMovedRef = useRef(false)

  const bins = useMemo(() => extractBandBins(features, layers), [features, layers])

  const layerLabel = useMemo(() => {
    const bandedLayerIds = new Set<string>()
    for (const f of features) {
      if (typeof f.properties.bandMin === 'number' && typeof f.properties.bandMax === 'number') {
        bandedLayerIds.add(f.layerId)
      }
    }
    return layers
      .filter((l) => l.locked && l.visible && bandedLayerIds.has(l.id))
      .map((l) => l.name)
      .join(', ')
  }, [features, layers])

  if (bins.length === 0) return null

  const domainMin = bins[0].min
  const domainMax = bins[bins.length - 1].max
  const unit = bins.find((b) => b.unit)?.unit ?? ''
  const step = Math.max(1, bins[0].max - bins[0].min)
  const span = Math.max(1, domainMax - domainMin)

  const rawMin = bandRange ? Math.max(domainMin, Math.min(bandRange[0], domainMax)) : domainMin
  const rawMax = bandRange ? Math.max(domainMin, Math.min(bandRange[1], domainMax)) : domainMax
  const curMin = rawMin <= rawMax ? rawMin : domainMin
  const curMax = rawMin <= rawMax ? rawMax : domainMax

  const isFiltered = bandRange !== null && (curMin > domainMin || curMax < domainMax)
  const maxCount = Math.max(1, ...bins.map((b) => b.count))
  const inRangeCount = bins.reduce(
    (sum, b) => (b.min >= curMin && b.max <= curMax ? sum + b.count : sum),
    0,
  )

  const leftPct = ((curMin - domainMin) / span) * 100
  const rightPct = ((curMax - domainMin) / span) * 100

  const binIndexAt = (clientX: number, rect: DOMRect) => {
    const ratio = rect.width > 0 ? Math.max(0, Math.min(0.999999, (clientX - rect.left) / rect.width)) : 0
    return Math.floor(ratio * bins.length)
  }

  const applyRange = (lo: number, hi: number) => {
    if (lo <= domainMin && hi >= domainMax) setBandRange(null)
    else setBandRange([lo, hi])
  }

  const ticks = [...bins.map((b) => b.min), domainMax]

  return (
    <div
      className="absolute left-2 right-12 top-12 z-10 rounded-xl border border-line bg-surface/95 px-3 py-2 shadow-lg backdrop-blur md:left-1/2 md:right-auto md:top-2 md:w-[360px] md:-translate-x-1/2"
      data-testid="band-filter"
    >
      <div className="flex items-center gap-1.5">
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink" title={layerLabel}>
          {layerLabel || '구간 필터'}
        </span>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            isFiltered ? 'bg-brand text-white' : 'bg-surface-sub text-ink'
          }`}
          data-testid="band-filter-readout"
        >
          {curMin}~{curMax}
          {unit} · {inRangeCount}
        </span>
        {isFiltered && (
          <button
            type="button"
            onClick={() => setBandRange(null)}
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-brand hover:bg-brand-soft"
            data-testid="band-filter-reset"
          >
            전체
          </button>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] text-ink-mut hover:bg-surface-sub"
          aria-label={collapsed ? '구간 차트 펼치기' : '구간 차트 접기'}
          data-testid="band-filter-collapse"
        >
          {collapsed ? '▾' : '▴'}
        </button>
      </div>

      {!collapsed && (
        <div className="mt-2">
          <div
            className="flex h-16 cursor-pointer select-none touch-none items-end gap-1 pt-3"
            data-testid="band-chart"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              dragAnchorRef.current = binIndexAt(e.clientX, e.currentTarget.getBoundingClientRect())
              dragMovedRef.current = false
            }}
            onPointerMove={(e) => {
              if (dragAnchorRef.current === null) return
              const idx = binIndexAt(e.clientX, e.currentTarget.getBoundingClientRect())
              if (idx !== dragAnchorRef.current) dragMovedRef.current = true
              if (!dragMovedRef.current) return
              const loIdx = Math.min(dragAnchorRef.current, idx)
              const hiIdx = Math.max(dragAnchorRef.current, idx)
              applyRange(bins[loIdx].min, bins[hiIdx].max)
            }}
            onPointerUp={() => {
              if (dragAnchorRef.current === null) return
              const anchor = dragAnchorRef.current
              const moved = dragMovedRef.current
              dragAnchorRef.current = null
              if (!moved) {
                const b = bins[anchor]
                if (isFiltered && curMin === b.min && curMax === b.max) setBandRange(null)
                else applyRange(b.min, b.max)
              }
            }}
            onPointerCancel={() => {
              dragAnchorRef.current = null
            }}
          >
            {bins.map((b) => {
              const active = b.min >= curMin && b.max <= curMax
              const heightPct = b.count > 0 ? Math.max(18, Math.round((b.count / maxCount) * 100)) : 12
              return (
                <div
                  key={`${b.min}-${b.max}`}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                  title={`${b.min}~${b.max}${b.unit}: ${b.count}`}
                  data-testid="band-bar"
                  data-active={active}
                >
                  <span
                    className={`mb-0.5 text-[9px] leading-none tabular-nums ${
                      active ? 'font-semibold text-ink' : 'text-ink-mut opacity-50'
                    }`}
                  >
                    {b.count}
                  </span>
                  <div
                    className={`w-full rounded-t transition-opacity ${
                      active ? 'opacity-95 ring-1 ring-black/15' : 'opacity-20'
                    }`}
                    style={{ height: `${heightPct}%`, backgroundColor: b.color }}
                  />
                  <div
                    className={`mt-0.5 h-1 w-full rounded-full transition-opacity ${
                      active ? 'opacity-100' : 'opacity-25'
                    }`}
                    style={{ backgroundColor: b.color }}
                  />
                </div>
              )
            })}
          </div>

          <div className="relative mt-1.5 h-5">
            <div className="absolute left-0 right-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-line" />
            <div
              className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-brand"
              style={{ left: `${leftPct}%`, width: `${Math.max(0, rightPct - leftPct)}%` }}
            />
            <input
              type="range"
              min={domainMin}
              max={domainMax}
              step={step}
              value={curMin}
              aria-label="최소 구간"
              data-testid="band-range-min"
              className={`band-range-input ${curMin > (domainMin + domainMax) / 2 ? 'z-30' : 'z-20'}`}
              onChange={(e) => {
                const next = Math.min(Number(e.target.value), curMax - step)
                applyRange(next, curMax)
              }}
            />
            <input
              type="range"
              min={domainMin}
              max={domainMax}
              step={step}
              value={curMax}
              aria-label="최대 구간"
              data-testid="band-range-max"
              className="band-range-input z-20"
              onChange={(e) => {
                const next = Math.max(Number(e.target.value), curMin + step)
                applyRange(curMin, next)
              }}
            />
          </div>

          <div className="mt-0.5 flex justify-between text-[9px] tabular-nums text-ink-mut">
            {ticks.map((t, i) => (
              <span key={t}>
                {t}
                {i === ticks.length - 1 ? unit : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
