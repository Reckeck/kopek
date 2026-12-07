<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'

import { formatMoney } from '@/shared/lib/format'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

import { budgetInputOf } from './lib/budget-fields'
import { type LimitCandidate, pickDonor } from './lib/limit-move'
import { useLimitMove } from './model/use-limit-move'
import { useLimitSave } from './model/use-limit-save'

/**
 * «Кафе: сверх лимита на 1 800 ₽» (board 475736): what to do with an overspent category — move the overspend from the
 * limit with the most left, raise this limit to what is spent, or leave it. «Перенести» writes the choice (the toast of
 * board 475928 undoes it), «Позже» closes. `left` is the month's rest («Можно потратить» does not change), `free` what
 * the limits leave of the income, `daysLeft` the days to the month's end, `carry` whether the month's rest carries over.
 */
const props = defineProps<{
  target: LimitCandidate
  candidates: LimitCandidate[]
  daysLeft: number
  left: number | null
  free: number | null
  poolCurrency?: string
  carry: boolean | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()

type Way = 'move' | 'raise' | 'keep'
const way = ref<Way>('move')
const budget = computed(() => props.target.status.budget)
const overText = computed(() => {
  const remaining = props.target.status.remaining
  return remaining.startsWith('-') ? remaining.slice(1) : '0'
})
const over = computed(() => Number(overText.value))
const donor = computed(() => pickDonor(props.candidates, budget.value, overText.value))
watch(open, (isOpen) => {
  if (isOpen) way.value = donor.value ? 'move' : 'raise'
})

// money: plain — the sums sit inside the sheet's sentences (title, options, note), as on board 475736
const money = (value: number, currency = budget.value.currency) => formatMoney(String(value), { decimals: 0, currency })
const ways = computed(() => {
  const source = donor.value
  const spent = Number(props.target.status.spent)
  return [
    source && {
      value: 'move' as const,
      title: t('budgetCategory.overspend.move', { amount: money(over.value), name: source.name }),
      hint: t('budgetCategory.overspend.moveHint', {
        left: money(Number(source.status.remaining) - over.value),
        limit: money(Number(source.status.budget.limit) - over.value),
      }),
    },
    {
      value: 'raise' as const,
      title: t('budgetCategory.overspend.raise', { name: props.target.name, amount: money(spent) }),
      hint: props.free === null ? '' : t('budgetCategory.overspend.raiseHint', { amount: money(props.free - over.value, props.poolCurrency) }),
    },
    { value: 'keep' as const, title: t('budgetCategory.overspend.keep'), hint: props.carry ? t('budgetCategory.overspend.keepHint') : '' },
  ].filter((item) => Boolean(item)) as { value: Way; title: string; hint: string }[]
})

const close = () => {
  open.value = false
  emit('done')
}
const move = useLimitMove(close)
const save = useLimitSave(close)
const pending = computed(() => move.isPending.value || save.isPending.value)
function apply() {
  const source = donor.value
  if (way.value === 'move' && source) {
    move.mutate({ from: source.status.budget, to: budget.value, amount: overText.value, toName: props.target.name })
  } else if (way.value === 'raise') {
    const input = { ...budgetInputOf(budget.value), limit: props.target.status.spent }
    save.mutate({ before: budget.value, base: budget.value, name: props.target.name, input })
  } else open.value = false
}
</script>

<template>
  <Dialog overlay="overspend" v-model:open="open" plain size="sheet" :title="t('budgetCategory.overspend.title', { name: props.target.name, amount: money(over) })">
    <div class="grid gap-3" data-overspend>
      <p class="text-sm text-muted-foreground">{{ t('budgetCategory.overspend.lead', { count: props.daysLeft }) }}</p>
      <RadioGroup v-model="way" class="gap-0">
        <Label
          v-for="item in ways"
          :key="item.value"
          :for="`overspend-${item.value}`"
          class="flex cursor-pointer items-center justify-between gap-3 border-b border-border py-3 font-normal last:border-b-0"
          :data-overspend-way="item.value"
        >
          <span class="grid min-w-0 gap-0.5">
            <span class="text-base font-medium">{{ item.title }}</span>
            <span v-if="item.hint" class="text-sm text-muted-foreground">{{ item.hint }}</span>
          </span>
          <RadioGroupItem :id="`overspend-${item.value}`" :value="item.value" class="size-6" />
        </Label>
      </RadioGroup>
      <Alert v-if="way === 'move' && props.left !== null" variant="muted" data-overspend-note>
        <Info />
        <AlertDescription class="text-foreground">{{ t('budgetCategory.overspend.note', { amount: money(props.left, props.poolCurrency) }) }}</AlertDescription>
      </Alert>
      <div class="flex gap-2 pt-1">
        <Button size="lg" class="flex-1" :loading="pending" data-overspend-apply @click="apply">{{ t(`budgetCategory.overspend.apply.${way}`) }}</Button>
        <Button size="lg" variant="outline" class="px-5" data-overspend-later @click="open = false">{{ t('budgetCategory.overspend.later') }}</Button>
      </div>
    </div>
  </Dialog>
</template>
