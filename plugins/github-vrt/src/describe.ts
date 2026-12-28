import type { Comparison } from './compare.ts'

export const SIZE_LABELS: Record<string, string> = { pc: 'PC', mobile: 'スマホ' }

export const nameOf = ({ key }: Comparison) => {
  const separator = key.lastIndexOf('--')
  if (separator <= 0) return { screen: key, size: '' }
  const size = key.slice(separator + 2)
  return { screen: key.slice(0, separator), size: Object.hasOwn(SIZE_LABELS, size) ? SIZE_LABELS[size] : size }
}

export type Screen = { name: string; variants: Comparison[] }

/** 同じ画面の幅違いを 1 つにまとめ、並び順を保って返す。幅違いは広い順に並べる。 */
export const groupByScreen = (comparisons: Comparison[]): Screen[] =>
  [...Map.groupBy(comparisons, (comparison) => nameOf(comparison).screen)].map(
    ([name, variants]) => ({ name, variants: variants.toSorted((a, b) => b.width - a.width) }),
  )

export const percent = (ratio: number) => (ratio < 0.01 ? '1% 未満' : `${Math.round(ratio * 100)}%`)

export const describeSize = ({ sizeChanged, baselineSize, currentSize }: Comparison) => {
  if (!sizeChanged || !baselineSize || !currentSize) return ''
  const changes = [
    { label: '幅', from: baselineSize.width, to: currentSize.width },
    { label: '高さ', from: baselineSize.height, to: currentSize.height },
  ]
  return changes
    .filter(({ from, to }) => from !== to)
    .map(({ label, from, to }) => `${label} ${from} → ${to}px`)
    .join('、')
}

export const describeChange = (comparison: Comparison) => {
  if (comparison.status === 'added') return '追加された画面'
  if (comparison.status === 'removed') return '無くなった画面'
  return [`${percent(comparison.diffRatio)} が変化`, describeSize(comparison)].filter(Boolean).join('、')
}
