<script setup lang="ts">
import { ref } from 'vue'

import { ContactEditor } from '@/features/contact-edit'
import { ContactPicker } from '@/features/contact-select'

/**
 * The counterparty of a new operation: the contact picker with «+ Новый контакт» at its end (board 05 «Новый
 * контрагент» → the contact editor, board 848944). The saved contact is picked at once.
 */
const props = defineProps<{ id?: string; invalid?: boolean }>()
const model = defineModel<string>({ default: '' })
const creating = ref(false)
const name = ref('')
function create(typed: string) {
  name.value = typed
  creating.value = true
}
</script>

<template>
  <ContactPicker :id="props.id" v-model="model" :invalid="props.invalid" creatable @create="create" />
  <ContactEditor v-model:open="creating" :name="name" @saved="(contact) => (model = contact.id)" />
</template>
