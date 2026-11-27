<script setup lang="ts">
import { ref } from 'vue'

import { useContactDebt } from '../model/use-contact-debt'
import ContactHero from './ContactHero.vue'
import ContactHistory from './ContactHistory.vue'
import DebtDialog from './DebtDialog.vue'
import RemindDialog from './RemindDialog.vue'
import SettleDebtDialog from './SettleDebtDialog.vue'

/** The desktop panel of «Люди» (board 848546): the picked person's debt and the last operations with them. */
const props = defineProps<{ contactId: string }>()
const debt = useContactDebt(() => props.contactId)
const remind = ref(false)
const settle = ref(false)
const lend = ref(false)
</script>

<template>
  <div class="grid min-w-0 gap-6" data-people-panel>
    <ContactHero :debt="debt" @remind="remind = true" @settle="settle = true" @lend="lend = true" />
    <RemindDialog v-model:open="remind" :debt="debt" />
    <SettleDebtDialog v-model:open="settle" :debt="debt" />
    <DebtDialog v-model:open="lend" :person="props.contactId" />
    <ContactHistory :debt="debt" />
  </div>
</template>
