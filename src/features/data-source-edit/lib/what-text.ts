import type { SourceDraftState } from '../model/use-source-draft'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** «Что взять» in a few words: «поле «day_rate»», «колонка «Ставка»», «после «Инфляция»». Empty before a pick. */
export function whatText(state: SourceDraftState, t: Translate): string {
  const kind = state.kind.value
  if (kind === 'json' && state.path.value)
    return t('sources.editor.take.json', { name: state.path.value.split('.').at(-1) })
  if ((kind === 'table' || kind === 'file') && state.column.value)
    return t('sources.editor.take.column', { name: state.column.value })
  if (kind === 'label' && state.label.value) return t('sources.editor.take.label', { name: state.label.value })
  if (kind === 'css' && (state.textHint.value || state.selector.value))
    return t('sources.editor.take.css', { name: state.textHint.value || state.selector.value })
  return ''
}
