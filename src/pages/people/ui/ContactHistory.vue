<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { OperationsFeed } from '@/widgets/operations-feed'

import type { ContactDebt } from '../model/use-contact-debt'

/**
 * «История с Олегом» (boards 858478, 848546): the operations feed locked to the person; a row opens its card beside
 * the page. The board's «с Олегом» declines the name, which the app cannot do: the title is «История» with the name
 * after it.
 */
const props = defineProps<{ debt: ContactDebt }>()
const { t } = useI18n()
const title = computed(() => t('peopleScreen.history', { name: props.debt.contact.value?.name ?? '' }))
</script>

<template>
  <OperationsFeed
    :title="title"
    :locked="{ contact_id: props.debt.id.value }"
    :filters="['period', 'category', 'search']"
    day-last
    :empty-title="t('peopleScreen.noHistory')"
    data-tour="contact-history"
    data-contact-history
  />
</template>
