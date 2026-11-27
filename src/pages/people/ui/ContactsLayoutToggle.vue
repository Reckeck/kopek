<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { CONTACT_LAYOUTS, type ContactLayout } from '../lib/contact-sections'

/** «По группам / Списком» of «Контакты» (owner 27.11, Q31): nested under the groups or one plain list. */
const layout = defineModel<ContactLayout>({ required: true })
const { t } = useI18n()
function pick(value: unknown) {
  if (CONTACT_LAYOUTS.includes(value as ContactLayout)) layout.value = value as ContactLayout
}
</script>

<template>
  <ToggleGroup
    type="single"
    variant="segmented"
    :spacing="1"
    class="w-full shrink-0 md:h-9 md:w-auto md:p-0.5"
    :aria-label="t('contactsGroups.layout')"
    :model-value="layout"
    data-tour="contacts-layout"
    data-contacts-layout
    @update:model-value="pick"
  >
    <ToggleGroupItem v-for="value in CONTACT_LAYOUTS" :key="value" :value="value" class="flex-1 px-3 md:h-8 md:flex-none md:text-sm" :data-contacts-layout-item="value">
      {{ t(`contactsGroups.layouts.${value}`) }}
    </ToggleGroupItem>
  </ToggleGroup>
</template>
