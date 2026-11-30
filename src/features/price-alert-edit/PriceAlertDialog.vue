<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { Money, MoneyInput } from '@/entities/currency'
import { AssetInput, resolveTicker } from '@/entities/asset'
import { FormField } from '@/shared/ui/form-field'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SyncChangedBanner } from '@/shared/ui/sync-changed-banner'
import { positiveAmount, required, useEditBase, useFormValidation } from '@/shared/lib/form'
import { call } from '@/shared/api/ipc'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { formatPct } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { tickerRef } from '@/shared/lib/asset-ref'
import { useSettingsStore } from '@/shared/store/settings'

import type { PriceAlertDialogProps } from './price-alert-edit.types'
import { alertInputOf, alertInputOfFields, fieldsOfAlert, type AlertFields } from './lib/alert-fields'
import { targetDelta } from './lib/target-delta'
import { useCurrentPrice } from './model/use-current-price'

/**
 * «Оповещение о цене BTC» (phone 383287, desktop «asset price alert»): above / below, the level as a big amount in the
 * base currency (an edited alert keeps its own) and, on a phone, the calculator keypad, on a desktop the keys line;
 * today's price and the distance to the level under it; «Один раз / Каждый раз» chips.
 * The asset field shows only while the asset is not known (a new alert opened from Automations).
 */
const props = withDefaults(defineProps<PriceAlertDialogProps>(), { alert: null, storeId: null, preset: null })
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const queryClient = useQueryClient()
const settings = useSettingsStore()

const CONDITIONS: AlertCondition[] = ['above', 'below']
const REPEATS = [
  { value: 'once', label: 'alert.onceChip' },
  { value: 'every', label: 'alert.everyChip' },
] as const
const phone = useIsPhone()
const pad = ref<InstanceType<typeof MoneyInput>>()

const asset = ref<AssetRef | null>(null)
/** The asset came with the dialog (an alert being edited, a preset, an asset page): it is the title, not a field. */
const fixedAsset = ref(false)
const condition = ref<AlertCondition>('above')
const price = ref('')
const currency = ref('usd')
const once = ref(true)

/** The preset ticker being resolved to a full asset; a save waits for it. */
let resolving: Promise<void> = Promise.resolve()

/** Writes fields into the form; `Refresh` and opening both go through it. */
function load(fields: AlertFields) {
  asset.value = fields.asset
  condition.value = fields.condition
  price.value = fields.price
  currency.value = fields.currency
  once.value = fields.once
}
const currentFields = (): AlertFields => ({
  asset: asset.value,
  condition: condition.value,
  price: price.value,
  currency: currency.value,
  once: once.value,
})

watch(open, async (isOpen) => {
  if (!isOpen) return
  fixedAsset.value = Boolean(props.alert || props.preset)
  const preset = props.alert ? null : props.preset
  load(
    props.alert
      ? fieldsOfAlert(props.alert)
      : {
          asset: null,
          condition: preset?.condition ?? 'above',
          price: preset?.price ?? '',
          currency: settings.baseCurrency.toLowerCase(),
          once: true,
        },
  )
  if (!preset) return
  // The ticker stands at once (the title, a valid form); a save waits for the search to make it a full asset.
  asset.value = tickerRef(preset.symbol)
  resolving = resolveTicker(preset.symbol).then((found) => {
    if (open.value) asset.value = found
  })
}, { immediate: true })

/** The alert as the sync keeps it now (`['price-alerts']` is re-read after `vault-synced`); the prop may be a stale copy. */
const alerts = useQuery({ queryKey: ['price-alerts'], queryFn: () => call<PriceAlert[]>('list_price_alerts'), enabled: open })
const edit = useEditBase({
  open,
  entity: () => props.alert,
  live: () => (props.alert ? alerts.data.value?.find((entry) => entry.id === props.alert?.id) : undefined),
  model: (entity: PriceAlert) => fieldsOfAlert(entity),
})
function refreshFromOtherDevice() {
  edit.refresh(currentFields, load)
}

const current = useCurrentPrice(asset, currency)
const delta = computed(() => targetDelta(current.value, price.value))
const deltaText = computed(() => formatPct(delta.value, { signed: true, decimals: 1 }))
const title = computed(() =>
  asset.value ? t('alert.titleAsset', { symbol: asset.value.symbol }) : t(props.alert ? 'alert.edit' : 'alert.newPrice'),
)
function pickRepeat(value: unknown) {
  if (value === 'once' || value === 'every') once.value = value === 'once'
}
function pickCondition(value: unknown) {
  if (value === 'above' || value === 'below') condition.value = value
}

