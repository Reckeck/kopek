<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'

import type { ParentLimit } from '../lib/parent-limit'

/**
 * Under a subcategory's limit (boards 524088, 1000241): the parent's limit that covers it, the subcategories with
 * limits of their own and what the others share: «Лимит «Продукты» 29 000 ₽ · Подкатегории с лимитами: Вода 2 000 ₽.
 * Остальным достаётся то, что осталось: 27 000 ₽.»
 */
const props = defineProps<{ info: ParentLimit }>()
const { t } = useI18n()
const categories = useCategories()
const name = (key: string) => categoryKeyLabel(key, categories.data.value, t)
</script>

<template>
  <div class="grid gap-1 rounded-lg bg-muted px-3 py-2.5" data-parent-limit>
    <p class="flex items-baseline gap-3 text-sm">
      <span class="min-w-0 truncate text-muted-foreground">{{ t('subcatBudget.parentLimit', { name: name(props.info.parent) }) }}</span>
      <Money class="shrink-0 font-medium" :amount="props.info.limit" :currency="props.info.currency" :decimals="0" />
    </p>
    <p class="text-xs text-muted-foreground">
      <template v-if="props.info.children.length">
        {{ t('subcatBudget.withLimits') }}
        <template v-for="(child, index) in props.info.children" :key="child.key">
          {{ index ? ', ' : '' }}{{ name(child.key) }}
          <Money :amount="child.limit" :currency="props.info.currency" :decimals="0" /></template>.
      </template>
      {{ t('subcatBudget.rest') }}
      <Money :amount="props.info.rest" :currency="props.info.currency" :decimals="0" />.
    </p>
  </div>
</template>
