<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { OperationsFeed } from '@/widgets/operations-feed'
import { useIsPhone } from '@/shared/lib/phone'

import type { CategoryView } from '../../model/use-category-view'

/**
 * «Операции» of the category's month (boards 475463, 476072): the operations feed locked to the category and the
 * month — two rows on a phone, three on a desktop, then it grows in place; a row opens its card beside the page.
 */
const props = defineProps<{ view: CategoryView }>()
const { t } = useI18n()
const isPhone = useIsPhone()
</script>

<template>
  <OperationsFeed
    :title="t('budgetCategory.operations')"
    :locked="props.view.filter.value"
    :filters="['account', 'search']"
    :rows="isPhone ? 2 : 3"
    purchases
    day-last
    counted
    :empty-title="t('budgetCategory.noOperations')"
    data-tour="category-operations"
    data-category-operations
  />
</template>
