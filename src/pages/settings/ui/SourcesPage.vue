<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'

import { useDataSources } from '@/entities/data-source'
import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { DataSourceList } from '@/widgets/data-source-list'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useSources } from '../model/use-sources'
import CryptoAddressesSection from './parts/CryptoAddressesSection.vue'
import CryptoNetworksCard from './parts/CryptoNetworksCard.vue'
import CryptoWipeCard from './parts/CryptoWipeCard.vue'
import SettingsCard from './parts/SettingsCard.vue'
import SettingsRow from './parts/SettingsRow.vue'

/**
 * «Источники данных» (boards 396588 phone, 1038952 desktop): what each outside service sees, a switch each — rates
 * and prices are always read — and the crypto networks. Turning the fee lookup on opens its consent (board 396709).
 * Under them «Свои источники»: the data sources rules and deposits read, which had a page of their own under
 * «Автоматизации» before Q33; «Новый источник» sits on the right of its head.
 */
const { t } = useI18n()
const router = useRouter()
const sources = useSources()
/** «Свои источники» are the advanced level's (automations); a vault that has some keeps them (D2). */
const areas = useAreas()
const own = useDataSources()
const ownShown = computed(() => areas.on.value.advanced || (own.data.value?.length ?? 0) > 0)
const ownUndecided = computed(() => !areas.known.value || own.isPending.value)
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
      <CryptoAddressesSection v-if="sources.cryptoModule.value" />
      <CryptoNetworksCard v-if="sources.cryptoModule.value" />
      <SettingsCard :title="t('requisitesLookup.sources.title')" data-settings-registries>
        <SettingsRow v-for="source in ['egrul', 'vies']" :key="source" fixed :label="t(`requisitesLookup.sources.${source}`)" :value="t('requisitesLookup.sources.onPress')" />
        <p class="pb-3 pt-1 text-xs text-muted-foreground">{{ t('requisitesLookup.sources.hint') }}</p>
      </SettingsCard>
    </div>
    <section v-if="ownShown" class="grid gap-3" data-settings-own-sources>
      <div class="flex items-center justify-between gap-3 px-1">
        <div class="grid min-w-0 gap-0.5">
          <h2 class="text-base font-medium">{{ t('fewerPages.sources.own') }}</h2>
          <p class="text-sm text-muted-foreground">{{ t('fewerPages.sources.ownHint') }}</p>
        </div>
        <Button size="sm" class="shrink-0" data-tour="source-new" data-source-new @click="router.push({ name: 'automation-source', params: { id: 'new' } })">
          <Plus class="size-4" />{{ t('sources.add') }}
        </Button>
      </div>
      <DataSourceList />
    </section>
    <Skeleton v-else-if="ownUndecided" class="h-40 rounded-xl" data-settings-own-sources-pending />
    <CryptoWipeCard v-if="sources.cryptoModule.value" />
  </div>
</template>
