import type { Layer } from './types'

export interface LayerGroup {
  id: string
  label: string
  layers: Layer[]
  visibleCount: number
}

interface Candidate {
  key: string
  wordCount: number
  priority: number
}

const DEFAULT_GROUP = '일반'

/**
 * 레이어 이름의 공통 접두·접미 패턴으로 유사한 레이어를 자동 그룹핑한다.
 * 도메인 용어를 코드에 박지 않고 순수 문자열 빈도 기반으로 묶는다 (불변 규칙 6).
 */
function candidatesFor(name: string): Candidate[] {
  const trimmed = name.trim()
  if (!trimmed) return []

  let main = trimmed
  let paren = ''
  const m = trimmed.match(/^(.*?)\s*\(([^()]+)\)\s*$/)
  if (m && m[1].trim()) {
    main = m[1].trim()
    paren = m[2].trim()
  }

  const words = main.split(/\s+/).filter(Boolean)
  if (words.length < 2) return []
  // 기본 자동 생성 이름("레이어 4", "레이어 6" 등)은 일반 그룹에 남긴다.
  if (words.length === 2 && /^\d+$/.test(words[1])) return []

  const cands: Candidate[] = []
  if (words.length >= 3) {
    cands.push({ key: words.slice(-2).join(' '), wordCount: 2, priority: 3 })
  }
  cands.push({ key: words[0], wordCount: 1, priority: 2 })
  const lastWord = words[words.length - 1]
  const suffix1 = paren ? `${lastWord} (${paren})` : lastWord
  if (suffix1 !== words[0]) {
    cands.push({ key: suffix1, wordCount: 1, priority: 1 })
  }
  return cands
}

export function groupLayers(layers: Layer[]): LayerGroup[] {
  const explicit = new Map<string, string>()
  const perLayerCands = new Map<string, Candidate[]>()
  const counts = new Map<string, number>()

  for (const l of layers) {
    const g = l.style.group?.trim()
    if (g) {
      explicit.set(l.id, g)
      continue
    }
    const cands = candidatesFor(l.name)
    perLayerCands.set(l.id, cands)
    const seenKeys = new Set<string>()
    for (const c of cands) {
      if (seenKeys.has(c.key)) continue
      seenKeys.add(c.key)
      counts.set(c.key, (counts.get(c.key) ?? 0) + 1)
    }
  }

  const groups = new Map<string, Layer[]>()
  for (const l of layers) {
    let key = explicit.get(l.id)
    if (!key) {
      const cands = perLayerCands.get(l.id) ?? []
      let best: Candidate | null = null
      let bestCount = 1 // 2개 이상 모인 패턴만 그룹으로 인정한다.
      for (const c of cands) {
        const cnt = counts.get(c.key) ?? 0
        if (cnt < 2) continue
        if (
          cnt > bestCount ||
          (cnt === bestCount &&
            best !== null &&
            (c.wordCount > best.wordCount ||
              (c.wordCount === best.wordCount && c.priority > best.priority)))
        ) {
          best = c
          bestCount = cnt
        }
      }
      key = best ? best.key : DEFAULT_GROUP
    }
    const bucket = groups.get(key)
    if (bucket) bucket.push(l)
    else groups.set(key, [l])
  }

  return [...groups.entries()].map(([key, list]) => ({
    id: key,
    label: key,
    layers: list,
    visibleCount: list.filter((l) => l.visible).length,
  }))
}
