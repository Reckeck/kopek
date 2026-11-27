<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { ContactEditor } from '@/features/contact-edit'
import { useIsPhone } from '@/shared/lib/phone'

import { useContactDebt } from './model/use-contact-debt'
import ContactHero from './ui/ContactHero.vue'
import DebtDialog from './ui/DebtDialog.vue'
import ContactHistory from './ui/ContactHistory.vue'
import ContactRequisites from './ui/ContactRequisites.vue'
import ContactStats from './ui/ContactStats.vue'
import RemindDialog from './ui/RemindDialog.vue'
import SettleDebtDialog from './ui/SettleDebtDialog.vue'

/**
 * A person (phone 858478, desktop 1013767): the debt with its month chart, «Записать возврат» and «Напомнить», the
 * totals of all time, the last operations and the requisites («Изменить» opens the contact editor). The desktop puts
 * the box beside the others.
 */
const route = useRoute()
const isPhone = useIsPhone()
const id = computed(() => String(route.params.id ?? ''))
const debt = useContactDebt(id)
const remind = ref(false)
const settle = ref(false)
const lend = ref(false)
const editing = ref(false)
</script>

<template>
  <div :class="isPhone ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-2 items-start gap-6'" data-contact-page>
    <ContactHero :debt="debt" chart @remind="remind = true" @settle="settle = true" @lend="lend = true" />
    <div class="grid min-w-0 gap-4 md:gap-6">
      <ContactStats :debt="debt" />
      <ContactHistory :debt="debt" />
      <ContactRequisites :debt="debt" @edit="editing = true" />
    </div>
    <RemindDialog v-model:open="remind" :debt="debt" />
    <SettleDebtDialog v-model:open="settle" :debt="debt" />
    <DebtDialog v-model:open="lend" :person="id" />
    <ContactEditor v-model:open="editing" :contact="debt.contact.value" />
  </div>
</template>
