<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChartPie } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

/**
 * The slim invitation at the top of the spending by category when the vault has no limits (Q117): «Поставьте лимиты —
 * предложим по вашим тратам (≈ 23 716 ₽ в неделю)», the limit flow (`add`) and «Не сейчас» (`later`).
 */
const props = defineProps<{ perWeek: number | null; currency?: string }>()
const emit = defineEmits<{ add: []; later: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="mx-4 mb-2 flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 p-3" data-tour="budget-limits-invite" data-limits-invite>
    <IconBadge :icon="ChartPie" size="sm" class="shrink-0" />
    <p class="min-w-0 flex-1 basis-48 text-sm">
      <i18n-t v-if="props.perWeek !== null" keypath="budgetNoLimits.invite">
        <template #amount><Money :amount="Math.round(props.perWeek)" :currency="props.currency" :decimals="0" /></template>
      </i18n-t>
      <template v-else>{{ t('budgetNoLimits.inviteNoPace') }}</template>
    </p>
    <div class="flex shrink-0 gap-2 max-md:w-full">
      <Button variant="ghost" size="sm" class="max-md:flex-1" data-limits-invite-later @click="emit('later')">{{ t('budgetNoLimits.later') }}</Button>
      <Button size="sm" class="max-md:flex-1" data-limits-invite-set @click="emit('add')">{{ t('budgetScreen.setLimits') }}</Button>
    </div>
  </div>
</template>
