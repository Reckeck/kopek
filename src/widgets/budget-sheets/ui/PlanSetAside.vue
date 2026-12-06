<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { ChevronRight } from 'lucide-vue-next'

import SavingsShareField from './SavingsShareField.vue'
import { call } from '@/shared/api/ipc'
import { useEmergencyStatus } from '@/shared/api/queries'
import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { settingsPartShown } from '../lib/settings-parts'
import PlanEmergencyFund from './PlanEmergencyFund.vue'
import PlanEnvelopes from './PlanEnvelopes.vue'

/**
 * «Отложить» of the plan (mockup): the share of the income put aside, the emergency fund with its coverage and change,
 * and the envelopes row that opens the envelope management. The fund and the envelopes follow the level (D2).
 */
const props = defineProps<{ error?: string }>()
const percent = defineModel<string>('percent', { required: true })
const { t } = useI18n()
const areas = useAreas()
const emergency = useEmergencyStatus()
const envelopes = useQuery({ queryKey: ['envelopes', 'all'], queryFn: () => call<EnvelopeView[]>('list_envelopes', {}) })
const hasFund = computed(() => (emergency.data.value?.fund.scope.store_ids.length ?? 0) > 0)
const context = computed(() => ({
  advanced: areas.on.value.advanced,
  hasBills: false,
  hasFund: hasFund.value,
  hasEnvelopes: (envelopes.data.value?.length ?? 0) > 0,
}))
const showFund = computed(() => settingsPartShown('fund', context.value))
const showEnvelopes = computed(() => settingsPartShown('envelopes', context.value))
const envelopesOpen = ref(false)
</script>

<template>
  <div class="grid gap-3" data-plan-set-aside>
    <SavingsShareField v-model="percent" :error="props.error" />
    <div v-if="showFund" class="grid gap-1" data-plan-fund>
      <h4 class="text-base font-medium">{{ t('budgetSheets.plan.fund') }}</h4>
      <PlanEmergencyFund />
    </div>
    <Button
      v-if="showEnvelopes"
      variant="ghost"
      class="h-auto w-full justify-between gap-3 px-0 py-2 text-left font-normal"
      data-plan-envelopes
      @click="envelopesOpen = true"
    >
      <span class="min-w-0">
        <span class="block text-base font-medium">{{ t('money.plan.envelopes') }}</span>
        <span class="block text-xs text-muted-foreground">
          {{ envelopes.data.value?.length ? t('budgetSheets.plan.envelopesLine', { count: envelopes.data.value.length }) : t('budgetSheets.plan.envelopesNone') }}
        </span>
      </span>
      <span class="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">{{ t('budgetSheets.plan.open') }}<ChevronRight class="size-4" /></span>
    </Button>
    <Dialog v-model:open="envelopesOpen" plain size="sheet" overlay="plan-envelopes" :title="t('money.plan.envelopes')">
      <PlanEnvelopes />
    </Dialog>
  </div>
</template>
