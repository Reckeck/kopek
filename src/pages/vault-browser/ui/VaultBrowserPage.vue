<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { ArrowLeft } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EmptyState } from '@/shared/ui/empty-state'
import { PickerSearch } from '@/shared/ui/picker-search'
import { Scroller } from '@/shared/ui/scroller'
import { SectionState } from '@/shared/ui/section-state'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useVaultBrowser } from '../model/use-vault-browser'
import FileCard from './FileCard.vue'
import RecordList from './RecordList.vue'
import RecordView from './RecordView.vue'
import SearchHits from './SearchHits.vue'
import VaultTree from './VaultTree.vue'

/**
 * The developer vault browser (development builds only; spec kopek.vault-browser): the file card, the tree of groups,
 * collections and records, and the picked record as JSON. Read-only; every value arrives masked from the backend.
 * A desktop is a split (tree | record); a phone is a stack (collections → records → record), one screen at a time,
 * its level in the URL so that «Back» pops one.
 */
const { t } = useI18n()
const phone = useIsPhone()
const browser = useVaultBrowser()
const searchBox = useTemplateRef<HTMLElement>('searchBox')

const stage = computed(() => browser.stage.value)
/** A phone shows the list part on the first two levels and the record on the third. */
const showLists = computed(() => !phone.value || stage.value !== 'record')
const showRecord = computed(() => !phone.value || stage.value === 'record')
const everywhereOn = computed(() => browser.everywhere.value && browser.recordQuery.value !== null)
const title = computed(() => {
  if (stage.value === 'collections') return ''
  const name = browser.collectionName.value ?? ''
  return stage.value === 'record' && browser.collection.value?.kind === 'list' ? `${name}[${browser.recordIndex.value}]` : name
})

/** `/` puts the caret into the search, unless a field already has it. */
useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  const target = event.target as HTMLElement
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
  if (target.closest('input, textarea, [contenteditable]')) return
  const input = searchBox.value?.querySelector('input')
  if (!input) return
  event.preventDefault()
  input.focus()
})
</script>

<template>
  <div class="grid min-w-0 gap-4 lg:gap-6" data-vault-browser :data-vault-stage="stage">
    <EmptyState
      v-if="browser.block.value"
      :title="t(`vaultBrowser.block.${browser.block.value}.title`)"
      :description="t(`vaultBrowser.block.${browser.block.value}.hint`)"
      :data-vault-block="browser.block.value"
    />
    <SectionState
      v-else
      :loading="browser.overview.isPending.value"
      :error="browser.overview.error.value"
      skeleton="report"
      @retry="browser.overview.refetch()"
    >
      <template v-if="browser.overview.data.value">
        <FileCard
          v-if="!phone || stage === 'collections'"
          :overview="browser.overview.data.value"
          :compact="phone"
          :refreshing="browser.overview.isRefetching.value"
          @refresh="browser.refresh()"
        />
        <div v-if="phone && stage !== 'collections'" class="flex min-w-0 items-center gap-2" data-vault-stack-head>
          <Button variant="outline" size="sm" data-vault-back @click="browser.back()"><ArrowLeft />{{ t('vaultBrowser.back') }}</Button>
          <h2 class="min-w-0 truncate font-mono text-sm" data-vault-stack-title>{{ title }}</h2>
        </div>
        <div class="grid min-w-0 items-stretch gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-6">
          <Card v-if="showLists" class="grid min-w-0 content-start gap-3" data-vault-lists>
            <div ref="searchBox" class="grid min-w-0 gap-2">
              <PickerSearch v-model="browser.search.value" :label="t('vaultBrowser.search')" data-vault-search />
              <SwitchRow
                id="vault-browser-everywhere"
                v-model="browser.everywhere.value"
                plain
                :label="t('vaultBrowser.everywhere')"
                :hint="t('vaultBrowser.everywhereHint')"
              />
            </div>
            <Scroller class="min-w-0 md:max-h-[70dvh]" data-vault-lists-scroll>
              <SearchHits v-if="everywhereOn" :browser="browser" />
              <RecordList v-else-if="phone && stage === 'records'" :browser="browser" />
              <VaultTree v-else :browser="browser" :nested="!phone">
                <template #records><RecordList :browser="browser" /></template>
              </VaultTree>
            </Scroller>
          </Card>
          <Card v-if="showRecord" class="min-w-0" data-vault-record-card>
            <RecordView :browser="browser" :crumbs="!phone" />
          </Card>
        </div>
      </template>
    </SectionState>
  </div>
</template>
