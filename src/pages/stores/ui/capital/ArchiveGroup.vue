<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Archive, ChevronDown } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible'
import { IconBadge } from '@/shared/ui/icon-badge'
import { interactiveVariants } from '@/shared/ui/interactive'

import { capitalClassOf } from '../../lib/capital-classes'
import { useRestoreAccount } from '../../model/use-restore-account'
import AccountRow from '../AccountRow.vue'

/**
 * «Архив · N» under the classes of «Из чего состоит» (owner 07.12): the archived accounts and, apart, the archived
 * property. Closed until opened, outside every sum and share. A row opens the account's page; «Вернуть» puts it back
 * into its class. Archived sub-accounts of a live account stay on that account's page (Q132).
 */
const props = defineProps<{ accounts: StoreTreeNode[]; property: StoreTreeNode[]; currency?: string }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const restore = useRestoreAccount()

const groups = computed(() =>
  [
    { key: 'accounts', nodes: props.accounts },
    { key: 'property', nodes: props.property },
  ].filter((group) => group.nodes.length > 0),
)
const count = computed(() => props.accounts.length + props.property.length)
/** An archived account names the class it left; a property says what it is (its own line). */
const note = (node: StoreTreeNode) =>
  node.store.kind === 'property' ? undefined : t(`capitalScreen.class.${capitalClassOf(node.store)}`)
</script>

<template>
  <Collapsible v-model:open="open" data-capital-archive data-tour="capital-archive">
    <CollapsibleTrigger
      class="flex w-full items-center gap-3 px-4 py-3 text-left"
      :class="interactiveVariants({ kind: 'row' })"
      :aria-label="t('capitalScreen.archive.toggle')"
      data-capital-archive-toggle
    >
      <IconBadge :icon="Archive" size="md" />
      <span class="grid min-w-0 flex-1">
        <span class="truncate text-base font-medium">{{ t('capitalScreen.archive.title', { count }) }}</span>
        <span class="truncate text-sm text-muted-foreground">{{ t('capitalScreen.archive.hint') }}</span>
      </span>
      <ChevronDown class="size-4.5 shrink-0 text-tertiary transition-transform" :class="open && 'rotate-180'" aria-hidden="true" />
    </CollapsibleTrigger>
    <CollapsibleContent>
      <div class="border-t border-border bg-muted/30" data-capital-archive-rows>
        <section v-for="group in groups" :key="group.key" :data-capital-archive-group="group.key">
          <h4 class="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">{{ t(`capitalScreen.archive.${group.key}`) }}</h4>
          <div class="divide-y divide-border">
            <div v-for="node in group.nodes" :key="node.store.id" class="flex items-center gap-1 pr-2" data-capital-archive-row>
              <AccountRow :node="node" :currency="props.currency" :note="note(node)" muted />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="shrink-0"
                :disabled="restore.isPending.value"
                :aria-label="t('capitalScreen.archive.restoreNamed', { name: node.store.name })"
                data-capital-archive-restore
                @click="restore.mutate(node.store.id)"
              >
                {{ t('capitalScreen.archive.restore') }}
              </Button>
            </div>
          </div>
        </section>
      </div>
    </CollapsibleContent>
  </Collapsible>
</template>
