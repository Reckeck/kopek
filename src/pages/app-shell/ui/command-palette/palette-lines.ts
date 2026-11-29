/** Second lines of the palette's found rows (board 432447): what each hit is, in a few words. */

type Translate = (key: string, named?: Record<string, unknown>) => string

/** «Операции › Календарь» → the page's own name and the section path above it. */
export function pageLines(label: string): { title: string; path: string } {
  const parts = label.split(' › ')
  const title = parts.pop() ?? label
  return { title, path: parts.join(' › ') }
}

/** A person's line: who owes whom and how much, or «в расчёте». `format` writes the base-currency sum. */
export function personLine(
  summary: Pick<ContactSummary, 'receivable_base' | 'payable_base'> | undefined,
  t: Translate,
  format: (value: number) => string,
): string {
  if (!summary) return ''
  const net = Number(summary.receivable_base) - Number(summary.payable_base)
  if (net > 0) return t('palette.line.owesMe', { amount: format(net) })
  if (net < 0) return t('palette.line.iOwe', { amount: format(-net) })
  return t('palette.line.settled')
}

/** A category's line: its group, after the parent for a subcategory («Продукты · Ежедневные»). */
export function categoryLine(
  category: Pick<Category, 'group' | 'parent'> | undefined,
  t: Translate,
  parentName: (key: string) => string,
): string {
  if (!category) return ''
  const group = t(`categoryGroup.${category.group}`)
  return category.parent ? `${parentName(category.parent)} · ${group}` : group
}
