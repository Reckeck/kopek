<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { actionTarget, findingText } from '@/entities/crypto-risk'
import { formatDate } from '@/shared/lib/format'
import { Badge, type BadgeVariant } from '@/shared/ui/badge'
import { Button, buttonVariants } from '@/shared/ui/button'

/**
 * One finding: how loud it is, what it says in plain words with its numbers, when the fact is from, and its one action
 * (a screen to open, or a part of this screen) beside «Понятно» where the rule allows it. A name from a chain is only
 * ever interpolated, never rendered as markup.
 */
const props = defineProps<{ finding: CryptoRiskFindingView; busy?: boolean }>()
const emit = defineEmits<{ dismiss: [key: string] }>()
const { t } = useI18n()

const TONE: Record<CryptoRiskSeverity, BadgeVariant> = { danger: 'destructive', warning: 'warning', info: 'neutral' }

const code = computed(() => props.finding.code)
const text = computed(() => {
  const { key, values } = findingText(props.finding)
  const body = t(`cryptoRisks.finding.${key}`, values)
  const unpriced = Number(values.unpriced ?? 0)
  return unpriced > 0 ? `${body} ${t('cryptoRisks.unpriced', { count: unpriced })}` : body
})
const target = computed(() => actionTarget(props.finding.action))

function scrollTo(selector: string) {
  document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<template>
  <li
    class="grid gap-2 border-t border-border px-4 py-3 first:border-t-0"
    :data-crypto-risk="props.finding.code"
    :data-risk-severity="props.finding.severity"
  >
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Badge :variant="TONE[props.finding.severity]">{{ t(`cryptoRisks.severity.${props.finding.severity}`) }}</Badge>
      <h3 class="min-w-0 text-sm font-semibold">{{ t(`cryptoRisks.code.${code}`) }}</h3>
    </div>
    <p class="break-words text-sm" data-crypto-risk-text>{{ text }}</p>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div class="flex flex-wrap items-center gap-2">
        <RouterLink
          v-if="'to' in target"
          :to="target.to"
          :class="buttonVariants({ variant: 'outline', size: 'sm' })"
          data-crypto-risk-action
        >
          {{ t(`cryptoRisks.action.${props.finding.action.kind}`) }}
        </RouterLink>
        <Button v-else variant="outline" size="sm" data-crypto-risk-action @click="scrollTo(target.scroll)">
          {{ t(`cryptoRisks.action.${props.finding.action.kind}`) }}
        </Button>
        <Button
          v-if="props.finding.dismissal_key"
          variant="ghost"
          size="sm"
          :disabled="props.busy"
          data-crypto-risk-dismiss
          @click="emit('dismiss', props.finding.dismissal_key)"
        >
          {{ t('cryptoRisks.dismiss') }}
        </Button>
      </div>
      <span class="text-xs text-muted-foreground">{{ t('cryptoRisks.from', { date: formatDate(props.finding.at) }) }}</span>
    </div>
  </li>
</template>
