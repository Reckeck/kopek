<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { ContactEditor } from '@/features/contact-edit'
import { type QuickFormState, type TransferSide, pickTransferSide } from '@/features/transaction-create'

import { newSideContact } from '../../model/new-side-contact'

/** The contact editor of «+ Новый контакт» in a transfer side's picker (Q77): the saved contact takes that side. */
const form = defineModel<QuickFormState>('form', { required: true })
const side = ref<TransferSide>('to')
const name = ref('')
watch(newSideContact, (asked) => {
  if (!asked) return
  side.value = asked.side
  name.value = asked.name
})
const open = computed({
  get: () => newSideContact.value !== null,
  set: (now: boolean) => {
    if (!now) newSideContact.value = null
  },
})
</script>

<template>
  <ContactEditor v-model:open="open" :name="name" @saved="(contact) => (form = pickTransferSide(form, side, { contact: contact.id }))" />
</template>
