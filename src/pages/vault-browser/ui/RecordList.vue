<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Lock } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'

import type { VaultBrowser } from '../model/use-vault-browser'

/** The records of the picked collection: a label and the key under it; the next page by «Show more». */
const props = defineProps<{ browser: VaultBrowser }>()
const { t } = useI18n()
</script>

<template>
  <SectionState
    :loading="props.browser.records.isPending.value"
    :error="props.browser.records.error.value"
    :empty="props.browser.rows.value.length === 0"
    :empty-title="props.browser.recordQuery.value ? t('vaultBrowser.noMatches') : t('vaultBrowser.noRecords')"
    compact
    :rows="4"
    @retry="props.browser.records.refetch()"
  >
    <ul class="grid min-w-0" data-vault-record-rows>
      <li v-for="row in props.browser.rows.value" :key="row.index" class="min-w-0">
        <Button
          variant="row"
          size="block"
          :class="cn('w-full min-w-0 gap-2', props.browser.recordIndex.value === row.index && 'bg-selected')"
          :aria-current="props.browser.recordIndex.value === row.index ? 'true' : undefined"
          data-vault-record-row
          data-tree-row
          @click="props.browser.openRecord(props.browser.collectionName.value ?? '', row.index)"
        >
          <Lock v-if="row.masked" class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-sm">{{ row.label }}</span>
            <span v-if="!row.masked && row.key !== row.label" class="truncate font-mono text-xs text-muted-foreground">{{ row.key }}</span>
          </span>
        </Button>
      </li>
    </ul>
    <div v-if="props.browser.records.hasNextPage.value" class="pt-2">
      <Button
        variant="outline"
        size="sm"
        :loading="props.browser.records.isFetchingNextPage.value"
        data-vault-records-more
        @click="props.browser.records.fetchNextPage()"
      >
        {{ t('vaultBrowser.loadMore', { shown: props.browser.rows.value.length, total: props.browser.total.value }) }}
      </Button>
    </div>
  </SectionState>
</template>
