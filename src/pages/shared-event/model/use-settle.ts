// money: plain — the toasts are text, not a figure on screen
import { useMutation } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { formatMoney } from '@/shared/lib/format'

import { useEventSync } from './use-shared-event'

export interface SettleChange {
  input: SettleSharedInput
  /** What the toast names: «Петя → вы». */
  label: string
  currency: string
}

const lastSettlement = (view: SharedEventView) => view.event.settlements.at(-1)?.id ?? ''

/** «Я перевёл» / «Мне вернули» / «Зачесть без операции» (board 851388): one settlement; «Отменить» deletes it. */
export function useSettle(onDone: () => void) {
  const { t } = useI18n()
  const sync = useEventSync()
  return useMutation({
    mutationFn: (change: SettleChange) => call<SharedEventView>('settle_shared', { input: change.input }),
    onSuccess: onDone,
    onSettled: () => {
      void sync()
    },
    meta: {
      error: 'eventScreen.settle.failed',
      success: (_data, vars) => {
        const change = vars as SettleChange
        const amount = formatMoney(change.input.amount, { currency: change.currency, decimals: 0 })
        return t(change.input.store_id ? 'eventScreen.settle.paid' : 'eventScreen.settle.offset', {
          label: change.label,
          amount,
        })
      },
      undo: async (data, vars) => {
        const id = lastSettlement(data as SharedEventView)
        if (!id) return
        await call('delete_shared_settlement', {
          input: { event_id: (vars as SettleChange).input.event_id, settlement_id: id },
        })
        sync()
      },
    },
  })
}

export interface CloseChange {
  eventId: string
  title: string
  /** What is left after rounding, per person: written off as mine, or moved onto the others. */
  remainder: { participant: string; kind: 'write_off' | 'reassign' }[]
  /** The term of every debt left open, `YYYY-MM-DD`, or empty to leave the terms. */
  due: { participant: string; at: string }[]
}

/**
 * «Закрыть событие» (board 851634): the rounding remainders written off or moved onto the others, the terms of the debts
 * still open, then the event goes to the archive. «Отменить» brings it back from the archive.
 */
export function useCloseEvent(onDone: () => void) {
  const { t } = useI18n()
  const sync = useEventSync()
  /** Remainders of the event already written off / moved by a failed try: a retry skips them. */
  let settled = { eventId: '', participants: new Set<string>() }
  return useMutation({
    mutationFn: async (change: CloseChange) => {
      if (settled.eventId !== change.eventId) settled = { eventId: change.eventId, participants: new Set() }
      for (const rest of change.remainder) {
        if (settled.participants.has(rest.participant)) continue
        const command = rest.kind === 'write_off' ? 'write_off_shared' : 'reassign_shared'
        await call(command, {
          input: { event_id: change.eventId, participant_id: rest.participant, amount: null, to: [] },
        })
        settled.participants.add(rest.participant)
      }
      for (const term of change.due) {
        await call('set_shared_due', {
          input: { event_id: change.eventId, participant_id: term.participant, due_at: term.at },
        })
      }
      return call('archive_shared_event', { input: { id: change.eventId, archived: true } })
    },
    onSuccess: () => {
      settled = { eventId: '', participants: new Set() }
      onDone()
    },
    onSettled: () => {
      void sync()
    },
    meta: {
      error: 'eventScreen.close.failed',
      success: (_data, vars) => t('eventScreen.close.closed', { title: (vars as CloseChange).title }),
      undo: async (_data, vars) => {
        await call('archive_shared_event', { input: { id: (vars as CloseChange).eventId, archived: false } })
        sync()
      },
    },
  })
}
