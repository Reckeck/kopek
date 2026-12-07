<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Info, Layers } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { useCategoryMonth } from '@/entities/category'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel, categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { pluralForm } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { parentCandidates, pathOf } from '../lib/category-parent'
import { useCategoryMutations } from '../model/use-category-mutations'
import { useCategoryOperations } from '../model/use-category-uses'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «Переместить «Такси»» (boards 523170 phone, 999789 desktop): «Наверх» — a category of its own — or one of the
 * top-level categories of its side; the picked one is ticked and says what the category becomes («станет: Транспорт ›
 * Такси»). A note says what moves along (its operations and rules — the key stays) and, into a parent, what this month's
 * spending of the category adds to that parent's budget («В бюджете 3 200 ₽ войдут в «Транспорт»»). The toast offers «Отменить».
 */
const props = defineProps<{ category: Category | null; ruleCount: number }>()
const open = defineModel<boolean>('open', { required: true })
const { t, locale } = useI18n()
const categories = useCategories()
const { move } = useCategoryMutations()

const key = computed(() => props.category?.key ?? null)
const operations = useCategoryOperations(key, open)
const picked = ref<string | null>(null)
watch(open, (isOpen) => {
  if (isOpen) picked.value = props.category?.parent ?? null
})

const month = useCategoryMonth(open)
/** This month's spending of the moved category that joins the picked parent's budget; none when it stays or spent nothing. */
const joining = computed(() => {
  const parent = parents.value.find((entry) => entry.key === picked.value)
  const amount = props.category ? month.totals.value.get(props.category.key) : undefined
  if (!parent || picked.value === (props.category?.parent ?? null) || !amount) return null
  return { amount, parent: categoryLabel(parent, t), currency: month.currency.value }
})

const name = computed(() => (props.category ? categoryLabel(props.category, t) : ''))
const parents = computed(() =>
  props.category ? parentCandidates(categories.data.value, props.category, props.category.group) : [],
)
const lead = computed(() =>
  props.category?.parent
    ? t('subcatScreen.move.leadInside', { name: categoryKeyLabel(props.category.parent, categories.data.value, t) })
    : t('subcatScreen.move.leadTop'),
)
/** What travels with it: «46 операций и 1 правило переедут вместе с ней.» */
const note = computed(() => {
  const count = operations.value ?? 0
  const parts = [
    count ? t(`subcatScreen.move.operations.${pluralForm(count, locale.value)}`, { count }) : '',
    props.ruleCount ? t(`subcatScreen.move.rules.${pluralForm(props.ruleCount, locale.value)}`, { count: props.ruleCount }) : '',
  ].filter(Boolean)
  return parts.length ? t('subcatScreen.move.note', { what: parts.join(t('subcatScreen.move.and')) }) : ''
})

function confirm() {
  const category = props.category
  if (!category) return
  if (picked.value === (category.parent ?? null)) {
    open.value = false
    return
  }
  const parent = parents.value.find((entry) => entry.key === picked.value) ?? null
  move.mutate({ category, parent }, { onSuccess: () => (open.value = false) })
}

const ROW = 'min-h-14 pointer-coarse:min-h-14 w-full justify-start gap-3 rounded-md px-2 py-2 text-left font-normal'
const BADGE = 'grid size-9 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-5'
</script>

<template>
  <Dialog v-model:open="open" overlay="category-move" size="sm" plain :title="t('subcatScreen.move.title', { name })">
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3" data-category-move>
      <p class="text-sm text-muted-foreground">{{ lead }}</p>
      <Scroller class="-mx-2 grid max-h-[min(26rem,50dvh)] px-2 [scrollbar-gutter:stable]" data-category-move-list>
        <Button
          variant="ghost"
          size="block"
          :class="ROW"
          :aria-pressed="picked === null"
          data-category-move-to="top"
          @click="picked = null"
        >
          <span :class="BADGE"><Layers aria-hidden="true" /></span>
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-base font-medium text-muted-foreground">{{ t('subcatScreen.move.top') }}</span>
            <span class="truncate text-xs text-muted-foreground">{{ t('subcatScreen.move.topHint') }}</span>
          </span>
          <Check :class="cn('size-4.5 shrink-0', picked !== null && 'invisible')" aria-hidden="true" />
        </Button>
        <Button
          v-for="parent in parents"
          :key="parent.key"
          variant="ghost"
          size="block"
          :class="ROW"
          :aria-pressed="picked === parent.key"
          :data-category-move-to="parent.key"
          @click="picked = parent.key"
        >
          <span :class="BADGE"><component :is="categoryIcon(parent.key)" aria-hidden="true" /></span>
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-base font-medium">{{ categoryLabel(parent, t) }}</span>
            <span :class="cn('truncate text-xs text-muted-foreground', picked !== parent.key && 'hidden')">
              {{ t('subcatScreen.move.becomes', { path: props.category ? pathOf(parent, props.category, t) : '' }) }}
            </span>
          </span>
          <Check :class="cn('size-4.5 shrink-0', picked !== parent.key && 'invisible')" aria-hidden="true" />
        </Button>
      </Scroller>
      <p v-if="note || joining" class="flex gap-2.5 rounded-md bg-muted px-3 py-2.5 text-sm" data-category-move-note>
        <Info class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span class="min-w-0">
          {{ note }}
          <i18n-t v-if="joining" keypath="subcatScreen.move.budget" tag="span" data-category-move-budget>
            <template #amount><Money :amount="joining.amount" :currency="joining.currency" :decimals="0" /></template>
            <template #name>{{ joining.parent }}</template>
          </i18n-t>
        </span>
      </p>
      <div class="flex gap-2 pt-1">
        <Button size="lg" class="flex-1" :loading="move.isPending.value" :disabled="move.isPending.value" data-category-move-confirm @click="confirm">
          {{ t('subcatScreen.move.confirm') }}
        </Button>
        <Button size="lg" variant="outline" class="px-5" @click="open = false">{{ t('actions.cancel') }}</Button>
      </div>
    </div>
  </Dialog>
</template>
