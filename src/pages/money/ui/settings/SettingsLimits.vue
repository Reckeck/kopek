<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import { BudgetList } from '@/widgets/budget-list'
import { Button } from '@/shared/ui/button'

import LimitsSummary from '../LimitsSummary.vue'

/**
 * «Все лимиты» of «Настроить бюджет» (Q36): what is free after the limits and the chips that set them from history
 * (board 528012), then every limit — the overall one and the wallets' too, which the page's categories do not show —
 * each row opening its editor, and a new one.
 */
const { t } = useI18n()
const list = ref<InstanceType<typeof BudgetList> | null>(null)
</script>

<template>
  <div class="grid gap-4" data-settings-limits>
    <LimitsSummary />
    <div class="overflow-hidden rounded-lg border border-border"><BudgetList ref="list" editable /></div>
    <Button variant="outline" class="w-full" data-budget-new @click="list?.openNew()"><Plus class="size-4" />{{ t('budget.new') }}</Button>
  </div>
</template>
