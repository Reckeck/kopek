<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'

import { SEARCH_CAP } from '../model/use-vault-browser'
import type { VaultBrowser } from '../model/use-vault-browser'

/** What «in all collections» found, one collection after another, at most `SEARCH_CAP` records. */
const props = defineProps<{ browser: VaultBrowser }>()
const { t } = useI18n()
</script>

<template>
  <SectionState
    :loading="props.browser.searching.value && props.browser.hits.value.length === 0"
    :error="props.browser.searchError.value"
    :empty="!props.browser.searching.value && props.browser.hits.value.length === 0"
    :empty-title="t('vaultBrowser.noMatches')"
    compact
  >
    <ul class="grid min-w-0">
      <li v-for="hit in props.browser.hits.value" :key="`${hit.collection}:${hit.row.index}`" class="min-w-0">
        <Button
          variant="row"
          size="block"
          class="w-full min-w-0"
          data-vault-hit
          data-tree-row
          @click="props.browser.openRecord(hit.collection, hit.row.index)"
        >
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-sm">{{ hit.row.label }}</span>
            <span class="truncate font-mono text-xs text-muted-foreground">{{ hit.collection }}[{{ hit.row.index }}]</span>
          </span>
        </Button>
      </li>
    </ul>
    <p v-if="props.browser.hits.value.length >= SEARCH_CAP" class="pt-2 text-xs text-muted-foreground" data-vault-hits-cap>
      {{ t('vaultBrowser.searchCap', { count: SEARCH_CAP }) }}
    </p>
  </SectionState>
</template>
