<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { useAreas } from '@/shared/lib/areas'

import { interactiveVariants } from '@/shared/ui/interactive'
import { companyFacts, contractFacts, defaultFacts } from '../lib/company-facts'
import { longDay } from '../lib/requisites-history'
import CompanyFactsCard from './CompanyFactsCard.vue'

/**
 * The company's cards (board 860507 / 1015558): «Реквизиты · Изменить ›» with «История реквизитов · на 3 ноября 2026 ›»,
 * «Для договоров и отправки» and «По умолчанию в документах» (each only when it has something). «Договоры» and the
 * documents come with the documents module. The requisites' history is the advanced level's.
 */
const props = defineProps<{ contact: Contact; profile: CompanyProfile }>()
const emit = defineEmits<{ edit: [] }>()
const { t, locale } = useI18n()
const areas = useAreas()
const requisites = computed(() => companyFacts(props.profile.requisites, t, locale.value))
const contracts = computed(() => contractFacts(props.profile, t))
const defaults = computed(() => defaultFacts(props.profile, t))
const since = computed(() =>
  props.profile.requisites_from ? t('companyFields.asOf', { date: longDay(props.profile.requisites_from, locale.value) }) : t('companyFields.always'),
)
</script>

<template>
  <CompanyFactsCard :title="t('contactsScreen.tab.requisites')" :facts="requisites" :link="t('contactEditor.edit')" data-tour="contact-company" @action="emit('edit')">
    <template v-if="areas.on.value.advanced" #after>
      <li class="-mx-4 border-t border-border first:border-t-0">
        <RouterLink
          :to="{ name: 'people-contact-requisites', params: { id: props.contact.id } }"
          class="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-sm"
          :class="interactiveVariants({ kind: 'row' })"
          data-company-history-link
        >
          <span class="shrink-0 text-muted-foreground">{{ t('requisitesHistory.title') }}</span>
          <span class="ml-auto min-w-0 truncate text-right font-medium">{{ since }}</span>
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
        </RouterLink>
      </li>
    </template>
  </CompanyFactsCard>
  <CompanyFactsCard v-if="contracts.length" :title="t('companyFields.forDocs')" :facts="contracts" />
  <CompanyFactsCard v-if="defaults.length" :title="t('companyFields.defaults')" :facts="defaults" />
</template>
