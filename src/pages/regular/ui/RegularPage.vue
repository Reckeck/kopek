<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { ReminderList } from '@/widgets/reminder-list'
import { ReminderDialog } from '@/features/reminder-edit'
import { useAreas } from '@/shared/lib/areas'
import { PageColumn } from '@/shared/ui/page-container'

import { regularViewOf } from '../lib/regular-views'
import UtilitiesPage from './utilities/UtilitiesPage.vue'

/**
 * «Счета и напоминания» (budget-v2 D12; route `money-bills`): the utilities and the reminders as two parts of one page,
 * no tabs. Payments are edited on «Месяц» (D11), so nothing here edits one. A link with `?view=` of a part scrolls it
 * into view; `?new=reminder` opens a new reminder.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const areas = useAreas()
const utilitiesShown = computed(() => areas.shown('money-bills', { view: 'utilities' }))
const reminderOpen = ref(false)
const parts = ref<Record<string, HTMLElement | null>>({})
watch(
  () => route.query.new,
  (kind) => {
    if (kind !== 'reminder') return
    reminderOpen.value = true
    void router.replace({ name: 'money-bills', query: { ...route.query, new: undefined, view: 'reminders' } })
  },
  { immediate: true },
)
onMounted(async () => {
  const asked = regularViewOf(route.query.view)
  if (!asked) return
  await nextTick()
  parts.value[asked]?.scrollIntoView?.({ block: 'start' })
})
</script>

<template>
  <PageColumn data-regular-views>
    <section
      v-if="utilitiesShown"
      :ref="(element) => (parts.utilities = element as HTMLElement | null)"
      class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"
      data-bills-utilities
      data-tour="bills-utilities"
    >
      <h2 class="min-w-0 truncate text-lg font-semibold">{{ t('billsPage.utilities') }}</h2>
      <UtilitiesPage />
    </section>
    <section
      :ref="(element) => (parts.reminders = element as HTMLElement | null)"
      class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"
      data-bills-reminders
      data-tour="bills-reminders"
    >
      <h2 class="min-w-0 truncate text-lg font-semibold">{{ t('billsPage.reminders') }}</h2>
      <ReminderList />
    </section>
    <ReminderDialog v-model:open="reminderOpen" />
  </PageColumn>
</template>
