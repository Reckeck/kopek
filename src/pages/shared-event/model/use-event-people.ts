import { computed, ref } from 'vue'
import { useMutation } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import type { DraftPerson, PeopleDraft } from '@/features/shared-event-create'
import { call } from '@/shared/api/ipc'

import { type SharedEventData, useEventSync } from './use-shared-event'

interface PersonChange {
  eventId: string
  person: DraftPerson
}

const draftOf = ({ person }: PersonChange): SharedParticipantDraft => ({
  id: person.id,
  name: person.name,
  contact_id: person.contactId,
  details: null,
})

/**
 * The people of an open event as the chips of «Новое событие» take them (`PeopleDraft`): a contact or a guest is added
 * (`add_shared_participant`) at once, and «Отменить» takes them out again. Dropping one (`remove_shared_participant`) is
 * asked first (`asking`, `confirmRemove`) and has no «Отменить»: the backend also takes the person out of the splits of
 * the items, which cannot be put back. The backend refuses to drop who organizes, paid, settled or fixed a total; its reason is shown with the error.
 */
export function useEventPeople(data: SharedEventData) {
  const { t } = useI18n()
  const sync = useEventSync()
  const people = computed<DraftPerson[]>(() =>
    (data.view.value?.people ?? [])
      .filter((person) => person.kind !== 'me')
      .map((person) => ({ id: person.id, name: person.name, contactId: person.contact_id })),
  )

  const add = (change: PersonChange) =>
    call<SharedEventView>('add_shared_participant', {
      input: { event_id: change.eventId, participant: draftOf(change) },
    })
  const drop = (change: PersonChange) =>
    call<SharedEventView>('remove_shared_participant', {
      input: { event_id: change.eventId, participant_id: change.person.id },
    })

  const adding = useMutation({
    mutationFn: add,
    onSuccess: sync,
    meta: {
      error: 'eventScreen.people.addFailed',
      success: (_data, vars) => t('eventScreen.people.added', { name: (vars as PersonChange).person.name }),
      undo: async (_data, vars) => {
        await drop(vars as PersonChange)
        sync()
      },
    },
  })
  const dropping = useMutation({
    mutationFn: drop,
    onSuccess: sync,
    meta: {
      error: 'eventScreen.people.removeFailed',
      success: (_data, vars) => t('eventScreen.people.removed', { name: (vars as PersonChange).person.name }),
    },
  })

  const eventId = () => data.event.value?.id ?? ''
  const addPerson = (person: DraftPerson) => {
    if (eventId()) adding.mutate({ eventId: eventId(), person })
  }
  const asking = ref<DraftPerson | null>(null)
  const draft: PeopleDraft = {
    people,
    addContact: (contact) => {
      if (!people.value.some((person) => person.contactId === contact.id))
        addPerson({ id: crypto.randomUUID(), name: contact.name, contactId: contact.id })
    },
    addGuest: (name) => {
      const clean = name.trim()
      if (clean) addPerson({ id: crypto.randomUUID(), name: clean, contactId: null })
    },
    remove: (id) => {
      asking.value = people.value.find((entry) => entry.id === id) ?? null
    },
  }
  function confirmRemove() {
    const person = asking.value
    asking.value = null
    if (person && eventId()) dropping.mutate({ eventId: eventId(), person })
  }
  return { draft, asking, confirmRemove, removing: dropping.isPending }
}
