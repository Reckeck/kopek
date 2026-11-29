import { pluralForm } from '@/shared/lib/format'

import type { SubtitlePart } from './category-tree'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** The subtitle's parts as one line: «обязательная · 3 правила». */
export function subtitleText(parts: readonly SubtitlePart[], t: Translate, locale: string): string {
  return parts
    .map((part) =>
      part.count === undefined
        ? t(`categoryTree.sub.${part.key}`)
        : t(`categoryTree.sub.${part.key}.${pluralForm(part.count, locale)}`, { count: part.count }),
    )
    .join(' · ')
}
