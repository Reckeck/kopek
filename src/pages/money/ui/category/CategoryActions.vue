<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, SlidersHorizontal } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

/**
 * The category's actions: on a phone (475463) the pills «Изменить лимит» and «Перенести из другой» under the chart; on
 * a desktop (476072) the two buttons under «Полгода», the move first. The move waits for the month to go over the limit
 * (off, not hidden, so nothing moves when the figures land).
 */
const props = defineProps<{ over: boolean }>()
const emit = defineEmits<{ edit: []; move: [] }>()
const { t } = useI18n()
const isPhone = useIsPhone()
</script>

<template>
  <div v-if="isPhone" class="flex flex-wrap gap-2" data-tour="category-actions" data-category-actions>
    <Button variant="chip" class="h-9 bg-card px-3 text-sm" data-category-edit @click="emit('edit')">
      <SlidersHorizontal class="size-4.5" />{{ t('budgetCategory.editLimit') }}
    </Button>
    <Button variant="chip" :disabled="!props.over" class="h-9 bg-card px-3 text-sm" data-category-move @click="emit('move')">
      <ArrowLeftRight class="size-4.5" />{{ t('budgetCategory.moveFrom') }}
    </Button>
  </div>
  <ButtonRow v-else class="gap-3" data-tour="category-actions" data-category-actions>
    <Button class="h-11" :disabled="!props.over" data-category-move @click="emit('move')">{{ t('budgetCategory.moveFrom') }}</Button>
    <Button variant="outline" class="h-11" data-category-edit @click="emit('edit')">
      {{ t('budgetCategory.editLimit') }}
    </Button>
  </ButtonRow>
</template>
