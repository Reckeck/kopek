<script setup lang="ts">
import { ContactPickList } from '@/features/contact-select'
import type { TransferSide } from '@/features/transaction-create'

import { newSideContact } from '../../model/new-side-contact'

/**
 * «Люди и компании» of a transfer side's picker (Q77): the contacts for the typed search and «+ Новый контакт», which
 * closes the picker and opens the contact editor (Человек / Компания) for that side.
 */
const props = defineProps<{ side: TransferSide; search: string; picked: string; pick: (id: string) => void; close: () => void }>()

function create(name: string) {
  newSideContact.value = { side: props.side, name }
  props.close()
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)]" :data-side-contacts="props.side">
    <ContactPickList :picked="props.picked" :search="props.search" creatable :recent="false" @pick="props.pick" @create="create" />
  </div>
</template>
