<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { useContacts, useStoreTree } from '@/shared/api/queries'
import { copyText } from '@/shared/lib/clipboard'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { currencySymbol } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { IconBadge } from '@/shared/ui/icon-badge'
import { KeypadAmount } from '@/shared/ui/keypad-amount'

import { ME, settleSide, touchesMe, type TransferRow } from '../lib/event-rows'
import { useSettle } from '../model/use-settle'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * A payment of «Кто кому» (phone 851388, desktop 1012719): the sum on the keypad, my wallet, the other side's
 * requisite to copy, «Перевёл» or «Зачесть без операции», and the button that records it — a transfer that closes the
 * row. A payment between two others, or with a guest, is only a set-off. The board's «Перевести Пете» declines the name:
 * the title is «Перевод · Петя».
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ data: SharedEventData; row: TransferRow | null }>()
const { t } = useI18n()
const phone = useIsPhone()

const amount = ref('')
const storeId = ref('')
const offset = ref(false)
const tree = useStoreTree(open)
const wallets = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store)))
const contacts = useContacts(open)

const other = computed(() => (props.row ? (props.row.from === ME ? props.row.to : props.row.from) : ''))
const person = computed(() => props.data.view.value?.people.find((entry) => entry.id === other.value) ?? null)
/** Money of mine moves only when I am one side and the other is not a guest. */
const canTransfer = computed(() => !!props.row && touchesMe(props.row) && person.value?.kind !== 'guest')
const incoming = computed(() => props.row?.to === ME)
const requisite = computed(() => {
  const accounts = (contacts.data.value ?? []).find((entry) => entry.id === person.value?.contact_id)?.accounts ?? []
  return accounts.find((account) => account.active) ?? null
})
watch(open, (now) => {
  if (!now || !props.row) return
  amount.value = String(props.row.amount)
  storeId.value = ''
  offset.value = !canTransfer.value
})

const titleKey = computed(() => (!canTransfer.value ? 'offsetTitle' : incoming.value ? 'receiveTitle' : 'payTitle'))
const title = computed(() =>
  props.row ? t(`eventScreen.pay.${titleKey.value}`, { name: props.data.nameOf(other.value), from: props.data.nameOf(props.row.from), to: props.data.nameOf(props.row.to) }) : '',
)
const form = useFormValidation(
  () => ({ amount: positiveAmount(amount.value), store: offset.value ? null : required(storeId.value, 'pickStore') }),
  { resetOn: open },
)
const pad = ref<InstanceType<typeof KeypadAmount>>()
const settle = useSettle(() => (open.value = false))

function submit(event: Event) {
  const row = props.row
  const view = props.data.view.value
  if (!row || !view) return
  form.submit(() => {
    const side = settleSide(row, view.event.organizer)
    settle.mutate({
      input: {
        event_id: view.event.id,
        participant_id: side.participant,
        direction: side.direction,
        amount: amount.value,
        store_id: offset.value ? null : storeId.value,
        at: null,
      },
      label: props.data.transferTitle(row.from, row.to),
      currency: props.data.currency.value,
    })
  }, event)
}
const KEYPAD_DIGITS = '[&_button]:h-12 [&_button]:text-keypad'
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="event-pay" :title="title">
    <form id="event-pay-form" class="grid gap-3" data-event-pay @submit.prevent="submit">
      <FormField for="event-pay-amount" :error="form.error('amount')">
        <KeypadAmount
          id="event-pay-amount"
          ref="pad"
          v-model="amount"
          :size="phone ? 'hero' : 'box'"
          :invalid="Boolean(form.error('amount'))"
          :aria-label="t('eventScreen.pay.amount')"
          :class="phone && '[&_input]:text-hero [&_input]:text-center'"
        >
          <template #suffix>{{ currencySymbol(props.data.currency.value) }}</template>
        </KeypadAmount>
      </FormField>
      <FormField v-if="!offset" for="event-pay-store" :error="form.error('store')">
        <StoreNodeSelect
          id="event-pay-store"
          v-model="storeId"
          variant="plate"
          :nodes="wallets"
          :invalid="Boolean(form.error('store'))"
          :placeholder="t('eventScreen.pay.wallet')"
        />
      </FormField>
      <Button
        v-if="requisite && !incoming"
        type="button"
        variant="ghost"
        size="block"
        class="flex items-center gap-3 rounded-none px-0 py-2 text-left"
        data-event-pay-requisite
        @click="copyText(requisite.value)"
      >
        <IconBadge :icon="Copy" size="md" />
        <span class="grid min-w-0">
          <span class="truncate text-base font-medium">{{ requisite.label }} •• {{ requisite.value.slice(-4) }}</span>
          <span class="truncate text-sm text-muted-foreground">{{ t('eventScreen.pay.requisite') }}</span>
        </span>
      </Button>
      <div class="flex flex-wrap gap-2" data-event-pay-mode>
        <Button
          type="button"
          class="rounded-full px-4 text-sm"
          :variant="offset ? 'outline' : 'default'"
          :disabled="!canTransfer"
          :aria-pressed="!offset"
          @click="offset = false"
        >
          {{ t(incoming ? 'eventScreen.pay.received' : 'eventScreen.pay.sent') }}
        </Button>
        <Button type="button" class="rounded-full px-4 text-sm" :variant="offset ? 'default' : 'outline'" :aria-pressed="offset" @click="offset = true">
          {{ t('eventScreen.pay.offset') }}
        </Button>
      </div>
      <p v-if="!phone" class="text-xs text-muted-foreground">{{ t('eventScreen.pay.keys') }}</p>
      <AmountKeypad
        :decimal-mark="decimalMark()"
        :class="KEYPAD_DIGITS"
        @digit="pad?.press({ kind: 'digit', value: $event })"
        @decimal="pad?.press({ kind: 'decimal' })"
        @backspace="pad?.press({ kind: 'backspace' })"
        @operator="pad?.press({ kind: 'operator', value: $event })"
      />
      <Button size="lg" type="submit" class="w-full" :loading="settle.isPending.value" data-event-pay-save>
        {{ t(offset ? 'eventScreen.pay.saveOffset' : incoming ? 'eventScreen.pay.saveReceived' : 'eventScreen.pay.saveSent') }}
        <Money :amount="amount || 0" :currency="props.data.currency.value" :decimals="0" />
      </Button>
    </form>
  </Dialog>
</template>
