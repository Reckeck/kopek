<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock } from 'lucide-vue-next'

import { formatDateTime } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import type { BadgeVariant } from '@/shared/ui/badge'

import { formatBytes } from '../model/json'

/** The facts of the vault file: size, header (no salt, no nonce), payload, lease, and the files next to it by name. */
const props = defineProps<{ overview: DevVaultOverview }>()
const { t } = useI18n()

const LEASE_VARIANT: Record<string, BadgeVariant> = { free: 'success', held: 'warning', expired: 'destructive', unreadable: 'neutral' }
const file = computed(() => props.overview.file)
const header = computed(() => file.value.header)
const facts = computed(() => {
  const head = header.value
  return [
    { id: 'size', label: t('vaultBrowser.file.size'), value: formatBytes(file.value.size_bytes) },
    { id: 'modified', label: t('vaultBrowser.file.modified'), value: formatDateTime(file.value.modified_at) || '—' },
    { id: 'container', label: t('vaultBrowser.file.container'), value: head ? `v${head.container_version} · ${head.header_len} B` : '—' },
    {
      id: 'format',
      label: t('vaultBrowser.file.format'),
      value: head ? `${head.payload_format} · v${props.overview.payload_version}` : `v${props.overview.payload_version}`,
    },
    {
      id: 'kdf',
      label: t('vaultBrowser.file.kdf'),
      value: !head
        ? '—'
        : head.plain
          ? t('vaultBrowser.file.plain')
          : `${head.kdf} · ${formatBytes(head.kdf_mem_kib * 1024)} · t=${head.kdf_iters} · p=${head.kdf_par}`,
    },
    { id: 'doc', label: t('vaultBrowser.file.docId'), value: props.overview.doc_id },
    { id: 'created', label: t('vaultBrowser.file.created'), value: formatDateTime(props.overview.created_at) || '—' },
  ]
})
</script>

<template>
  <div class="grid min-w-0 gap-4 lg:grid-cols-2" data-vault-file-facts>
    <dl class="grid min-w-0 content-start gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
      <template v-for="fact in facts" :key="fact.id">
        <dt class="text-muted-foreground">{{ fact.label }}</dt>
        <dd class="min-w-0 break-all font-mono text-xs sm:text-right sm:text-sm" :data-vault-fact="fact.id">{{ fact.value }}</dd>
      </template>
      <dt class="text-muted-foreground">{{ t('vaultBrowser.file.lease') }}</dt>
      <dd class="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end" data-vault-fact="lease">
        <Badge :variant="LEASE_VARIANT[file.lease.state] ?? 'neutral'" :data-vault-lease="file.lease.state">
          {{ t(`vaultBrowser.lease.${file.lease.state}`) }}
        </Badge>
        <span v-if="file.lease.state !== 'unreadable'" class="font-mono text-xs text-muted-foreground">
          {{ t('vaultBrowser.file.leaseGen', { gen: file.lease.lease_gen }) }}
        </span>
      </dd>
    </dl>
    <div class="grid min-w-0 content-start gap-1.5">
      <h3 class="text-sm text-muted-foreground">{{ t('vaultBrowser.file.sideFiles') }}</h3>
      <p v-if="file.side_files.length === 0" class="text-sm text-muted-foreground">{{ t('vaultBrowser.file.noSideFiles') }}</p>
      <ul v-else class="grid min-w-0 gap-1 text-sm">
        <li
          v-for="side in file.side_files"
          :key="side.name"
          class="flex min-w-0 flex-wrap items-baseline gap-x-2"
          :data-vault-side-file="side.kind"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <Lock v-if="side.kind === 'secrets'" class="size-3.5 shrink-0 self-center text-muted-foreground" aria-hidden="true" />
            <span class="break-all font-mono text-xs">{{ side.name }}</span>
          </span>
          <span class="text-xs tabular-nums text-muted-foreground">{{ t(`vaultBrowser.side.${side.kind}`) }} · {{ formatBytes(side.size_bytes) }}</span>
          <span v-if="side.kind === 'secrets'" class="text-xs text-muted-foreground" data-vault-secrets-note>{{ t('vaultBrowser.file.secretsNote') }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>
