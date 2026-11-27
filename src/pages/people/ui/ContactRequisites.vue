<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { requisiteTitle } from '@/features/contact-edit'
import { Card } from '@/shared/ui/card'

import type { ContactDebt } from '../model/use-contact-debt'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «Реквизиты · Изменить ›» (the card of Contact — company, board 860507): the contact's live requisites, one per line;
 * «Изменить» opens the contact editor. A person's boards draw no way to the editor, so every contact gets this card.
 */
const props = defineProps<{ debt: ContactDebt }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()
const accounts = computed(() => (props.debt.contact.value?.accounts ?? []).filter((account) => account.active))
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="contact-requisites" data-contact-requisites-card>
    <PeopleCardHeader :title="t('contactEditor.requisites')" :link="t('contactEditor.edit')" @action="emit('edit')" />
    <ul class="px-4 pb-3">
      <li v-for="account in accounts" :key="account.id" class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0">
        <span class="min-w-0 shrink-0 text-muted-foreground">{{ t(`detailKind.${account.kind}`) }}</span>
        <span class="min-w-0 truncate text-right font-medium">{{ requisiteTitle(account) }}</span>
      </li>
      <li v-if="!accounts.length" class="py-3 text-sm text-muted-foreground">{{ t('contactEditor.noRequisites') }}</li>
    </ul>
  </Card>
</template>
