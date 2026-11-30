import { useMutation } from '@tanstack/vue-query'
import { ref } from 'vue'

import { call, parseError } from '@/shared/api/ipc'

import { lookupErrorKey } from '../lib/requisites-lookup'

/**
 * One registry lookup the user asked for (T150): no retries, no background calls. The outcome is a line under the
 * button, not a toast: the form is still open and nothing is saved yet.
 */
export function useRequisitesLookup(onFound: (found: RequisitesFound) => void) {
  const errorKey = ref<string | null>(null)
  const filledFrom = ref<RegistrySource | null>(null)
  const lookup = useMutation({
    mutationFn: (input: LookupRequisitesInput) => call<RequisitesFound>('lookup_requisites', { input }),
    retry: false,
    onMutate: () => {
      errorKey.value = null
      filledFrom.value = null
    },
    onSuccess: (found) => {
      filledFrom.value = found.source
      onFound(found)
    },
    onError: (error) => {
      errorKey.value = lookupErrorKey(parseError(error))
    },
    meta: { silent: 'the result or the failure is a line under the button while the form stays open' },
  })
  return { lookup, errorKey, filledFrom }
}
