<script setup lang="ts">
import { ref, watch } from 'vue'

import { NewContactEditor } from '@/features/contact-edit'
import { type QuickFormState, type TransferSide, pickTransferSide } from '@/features/transaction-create'

import { newSideContact } from '../../model/new-side-contact'

/** The contact editor of «+ Новый контакт» in a transfer side's picker (Q77): the saved contact takes that side. */
const form = defineModel<QuickFormState>('form', { required: true })
const side = ref<TransferSide>('to')
const name = ref<string | null>(null)
watch(newSideContact, (asked) => {
  if (asked) side.value = asked.side
  name.value = asked?.name ?? null
})
watch(name, (now) => {
  if (now === null) newSideContact.value = null
})
</script>

<template>
  <NewContactEditor v-model:name="name" @saved="(contact) => (form = pickTransferSide(form, side, { contact: contact.id }))" />
</template>
