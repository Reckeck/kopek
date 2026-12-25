<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, ShieldCheck } from 'lucide-vue-next'

import { bySeverity, useCryptoRisks, useRiskDismiss } from '@/entities/crypto-risk'
import { formatDateTime } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible'
import { SectionState } from '@/shared/ui/section-state'

import CryptoRiskRow from './CryptoRiskRow.vue'

/**
 * «Риски» of the crypto module (spec crypto-risks, D5): the findings of the rules, worst first, and what each check
 * could look at on this device — no finding is not «safe» by itself. It keeps its height while loading and while the
 * list is read again.
 */
const { t } = useI18n()
const risks = useCryptoRisks()
const { dismiss, restoreAll } = useRiskDismiss()

const findings = computed(() => bySeverity(risks.data.value?.findings ?? []))
const checks = computed(() => risks.data.value?.checks ?? [])
const hidden = computed(() => risks.data.value?.dismissed ?? 0)
const empty = computed(() => risks.data.value !== undefined && findings.value.length === 0)
const checksOpen = ref(false)
watch(empty, (none) => (checksOpen.value = none), { immediate: true })
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="crypto-risks" data-crypto-risks>
    <div class="grid gap-1 px-4 pt-4 pb-3">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 class="text-base font-semibold">{{ t('cryptoRisks.title') }}</h2>
        <Badge v-if="findings.length" variant="neutral" data-crypto-risks-count>{{ t('cryptoRisks.count', { count: findings.length }) }}</Badge>
      </div>
      <p class="text-xs text-muted-foreground" data-crypto-risks-hint>{{ t('cryptoRisks.hint') }}</p>
    </div>
    <SectionState
      :loading="risks.isPending.value"
      :error="risks.error.value"
      skeleton="list"
      :rows="2"
      compact
      @retry="risks.refetch()"
    >
      <ul v-if="findings.length" class="border-t border-border" data-crypto-risks-list>
        <CryptoRiskRow
          v-for="finding in findings"
          :key="finding.id"
          :finding="finding"
          :busy="dismiss.isPending.value"
          @dismiss="dismiss.mutate($event)"
        />
      </ul>
      <div v-else-if="empty" class="flex items-start gap-3 border-t border-border px-4 py-4" data-crypto-risks-empty>
        <ShieldCheck class="mt-0.5 size-5 shrink-0 text-success" />
        <div class="grid gap-1">
          <p class="text-sm font-medium">{{ t('cryptoRisks.empty.title') }}</p>
          <p class="text-xs text-muted-foreground">{{ t('cryptoRisks.empty.description') }}</p>
        </div>
      </div>
      <div v-if="hidden" class="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2" data-crypto-risks-hidden>
        <span class="text-xs text-muted-foreground">{{ t('cryptoRisks.hidden', { count: hidden }) }}</span>
        <Button variant="ghost" size="sm" :disabled="restoreAll.isPending.value" data-crypto-risks-restore @click="restoreAll.mutate()">
          {{ t('cryptoRisks.showHidden') }}
        </Button>
      </div>
      <Collapsible v-if="checks.length" v-model:open="checksOpen" class="border-t border-border" data-crypto-risks-checks>
        <CollapsibleTrigger class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium">
          {{ t('cryptoRisks.checks.title') }}
          <ChevronRight class="size-4 shrink-0 text-muted-foreground transition-transform" :class="checksOpen && 'rotate-90'" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul class="grid gap-2 px-4 pb-4">
            <li
              v-for="check in checks"
              :key="check.code"
              class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm"
              :data-crypto-risk-check="check.code"
              :data-checked="check.checked_at ? 'yes' : 'no'"
            >
              <span>{{ t(`cryptoRisks.code.${check.code}`) }}</span>
              <span class="text-xs text-muted-foreground">
                {{ check.checked_at ? t('cryptoRisks.checks.checked', { time: formatDateTime(check.checked_at) }) : t('cryptoRisks.checks.notChecked') }}
              </span>
            </li>
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </SectionState>
  </Card>
</template>
