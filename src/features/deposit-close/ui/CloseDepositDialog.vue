<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { formatDayMonthRange } from '@/shared/lib/date-range'
import { nonNegativeAmount, required, useFormValidation } from '@/shared/lib/form'
import { localDate } from '@/shared/lib/planning'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Alert } from '@/shared/ui/alert'
import { AmountInput } from '@/shared/ui/amount-input'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { DEFAULT_NOT_BEFORE, DEFAULT_WINDOW, WINDOW_DAYS, closeWindow, partError } from '../lib/close-window'
import { useCloseDeposit, useDepositClosePreview } from '../model/use-close-deposit'

/**
 * «Закрыть вклад» (boards «Close deposit», «Close deposit — at maturity»; v34-q4/q6/q7): early or at term, what comes
 * back and the interest an early closing loses said out loud, what the bank still pays at its reduced rate, where the
 * money goes and the window it comes in. Saving books no transfer: the balance goes «в пути» until «Пришло».
 */
const props = defineProps<{ storeId: string; name: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()
const preview = useDepositClosePreview(() => props.storeId, open)
const tree = useStoreTree()
const nodes = computed(() =>
  flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store) && node.store.id !== props.storeId),
)
const data = computed(() => preview.data.value)

const mode = ref<'early' | 'term' | 'partial'>('early')
const part = ref('')
const target = ref('')
const reduced = ref('')
const within = ref<string>(String(DEFAULT_WINDOW))
const notBefore = ref(String(DEFAULT_NOT_BEFORE))
watch(open, (isOpen) => {
  if (!isOpen) return
  mode.value = 'early'
  reduced.value = ''
  part.value = ''
  within.value = String(DEFAULT_WINDOW)
  notBefore.value = String(DEFAULT_NOT_BEFORE)
})

const partial = computed(() => mode.value === 'partial' && Boolean(data.value?.partial_withdrawal))
const early = computed(() => mode.value !== 'term' || !data.value?.maturity)
const today = () => localDate(new Date())
const window = computed(() =>
  closeWindow(today(), early.value, Number(within.value), Number(notBefore.value) || 0, data.value?.maturity ?? null),
)
const back = computed(() => {
  const base = Number(data.value?.amount ?? 0)
  if (partial.value) return Number(part.value) || 0
  return early.value ? base + (Number(reduced.value) || 0) : base + Number(data.value?.at_term_interest ?? 0)
})

const partMessage = () => {
  const key = partError(part.value, Number(data.value?.amount ?? 0))
  return key ? t(key) : null
}
const form = useFormValidation(
  () => ({
    target: required(target.value),
    reduced: reduced.value ? nonNegativeAmount(reduced.value) : null,
    part: partial.value ? partMessage() : null,
  }),
  { resetOn: open },
)
const close = useCloseDeposit(() => {
  open.value = false
})
const submit = () =>
  close.mutate({
    store_id: props.storeId,
    to_store_id: target.value,
    early: early.value,
    ...window.value,
    ...(early.value && !partial.value && reduced.value ? { reduced_interest: reduced.value } : {}),
    ...(partial.value ? { partial: part.value } : {}),
    note: '',
  })
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="deposit-close"
    :title="t('depositClose.title')"
    size="sm"
    form-id="deposit-close-form"
    :submit-label="t(partial ? 'depositClose.submitPartial' : 'depositClose.submit')"
    :pending="close.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-deposit-close>
      <ToggleGroup v-model="mode" type="single" variant="segmented" :spacing="1" class="w-full">
        <ToggleGroupItem value="early" class="flex-1" data-deposit-close-mode="early">{{ t('depositClose.early') }}</ToggleGroupItem>
        <ToggleGroupItem value="term" class="flex-1" :disabled="!data?.maturity" data-deposit-close-mode="term">
          {{ t('depositClose.atTerm') }}
        </ToggleGroupItem>
        <ToggleGroupItem v-if="data?.partial_withdrawal" value="partial" class="flex-1" data-deposit-close-mode="partial">
          {{ t('depositClose.partial') }}
        </ToggleGroupItem>
      </ToggleGroup>
      <div v-if="data" class="grid gap-0.5">
        <p class="text-sm text-muted-foreground">{{ t('depositClose.back') }}</p>
        <p class="figure"><Money :amount="back" :currency="data.asset.symbol" :decimals="0" /></p>
      </div>
      <FormField v-if="partial" for="deposit-close-part" :label="t('depositClose.partAmount')" required :error="form.error('part')">
        <AmountInput id="deposit-close-part" v-model="part" />
      </FormField>
      <Alert v-if="data && early && !partial && Number(data.lost_interest) > 0" variant="warning" data-deposit-close-lost>
        <Info />
        <i18n-t keypath="depositClose.lost" tag="p">
          <template #sum><Money :amount="data.lost_interest" :currency="data.asset.symbol" :decimals="0" /></template>
        </i18n-t>
      </Alert>
      <FormField v-if="early && !partial" for="deposit-close-reduced" :label="t('depositClose.reduced')" :error="form.error('reduced')">
        <AmountInput id="deposit-close-reduced" v-model="reduced" />
      </FormField>
      <FormField for="deposit-close-target" :label="t('depositClose.target')" required :error="form.error('target')">
        <StoreNodeSelect id="deposit-close-target" v-model="target" :nodes="nodes" class="w-full" />
      </FormField>
      <FormField v-if="early" for="deposit-close-within" :label="t('depositClose.within')">
        <ToggleGroup id="deposit-close-within" v-model="within" type="single" variant="segmented" :spacing="1" class="w-fit max-w-full">
          <ToggleGroupItem v-for="days in WINDOW_DAYS" :key="days" :value="String(days)" class="px-3" :data-deposit-close-within="days">
            {{ t('depositClose.upTo', { days }) }}
          </ToggleGroupItem>
        </ToggleGroup>
      </FormField>
      <FormField v-if="early" for="deposit-close-not-before" :label="t('depositClose.notBefore')">
        <AmountInput id="deposit-close-not-before" v-model="notBefore" />
      </FormField>
      <p class="text-sm text-muted-foreground" data-deposit-close-window>
        {{ t('depositClose.window', { range: formatDayMonthRange({ start: window.earliest, end: window.latest }, locale) }) }}
      </p>
    </div>
  </FormDialog>
</template>
