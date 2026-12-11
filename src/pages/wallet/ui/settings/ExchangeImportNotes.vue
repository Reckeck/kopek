<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatList } from '@/shared/lib/format'

/**
 * What the last reading of the exchange brought and what it left out, under «Последний импорт» (card-fx): how many card
 * purchases and refunds came, each part that was not read with what to do about it, and the coins whose balance was not
 * compared. Quiet lines; nothing here is an error. Before the first reading — one line on how long it takes.
 */
const props = defineProps<{ run: ImportRun | null }>()
const { t } = useI18n()

const read = computed(() => {
  const history = props.run?.history
  // Without access to the card the counts are of an earlier reading: the line below says the purchases were not read.
  if (!history || props.run?.not_read?.includes('card_access')) return ''
  const parts = (['purchases', 'refunds'] as const)
    .filter((key) => history[key] > 0)
    .map((key) => t(`exchangeKey.read.${key}`, { count: history[key] }))
  return parts.length ? t('exchangeKey.read.line', { parts: parts.join(', ') }) : ''
})
const notRead = computed(() => props.run?.not_read ?? [])
const coins = computed(() => props.run?.reconcile_left_out ?? [])
const shown = computed(() => !props.run || Boolean(read.value || notRead.value.length || coins.value.length))
</script>

<template>
  <div v-if="shown" class="grid gap-1.5 pt-1 pb-3 text-xs text-muted-foreground" data-tour="exchange-import-notes" data-exchange-notes>
    <p v-if="!props.run" data-exchange-first-read>{{ t('exchangeKey.firstRead') }}</p>
    <template v-else>
      <p v-if="read" data-exchange-read>{{ read }}</p>
      <p v-for="part in notRead" :key="part" :data-exchange-not-read="part">
        <span class="text-foreground">{{ t(`exchangeKey.notRead.${part}`) }}</span> {{ t(`exchangeKey.notReadWhat.${part}`) }}
      </p>
      <p v-if="coins.length" data-exchange-left-out>
        <span class="text-foreground">{{ t('exchangeKey.leftOut', { coins: formatList(coins) }) }}</span> {{ t('exchangeKey.leftOutWhy') }}
      </p>
    </template>
  </div>
</template>
