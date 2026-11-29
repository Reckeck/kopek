<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { Alert, AlertDescription } from '@/shared/ui/alert'

import type { Overrun } from '../../lib/overrun'

/**
 * The expense would break a limit: one line before the save, which stays open (board 466320) —
 * «Лимит «Кафе» будет превышен на 4 200 ₽. На счёте останется 49 600 ₽.»
 */
const props = defineProps<{ overrun: Overrun; left?: string | null; leftCurrency?: string }>()
const { t } = useI18n()
const categories = useCategories()
const lead = computed(() =>
  props.overrun.category
    ? t('quickAdd.overrunCategory', { name: categoryKeyLabel(props.overrun.category, categories.data.value, t) })
    : t('quickAdd.overrunTotal'),
)
</script>

<template>
  <Alert variant="warning" class="items-center *:data-[slot=alert-description]:text-foreground" data-quick-overrun>
    <Info />
    <AlertDescription class="block">
      {{ lead }} <Money :amount="props.overrun.over" :currency="props.overrun.currency" />.
      <template v-if="props.left && props.leftCurrency">
        {{ t('quickAdd.overrunLeft') }} <Money :amount="props.left" :currency="props.leftCurrency" />.
      </template>
    </AlertDescription>
  </Alert>
</template>
