<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Lock } from 'lucide-vue-next'

import { copyText } from '@/shared/lib/clipboard'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/shared/ui/breadcrumb'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { SectionState } from '@/shared/ui/section-state'

import { recordPath } from '../model/json'
import type { VaultBrowser } from '../model/use-vault-browser'
import JsonNode from './JsonNode.vue'

/**
 * The picked record (or single) as a JSON tree: where it sits, the tree, and «Copy JSON» / «Copy path». The JSON is
 * what the backend sent, mask included; a secret collection says so and shows the shape only.
 */
const props = defineProps<{ browser: VaultBrowser; crumbs: boolean }>()
const { t } = useI18n()

const collection = computed(() => props.browser.collection.value)
const index = computed(() => props.browser.recordIndex.value)
const root = computed(() =>
  collection.value ? recordPath(collection.value.name, collection.value.kind === 'single' ? null : index.value) : '',
)
const key = computed(() => props.browser.rows.value.find((row) => row.index === index.value)?.key ?? `#${index.value}`)
const picked = ref('')
watch(root, () => {
  picked.value = ''
})
const value = computed(() => props.browser.recordValue.value)
const copyJson = () => copyText(JSON.stringify(value.value, null, 2), 'vaultBrowser.jsonCopied')
const copyPath = () => copyText(picked.value || root.value, 'vaultBrowser.pathCopied')
</script>

<template>
  <EmptyState
    v-if="!collection || index === null"
    compact
    :title="t('vaultBrowser.pickTitle')"
    :description="t('vaultBrowser.pickHint')"
    data-vault-record-empty
  />
  <div v-else class="grid min-w-0 gap-3" data-vault-record>
    <Breadcrumb v-if="props.crumbs" :aria-label="t('ui.breadcrumb')">
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink as-child><RouterLink :to="{ query: {} }">{{ t('vaultBrowser.crumbRoot') }}</RouterLink></BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink as-child>
            <RouterLink :to="{ query: {}, hash: `#group-${props.browser.group.value}` }">{{ t(`vaultBrowser.group.${props.browser.group.value}`) }}</RouterLink>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem class="min-w-0">
          <BreadcrumbPage v-if="collection.kind === 'single'" class="truncate font-mono">{{ collection.name }}</BreadcrumbPage>
          <BreadcrumbLink v-else as-child>
            <RouterLink :to="{ query: { c: collection.name } }" class="truncate font-mono">{{ collection.name }}</RouterLink>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <template v-if="collection.kind === 'list'">
          <BreadcrumbSeparator />
          <BreadcrumbItem class="min-w-0"><BreadcrumbPage class="truncate font-mono" data-vault-crumb-key>{{ key }}</BreadcrumbPage></BreadcrumbItem>
        </template>
      </BreadcrumbList>
    </Breadcrumb>
    <div class="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" :disabled="value === undefined" data-vault-copy-json @click="copyJson">
        {{ t('vaultBrowser.copyJson') }}
      </Button>
      <Button variant="outline" size="sm" data-vault-copy-path @click="copyPath">{{ t('vaultBrowser.copyPath') }}</Button>
      <code class="min-w-0 break-all font-mono text-xs text-muted-foreground" data-vault-path>{{ picked || root }}</code>
    </div>
    <p v-if="collection.masked" class="flex items-start gap-2 text-sm text-muted-foreground" data-vault-masked-note>
      <Lock class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ t('vaultBrowser.maskedCollection') }}
    </p>
    <SectionState
      :loading="props.browser.record.isPending.value"
      :error="props.browser.record.error.value"
      compact
      @retry="props.browser.record.refetch()"
    >
      <JsonNode
        v-if="value !== undefined"
        :key="root"
        :name="null"
        :value="value"
        :path="root"
        :depth="0"
        :picked="picked"
        data-vault-json
        @pick="(path: string) => (picked = path)"
      />
    </SectionState>
  </div>
</template>
