<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { BellRing } from 'lucide-vue-next'

import HomeRow from './HomeRow.vue'

/** «3 операции из банка»: notifications that wait to be booked; leads to «Операции» › «Из банка». */
const props = defineProps<{ count: number }>()
const { t } = useI18n()
</script>

<template>
  <HomeRow
    v-if="props.count > 0"
    :title="t('bankPush.home.title', props.count)"
    :subtitle="t('bankPush.home.hint')"
    :icon="BellRing"
    :to="{ name: 'money-operations', query: { view: 'bank' } }"
    data-home-todo
    data-home-bank
  />
</template>
