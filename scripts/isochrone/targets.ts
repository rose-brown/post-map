/** 등시선 지역 데이터. 지역을 더하려면 여기에만 한 줄 추가한다. */
export interface IsoTarget { name: string; code: string }

export const ISO_TARGETS: IsoTarget[] = [
  { name: '역삼', code: 'ys' },
  { name: '여의도', code: 'yd' },
  { name: '시청', code: 'ch' },
]
