<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDate } from '@/shared/lib/format'

/**
 * What a move left on the rent card: where this room came from and what was credited for it, and the home's finished
 * rooms (each ended the day before the move to the next one).
 */
const props = defineProps<{ item: UtilityItem; items: UtilityItem[] }>()
const { t } = useI18n()
const day = (value: string) => formatDate(`${value}T12:00`)
const from = computed(() => props.items.find((row) => row.id === props.item.move_credit?.from_item) ?? null)
const nextDay = (value: string) => new Date(new Date(`${value}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10)
const finished = computed(() =>
  props.items
    .filter((row) => !row.active && row.property_id === props.item.property_id && 'housing' in row.kind)
    .map((row) => {
      const end = 'housing' in row.kind ? row.kind.housing.contract_to : null
      return { id: row.id, name: row.name, ended: end ? day(end) : null, moved: end ? day(nextDay(end)) : null }
    }),
)
</script>

<template>
  <p v-if="item.move_credit && from" class="text-muted-foreground" data-rent-moved-from>
    {{ t('rentMove.from', { name: from.name }) }}
    <template v-if="Number(item.move_credit.amount) > 0">
      · {{ t('rentMove.credited') }} <Money :amount="item.move_credit.amount" :currency="item.currency" :decimals="2" />
    </template>
  </p>
  <ul v-if="finished.length" class="grid gap-0.5 text-muted-foreground" data-rent-finished>
    <li v-for="row in finished" :key="row.id" data-rent-finished-row>
      {{ row.name }}
      <template v-if="row.ended">· {{ t('rentMove.endedOn', { date: row.ended }) }} · {{ t('rentMove.movedOn', { date: row.moved }) }}</template>
    </li>
  </ul>
</template>
