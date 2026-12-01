import { type Ref, computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { DateRange } from '@/shared/lib/date-range'
import { required, useFormValidation } from '@/shared/lib/form'
import { useSettingsStore } from '@/shared/store/settings'

/** A person of the new event: a contact, or a guest known only by a name. */
export interface DraftPerson {
  id: string
  name: string
  contactId: string | null
}

/** What the people chips need: the people and how to add and drop one — a draft's, or an open event's. */
export interface PeopleDraft {
  people: Ref<DraftPerson[]>
  addContact: (contact: Contact) => void
  addGuest: (name: string) => void
  remove: (id: string) => void
}

/** Steps the shares can be rounded to (the backend takes only these); «до 10 ₽» is the board's default. */
export const ROUNDING_STEPS = ['0.01', '1', '10', '50', '100'] as const
const DEFAULT_STEP = '10'

/**
 * The fields of «Новое событие» (boards 850259, 1011619): the title, the dates, the people (me always), the currency,
 * the rounding of the shares, who keeps the money and the category of the expenses; and the draft the backend gets.
 */
export function useNewEvent(open: Ref<boolean>) {
  const { t } = useI18n()
  const settings = useSettingsStore()
  const title = ref('')
  const dates = ref<DateRange | null>(null)
  const people = ref<DraftPerson[]>([])
  const currency = ref('')
  const step = ref<string>(DEFAULT_STEP)
  const organizer = ref('me')
  const category = ref('')

  watch(open, (now) => {
    if (!now) return
    title.value = ''
    dates.value = null
    people.value = []
    currency.value = settings.baseCurrency.toLowerCase()
    step.value = DEFAULT_STEP
    organizer.value = 'me'
    category.value = ''
  })

  const form = useFormValidation(() => ({ title: required(title.value), currency: required(currency.value, 'pick') }), {
    resetOn: open,
  })

  const organizers = computed(() => [
    { value: 'me', label: t('eventScreen.new.me') },
    ...people.value.map((person) => ({ value: person.id, label: person.name })),
  ])

  function addContact(contact: Contact) {
    if (people.value.some((person) => person.contactId === contact.id)) return
    people.value = [...people.value, { id: crypto.randomUUID(), name: contact.name, contactId: contact.id }]
  }
  function addGuest(name: string) {
    const clean = name.trim()
    if (clean) people.value = [...people.value, { id: crypto.randomUUID(), name: clean, contactId: null }]
  }
  function remove(id: string) {
    people.value = people.value.filter((person) => person.id !== id)
    if (organizer.value === id) organizer.value = 'me'
  }

  function toDraft(): SharedEventDraft {
    const range = dates.value
    return {
      title: title.value.trim(),
      note: '',
      starts_on: range?.start || null,
      ends_on: range?.end && range.end !== range.start ? range.end : null,
      currency: currency.value,
      rounding_step: step.value,
      category_id: category.value || null,
      organizer: organizer.value,
      i_participate: true,
      participants: people.value.map((person) => ({
        id: person.id,
        name: person.name,
        contact_id: person.contactId,
        details: null,
      })),
    }
  }

  return {
    title,
    dates,
    people,
    currency,
    step,
    organizer,
    category,
    organizers,
    form,
    addContact,
    addGuest,
    remove,
    toDraft,
  }
}

export type NewEvent = ReturnType<typeof useNewEvent>
