import { ref } from 'vue'

import { DEFAULT_REMIND_DAYS } from '../utility-edit.constants'

type Rent = Extract<UtilityKind, { housing: unknown }>['housing']

/** The contract of a rent in the item form: the term (`YYYY-MM-DD`, empty = none), the reminder lead and the company paid. */
export function useContractState() {
  const contractFrom = ref('')
  const contractTo = ref('')
  const remindDays = ref(String(DEFAULT_REMIND_DAYS))
  const contactId = ref('')

  function fill(rent: Rent | null) {
    contractFrom.value = rent?.contract_from ?? ''
    contractTo.value = rent?.contract_to ?? ''
    remindDays.value = String(rent?.remind_days ?? DEFAULT_REMIND_DAYS)
    contactId.value = rent?.contact_id ?? ''
  }

  /** The contract fields of `housing` as the core stores them. */
  const input = (): Pick<Rent, 'contract_from' | 'contract_to' | 'remind_days' | 'contact_id'> => ({
    contract_from: contractFrom.value || null,
    contract_to: contractTo.value || null,
    remind_days: Number(remindDays.value) || DEFAULT_REMIND_DAYS,
    contact_id: contactId.value || null,
  })

  return {
    contractFrom,
    contractTo,
    remindDays,
    contactId,
    fill,
    input,
    refs: { contractFrom, contractTo, remindDays, contactId },
  }
}
