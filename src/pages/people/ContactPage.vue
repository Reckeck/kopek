<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { useIsPhone } from '@/shared/lib/phone'

import { useContactDebt } from './model/use-contact-debt'
import ContactHero from './ui/ContactHero.vue'
import ContactHistory from './ui/ContactHistory.vue'
import ContactStats from './ui/ContactStats.vue'
import RemindDialog from './ui/RemindDialog.vue'

/**
 * A person (phone 858478, desktop 1013767): the debt with its month chart, «Записать возврат» and «Напомнить», the
 * totals of all time and the last operations. The desktop puts the box beside the other two.
 */
const route = useRoute()
const isPhone = useIsPhone()
const id = computed(() => String(route.params.id ?? ''))
const debt = useContactDebt(id)
const remind = ref(false)
</script>

<template>
  <div :class="isPhone ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-2 items-start gap-6'" data-contact-page>
    <ContactHero :debt="debt" chart @remind="remind = true" />
    <div class="grid min-w-0 gap-4 md:gap-6">
      <ContactStats :debt="debt" />
      <ContactHistory :debt="debt" />
    </div>
    <RemindDialog v-model:open="remind" :debt="debt" />
  </div>
</template>
