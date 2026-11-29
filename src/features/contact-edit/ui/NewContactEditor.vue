<script setup lang="ts">
import { computed } from 'vue'

import ContactEditor from './ContactEditor.vue'

/**
 * «+ Новый контакт» asked in a picker (Q77, Q91): the picker closes with its popover, so its owner keeps the typed name
 * here — `null` while nothing is asked — and this editor (Человек / Компания …) opens for it; `saved` hands the contact back.
 */
const name = defineModel<string | null>('name', { required: true })
const emit = defineEmits<{ saved: [contact: Contact] }>()
const open = computed({
  get: () => name.value !== null,
  set: (now: boolean) => {
    if (!now) name.value = null
  },
})
</script>

<template>
  <ContactEditor v-model:open="open" :name="name ?? ''" @saved="(contact) => emit('saved', contact)" />
</template>
