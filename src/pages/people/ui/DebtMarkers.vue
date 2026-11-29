<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'

import { Money } from '@/entities/currency'
import { entityLocation } from '@/shared/lib/entity-link'

import type { ContactDebt } from '../model/use-contact-debt'

/** What the numbered marks of the debt chart are (board 858478 «① 2-е: вы одолжили 10 000 ₽»); each opens its operation's card. */
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()
const route = useRoute()
const LINK = 'inline-flex items-center gap-1 rounded-sm underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
</script>

<template>
  <p v-if="props.debt.markers.value.length" class="flex flex-wrap gap-x-2 gap-y-1 text-2xs font-medium text-tertiary" data-debt-markers>
    <component
      :is="marker.move.id ? RouterLink : 'span'"
      v-for="marker in props.debt.markers.value"
      :key="marker.index"
      :to="marker.move.id ? entityLocation({ kind: 'tx', id: marker.move.id }, route.query) : undefined"
      :class="LINK"
      data-debt-marker
    >
      <span class="inline-flex size-3.5 items-center justify-center rounded-full border border-current text-[0.5625rem]" aria-hidden="true">
        {{ marker.index }}
      </span>
      {{ t('peopleScreen.markerDay', { day: marker.day }) }} {{ t(`peopleScreen.effect.${marker.move.effect}`) }}
      <Money v-if="marker.move.value !== null" :amount="marker.move.value" :currency="props.debt.currency.value" :decimals="0" />
    </component>
  </p>
</template>
