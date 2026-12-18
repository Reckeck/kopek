<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { inflationView } from '../../lib/reports-view'
import type { ReviewScreen } from '../../model/use-review'
import PersonalInflation from '../reports/PersonalInflation.vue'
import ReportInflationCapital from '../reports/ReportInflationCapital.vue'

/**
 * R9 «Ваша инфляция»: «Моя инфляция» against the official figure (`queries.personal`), shown under the offer rule
 * (`screen.inflationOffered`: products recorded or the advanced level); at the advanced level the capital in today's
 * money under it (`screen.inflationReport`). Its own cards stand under the heading, with no card around them.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const personal = {
  queries: { personal: props.screen.queries.personal },
  personal: computed(() => props.screen.queries.personal.data.value ?? null),
}
const capital = {
  queries: { inflation: props.screen.queries.inflation },
  inflation: computed(() => inflationView(props.screen.inflationReport.value)),
  currency: computed(() => props.screen.inflationReport.value?.meta.currency ?? ''),
}
</script>

<template>
  <section v-if="props.screen.inflationOffered.value" class="grid min-w-0 content-start gap-3" data-review-inflation>
    <h2 class="text-base font-medium">{{ t('budgetReview.inflation.title') }}</h2>
    <PersonalInflation :screen="personal" />
    <ReportInflationCapital v-if="props.screen.advanced.value" :screen="capital" />
  </section>
</template>
