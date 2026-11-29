import { nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'

/**
 * The company requisites checked before a save (rule 13): `check_contact` runs the core's checks without writing;
 * each refused field gets its message, shown under it until the field is edited.
 */
export function useCompanyCheck() {
  const { t } = useI18n()
  const problems = ref<Partial<Record<RequisiteField, string>>>({})

  /** Whether the draft can be saved; otherwise the first refused field gets the focus. */
  async function verify(draft: ContactDraft, root: ParentNode | null): Promise<boolean> {
    if (draft.kind !== 'company' || !draft.company) {
      problems.value = {}
      return true
    }
    const check = await call<ContactCheck>('check_contact', { input: draft })
    problems.value = Object.fromEntries(
      check.problems.map((violation) => [violation.field, t(`companyFields.problem.${violation.problem}`)]),
    )
    if (!check.problems.length) return true
    await nextTick()
    root?.querySelector<HTMLElement>('[data-invalid] input, [data-invalid] button, [data-invalid]')?.focus()
    return false
  }

  function edited(field: RequisiteField) {
    if (!problems.value[field]) return
    const { [field]: _gone, ...rest } = problems.value
    problems.value = rest
  }

  function reset() {
    problems.value = {}
  }

  return { problems, verify, edited, reset }
}
