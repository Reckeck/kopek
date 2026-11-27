<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'

import type { ContactDebt } from '../model/use-contact-debt'

/** What the numbered marks of the debt chart are (board 858478 «① 2-е: вы одолжили 10 000 ₽»). */
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()
</script>

<template>
  <p v-if="props.debt.markers.value.length" class="flex flex-wrap gap-x-2 gap-y-1 text-2xs font-medium text-tertiary" data-debt-markers>
    <span v-for="marker in props.debt.markers.value" :key="marker.index" class="inline-flex items-center gap-1">
      <span class="inline-flex size-3.5 items-center justify-center rounded-full border border-current text-[0.5625rem]" aria-hidden="true">
        {{ marker.index }}
      </span>
      {{ t('peopleScreen.markerDay', { day: marker.day }) }} {{ t(`peopleScreen.effect.${marker.move.effect}`) }}
      <Money v-if="marker.move.value !== null" :amount="marker.move.value" :currency="props.debt.currency.value" :decimals="0" />
    </span>
  </p>
</template>