const form = useFormValidation(
  () => ({
    asset: required(asset.value, 'pick'),
    price: positiveAmount(price.value),
    currency: required(currency.value, 'pick'),
  }),
  { resetOn: open },
)

const save = useMutation({
  mutationFn: async () => {
    await resolving
    // Switched off from `Mine`; the dialog keeps it as it was.
    const input = alertInputOfFields(currentFields(), {
      active: props.alert?.active ?? true,
      storeId: (props.alert ? props.alert.store_id : props.storeId) ?? undefined,
    })
    return props.alert
      ? call<PriceAlert>('update_price_alert', {
          input: { id: props.alert.id, alert: input, base: edit.base.value && alertInputOf(edit.base.value) },
        })
      : call<PriceAlert>('create_price_alert', { input })
  },
  onSuccess: () => {
    for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
    open.value = false
  },
  meta: { error: 'alert.saveFailed', success: () => (props.alert ? t('alert.saved') : t('alert.created')) },
})
</script>

<template>
  <Dialog overlay="price-alert" v-model:open="open" :title="title" size="form">
    <form id="price-alert-form" class="grid gap-3" data-price-alert @submit.prevent="form.submit(save.mutate, $event)">
      <SyncChangedBanner v-if="edit.changedElsewhere.value" @refresh="refreshFromOtherDevice" />
      <AssetInput v-if="!fixedAsset" v-model="asset" :label="t('alert.asset')" required :error="form.error('asset')" />
      <ToggleGroup
        type="single"
        variant="segmented"
        :spacing="1"
        class="w-full"
        :aria-label="t('alert.condition')"
        :model-value="condition"
        data-alert-condition
        @update:model-value="pickCondition"
      >
        <ToggleGroupItem v-for="value in CONDITIONS" :key="value" :value="value" class="flex-1" :data-alert-condition-item="value">
          {{ t(value === 'above' ? 'alert.priceAbove' : 'alert.priceBelow') }}
        </ToggleGroupItem>
      </ToggleGroup>
      <FormField for="alert-price" :error="form.error('price') ?? form.error('currency')">
        <MoneyInput
          id="alert-price"
          ref="pad"
          v-model:amount="price"
          v-model:currency="currency"
          keypad
          fixed
          :size="phone ? 'hero' : 'box'"
          :invalid="Boolean(form.error('price'))"
          :aria-label="t('alert.level')"
          :class="phone && '[&_input]:text-hero [&_input]:text-center'"
        />
      </FormField>
      <p v-if="current !== null" class="text-center text-sm text-muted-foreground" data-alert-now>
        <i18n-t keypath="alert.now">
          <template #price><Money :amount="current" :currency="currency" /></template>
        </i18n-t>
        <template v-if="delta !== null"> · {{ t('alert.toTarget', { delta: deltaText }) }}</template>
      </p>
      <ToggleGroup
        type="single"
        variant="chip"
        :spacing="2"
        class="flex-wrap justify-start"
        :aria-label="t('alert.repeat')"
        :model-value="once ? 'once' : 'every'"
        data-alert-repeat
        @update:model-value="pickRepeat"
      >
        <ToggleGroupItem v-for="choice in REPEATS" :key="choice.value" :value="choice.value" class="h-10 px-4 text-sm">
          {{ t(choice.label) }}
        </ToggleGroupItem>
      </ToggleGroup>
      <AmountKeypad
        v-if="phone"
        :decimal-mark="decimalMark()"
        class="[&_button]:h-12 [&_button]:text-keypad"
        @digit="pad?.press({ kind: 'digit', value: $event })"
        @decimal="pad?.press({ kind: 'decimal' })"
        @backspace="pad?.press({ kind: 'backspace' })"
        @operator="pad?.press({ kind: 'operator', value: $event })"
      />
      <p v-else class="text-xs text-muted-foreground" data-alert-keys>{{ t('alert.keys') }}</p>
    </form>
    <template #footer>
      <Button class="max-md:h-11 flex-1" form="price-alert-form" type="submit" :disabled="save.isPending.value" data-alert-save>
        {{ t(props.alert ? 'actions.save' : 'actions.create') }}
      </Button>
    </template>
  </Dialog>
</template>
