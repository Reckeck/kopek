<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { byUsage, useFrequentCategory } from '@/entities/category'
import { CategorySelect } from '@/entities/category'
import { TransactionRow } from '@/entities/transaction'
import { useCategories } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { txKind, txMeta } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { SwitchRow } from '@/shared/ui/switch-row'

import { rulePattern } from '../lib/rule-pattern'
import { useSortOut } from '../model/use-sort-out'

/**
 * Sorting out «Нужно сделать» (board 373155): «Без категории · 1 из 2», the operation, «Похоже на» —
 * the most used categories as chips with «Ещё» — and «Всегда так для «…»», which makes the rule on
 * the way. «Дальше» saves and steps on, «Пропустить» steps on.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const context = useTxContext()
const { items, index, current, sort, next } = useSortOut(open)

const categories = useCategories()
/** Money in is sorted among the income categories, the rest among the spending ones (as the quick form does). */
const income = computed(() => (current.value ? txKind(current.value) === 'topup' : false))
const usage = useFrequentCategory(() => (income.value ? 'topup' : 'payment')).usage
const options = computed(() =>
  byUsage(categoryOptions(categories.data.value, t, income.value ? ['income', 'savings'] : ['daily', 'fixed', 'savings']), usage.value),
)

const category = ref('')
const always = ref(true)
const pattern = computed(() => (current.value ? rulePattern(txMeta(current.value), context.contactName) : null))
/** Each operation (and each opening) starts unpicked; a closing sheet keeps its pick on screen. */
watch([current, open], ([tx, isOpen]) => {
  if (!tx || !isOpen) return
  category.value = ''
  always.value = true
})
const title = computed(() => t('sortOut.title', { index: Math.min(index.value + 1, items.value.length), count: items.value.length }))

function save() {
  if (!current.value) return
  if (!category.value) return next()
  sort.mutate({ tx: current.value, category: category.value, rule: always.value ? pattern.value : null })
}
</script>

<template>
  <Dialog :open="open" :title="title" overlay="tx-sort-out" plain @update:open="open = $event">
    <div v-if="current" class="grid gap-3" data-sort-out>
      <TransactionRow :tx="current" :dated="false" day-last class="border-b border-border" />
      <p class="text-xs font-medium text-muted-foreground">{{ t('sortOut.like') }}</p>
      <CategorySelect v-model="category" :options="options" :chips="3" />
      <SwitchRow
        v-if="pattern"
        id="sort-out-rule"
        v-model="always"
        plain
        class="border-b border-border pb-3"
        label-class="text-base font-medium"
        :label="t('sortOut.always', { name: pattern })"
        :hint="t('sortOut.alwaysHint')"
      />
    </div>
    <template #footer>
      <Button class="h-12 flex-1 text-base" :loading="sort.isPending.value" data-sort-out-next @click="save">{{ t('sortOut.next') }}</Button>
      <Button variant="outline" class="h-12 px-4 text-base" data-sort-out-skip @click="next">{{ t('sortOut.skip') }}</Button>
    </template>
  </Dialog>
</template>
