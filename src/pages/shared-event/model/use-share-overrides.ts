import { type Ref, reactive, watch } from 'vue'
import { useMutation } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { nonNegativeAmount, useFormValidation } from '@/shared/lib/form'

import { type SharedEventData, useEventSync } from './use-shared-event'

/** A person's hand-set total as it was and as it is to be; `null` — none set. */
interface TotalChange {
  id: string
  before: string | null
  after: string | null
}

interface OverridesSave {
  eventId: string
  changes: TotalChange[]
}

const setTotals = async (eventId: string, totals: Array<[string, string | null]>) => {
  for (const [participantId, total] of totals)
    await call<SharedEventView>('set_shared_share_override', {
      input: { event_id: eventId, participant_id: participantId, total },
    })
}

/**
 * «Доли» by hand (`set_shared_share_override`): a total typed for a person instead of what the split gives; an empty
 * field takes it back. Only the changed ones are sent, a refusal (the totals do not fit what was bought) is shown with
 * the error, «Отменить» puts the previous totals back.
 */
export function useShareOverrides(data: SharedEventData, open: Ref<boolean>, onSaved: () => void) {
  const sync = useEventSync()
  const totals = reactive<Record<string, string>>({})
  const fixedOf = (id: string) => data.event.value?.adjustments.find((fix) => fix.participant_id === id)?.total ?? null

  watch(open, (now) => {
    if (!now) return
    for (const key of Object.keys(totals)) delete totals[key]
    for (const person of data.view.value?.people ?? []) totals[person.id] = fixedOf(person.id) ?? ''
  })

  const form = useFormValidation(
    () => Object.fromEntries(Object.entries(totals).map(([id, value]) => [`total-${id}`, nonNegativeAmount(value)])),
    { resetOn: open },
  )

  const save = useMutation({
    mutationFn: ({ eventId, changes }: OverridesSave) =>
      setTotals(
        eventId,
        changes.map((change) => [change.id, change.after]),
      ),
    onSuccess: async () => {
      await sync()
      onSaved()
    },
    meta: {
      error: 'eventScreen.people.sharesFailed',
      success: 'eventScreen.people.sharesDone',
      undo: async (_data, vars) => {
        const { eventId, changes } = vars as OverridesSave
        await setTotals(
          eventId,
          changes.map((change) => [change.id, change.before]),
        )
        sync()
      },
    },
  })

  function changes(): TotalChange[] {
    return Object.entries(totals)
      .map(([id, value]) => ({ id, before: fixedOf(id), after: value.trim().replace(',', '.') || null }))
      .filter((change) =>
        change.before === null ? change.after !== null : Number(change.after ?? NaN) !== Number(change.before),
      )
  }

  function submit(event: Event) {
    const eventId = data.event.value?.id
    if (!eventId) return
    form.submit(() => {
      const list = changes()
      if (list.length) save.mutate({ eventId, changes: list })
      else onSaved()
    }, event)
  }

  return { totals, form, save, submit }
}
