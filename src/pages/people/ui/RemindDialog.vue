<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { Copy, Share } from 'lucide-vue-next'

import { call } from '@/shared/api/ipc'
import { copyText } from '@/shared/lib/clipboard'
import { formatDayMonth, formatMoney } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { SwitchRow } from '@/shared/ui/switch-row'

import { remindText } from '../lib/remind-text'
import { weekReminder } from '../lib/week-reminder'
import type { ContactDebt } from '../model/use-contact-debt'

/**
 * «Напомнить» (boards 849823, 1011412): the text the person gets, built from the debt, sent through the system
 * «Поделиться» (no server) or copied. The board's «Напомнить Олегу» declines the name: the title is «Напоминание · Олег».
 * «Напомнить мне через неделю» makes a reminder for the user at once (`create_reminder`, due in seven days); switching
 * it off again in the same dialog removes that reminder.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()
const queryClient = useQueryClient()

const name = computed(() => props.debt.contact.value?.name ?? '')
const text = computed(() => remindText(name.value, Math.abs(props.debt.net.value), props.debt.currency.value, props.debt.parts.value, t))
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

async function share() {
  if (!canShare) {
    await copyText(text.value)
    return
  }
  try {
    await navigator.share({ text: text.value })
  } catch {
    // The user closed the system sheet: nothing to say.
  }
}

/** The reminder this dialog made, so switching off takes it back. */
const made = ref<Reminder | null>(null)
watch(open, (isOpen) => {
  if (isOpen) made.value = null
})
const refresh = () => void queryClient.invalidateQueries({ queryKey: ['reminders'] })
// money: plain — the reminder's own text, stored and shown as text
const owed = computed(() => formatMoney(Math.abs(props.debt.net.value), { currency: props.debt.currency.value, decimals: 0 }))
const remindMe = useMutation({
  mutationFn: () => call<Reminder>('create_reminder', { input: weekReminder(t('peopleScreen.remindDialog.selfText', { name: name.value, amount: owed.value })) }),
  onSuccess: (reminder) => {
    made.value = reminder
    refresh()
  },
  meta: {
    error: 'peopleScreen.remindDialog.selfFailed',
    success: (data) => t('peopleScreen.remindDialog.selfDone', { date: formatDayMonth((data as Reminder).due_at) }),
  },
})
const forget = useMutation({
  mutationFn: (id: string) => call<void>('delete_reminder', { id }),
  onSuccess: () => {
    made.value = null
    refresh()
  },
  meta: { error: 'peopleScreen.remindDialog.selfFailed', success: 'peopleScreen.remindDialog.selfRemoved' },
})
const remindMeOn = computed({
  get: () => made.value !== null,
  set: (on: boolean) => {
    if (on && !made.value) remindMe.mutate()
    else if (!on && made.value) forget.mutate(made.value.id)
  },
})
</script>

<template>
  <Dialog v-model:open="open" :title="t('peopleScreen.remindDialog.title', { name })" size="sheet" overlay="people-remind">
    <div class="grid gap-3">
      <p class="rounded-xl bg-muted p-4 text-base whitespace-pre-line" data-remind-text>{{ text }}</p>
      <SwitchRow
        id="people-remind-me"
        v-model="remindMeOn"
        plain
        class="border-b border-border pb-3"
        label-class="text-base font-medium"
        :label="t('peopleScreen.remindDialog.self')"
        :disabled="remindMe.isPending.value || forget.isPending.value"
        data-remind-me
      />
    </div>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-2">
        <Button class="h-11 text-base" data-remind-share @click="share"><Share class="size-5" />{{ t('peopleScreen.remindDialog.share') }}</Button>
        <Button variant="outline" class="h-11 text-base" data-remind-copy @click="copyText(text)">
          <Copy class="size-5" />{{ t('peopleScreen.remindDialog.copy') }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>
