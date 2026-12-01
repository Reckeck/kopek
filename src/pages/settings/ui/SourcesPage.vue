<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { DataSourceList } from '@/widgets/data-source-list'
import { pluralForm } from '@/shared/lib/format'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useSources } from '../model/use-sources'
import SettingsCard from './parts/SettingsCard.vue'
import SettingsRow from './parts/SettingsRow.vue'

/**
 * «Источники данных» (boards 396588 phone, 1038952 desktop): what each outside service sees, a switch each — rates
 * and prices are always read — and the crypto networks. Turning the fee lookup on opens its consent (board 396709).
 * Under them «Свои источники»: the data sources rules and deposits read, which had a page of their own under
 * «Автоматизации» before Q33.
 */
const { t, locale } = useI18n()
const sources = useSources()
</script>

<template>
  <div class="grid gap-4" data-settings-sources>
    <p class="text-sm text-muted-foreground">{{ t('settingsScreen.sourcesLead') }}</p>
    <div class="grid items-start gap-4 lg:gap-6">
      <SettingsCard data-tour="settings-sources">
        <div v-for="item in sources.switches.value" :key="item.id" class="py-2 [&_[role=switch]:disabled]:opacity-100">
          <SwitchRow
            :id="`settings-source-${item.id}`"
            plain
            :model-value="item.on"
            :disabled="item.fixed"
            :label="t(`settingsScreen.source.${item.id}`)"
            :hint="item.id === 'enrichment' && sources.enrichmentAsks.value ? t('settingsScreen.source.enrichmentAsk') : t(`settingsScreen.source.${item.id}Hint`)"
            label-class="text-base font-medium"
            @update:model-value="(on: boolean) => sources.toggle(item.id, on)"
          />
        </div>
      </SettingsCard>
      <SettingsCard v-if="sources.cryptoModule.value" :title="t('settingsScreen.crypto')">
        <SettingsRow
          fixed
          :label="t('settingsScreen.networks')"
          :value="t(`settingsScreen.networksValue.${pluralForm(sources.networkCount.value, locale)}`, { count: sources.networkCount.value })"
        />
      </SettingsCard>
      <SettingsCard :title="t('requisitesLookup.sources.title')" data-settings-registries>
        <SettingsRow v-for="source in ['egrul', 'vies']" :key="source" fixed :label="t(`requisitesLookup.sources.${source}`)" :value="t('requisitesLookup.sources.onPress')" />
        <p class="pb-3 pt-1 text-xs text-muted-foreground">{{ t('requisitesLookup.sources.hint') }}</p>
      </SettingsCard>
    </div>
    <section class="grid gap-3" data-settings-own-sources>
      <div class="grid gap-0.5 px-1">
        <h2 class="text-base font-medium">{{ t('fewerPages.sources.own') }}</h2>
        <p class="text-sm text-muted-foreground">{{ t('fewerPages.sources.ownHint') }}</p>
      </div>
      <DataSourceList />
    </section>
  </div>
</template>
