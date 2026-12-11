<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { currencySymbol } from '@/shared/lib/format'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'

import { usePurchaseForm } from '../model/use-purchase-form'
import { usePurchaseSave } from '../model/use-purchase-save'
import type { SharedEventData } from '../model/use-shared-event'
import PurchaseSplit from './PurchaseSplit.vue'

/**
 * «Покупка» (phone 850764, desktop 1012030): the sum, «Что», «Кто купил», how it is shared, «Добавить». `itemId` edits
 * the item's purchase, or buys a planned item. When I paid, the wallet it came from is asked for («Откуда»): the backend
 * records my payment from it, and the board has no such row (rule 14 keeps it a `StoreNodeSelect`).
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ data: SharedEventData; itemId: string }>()
const { t } = useI18n()

const form = usePurchaseForm(open, props.data, toRef(props, 'itemId'))
const tree = useStoreTree(open)
const wallets = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store)))
const buyers = computed(() => form.people.value.map((person) => ({ value: person, label: props.data.nameOf(person) })))
const save = usePurchaseSave(() => props.data.view.value, () => (open.value = false), open)

const itemDraft = (item: EventItem): SharedItemDraft => ({
  title: item.title,
  unit: item.unit,
  category_id: item.category_id,
  plan: item.plan,
  cancelled: item.cancelled,
})

function submit(event: Event) {
  const eventId = props.data.event.value?.id
  if (!eventId) return
  form.form.submit(() => {
    const draft = form.toDraft()
    const old = form.purchase.value
    const item = form.item.value
    save.mutate({
      eventId,
      purchaseId: old?.id ?? '',
      draft,
      split: form.toSplit(),
      title: item ? form.title.value.trim() : (draft.new_item_title ?? ''),
      rename:
        item && form.title.value.trim() !== item.title
          ? {
              itemId: item.id,
              item: { ...itemDraft(item), title: form.title.value.trim() },
              before: itemDraft(item),
            }
          : undefined,
      previous:
        old && item
          ? {
              itemId: item.id,
              split: item.split,
              draft: { ...draft, buyer: old.buyer, qty: old.qty, amount: old.amount, price_mode: old.price_mode, currency: old.currency },
            }
          : undefined,
    })
  }, event)
}
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="event-purchase" :title="t('eventScreen.purchase.title')">
    <form id="event-purchase-form" class="grid gap-2" data-event-purchase-form @submit.prevent="submit">
      <FormField for="event-purchase-amount" :error="form.form.error('amount')">
        <AmountInput
          id="event-purchase-amount"
          v-model="form.amount.value"
          size="box"
          :calculator="false"
          placeholder="0"
          :aria-label="t('eventScreen.purchase.amount')"
          :aria-invalid="Boolean(form.form.error('amount')) || undefined"
          class="border-2 border-foreground"
        >
          <template #suffix>{{ currencySymbol(props.data.currency.value) }}</template>
        </AmountInput>
      </FormField>
      <FormField for="event-purchase-title" :label="t('eventScreen.purchase.what')" required :error="form.form.error('title')">
        <Input id="event-purchase-title" v-model="form.title.value" class="text-base" autocomplete="off" />
      </FormField>
      <OptionPicker
        v-model="form.buyer.value"
        variant="row"
        :label="t('eventScreen.purchase.buyer')"
        :title="t('eventScreen.purchase.buyer')"
        :options="buyers"
        class="border-b border-border"
      />
      <FormField v-if="form.buyer.value === 'me'" for="event-purchase-store" :error="form.form.error('store')">
        <StoreNodeSelect
          id="event-purchase-store"
          v-model="form.storeId.value"
          variant="row"
          :row-label="t('eventScreen.purchase.from')"
          :placeholder="t('eventScreen.purchase.pickWallet')"
          :nodes="wallets"
          :invalid="Boolean(form.form.error('store'))"
          class="border-b border-border"
        />
      </FormField>
      <PurchaseSplit :form="form" :data="props.data" :error="form.form.error('split')" />
      <Button size="lg" type="submit" class="mt-1 w-full" :loading="save.isPending.value" data-event-purchase-save>
        {{ t(form.purchase.value ? 'actions.save' : 'eventScreen.purchase.add') }}
      </Button>
    </form>
  </Dialog>
</template>
