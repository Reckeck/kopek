<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Plus } from 'lucide-vue-next'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

import { useAutomationsManager } from '../model/use-account-automations'
import { pickerQuery } from '../model/use-automation-editor'
import AutomationGroups from './AutomationGroups.vue'

/**
 * «Автоматизации» of an account's page (owner Q103, Q128): the automations manager's own list in compact form —
 * the automations of this account and its sub-accounts by group, «Что делает приложение» last (the same answer as the
 * automations page's «Счёт» chip). A row opens the goal editor on this page (`?edit=&kind=`, the page hosts
 * `AutomationEditorHost`); «+ Автоматизация» opens the goal picker here with this account set. «Все автоматизации ›»
 * opens the automations page filtered by it. Creating and the automations page are the advanced level's: at the simple
 * level the card shows only the automations the account already has, none — no card (D2).
 */
const props = defineProps<{ accountId: string }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { view, pending } = useAutomationsManager(toRef(() => props.accountId))
const areas = useAreas()
const advanced = computed(() => areas.on.value.advanced)
/** The simple level cannot tell yet whether the card stays: a skeleton of its height holds the place (rule 17). */
const undecided = computed(() => !areas.known.value || pending.value)
const all = computed(() => ({ name: 'automations', query: { account: props.accountId } }))
const create = () => void router.replace({ query: { ...route.query, ...pickerQuery() } })
</script>

<template>
  <Card v-if="advanced || view.count" flush class="overflow-hidden" data-account-automations data-tour="account-automations">
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-1">
      <h3 class="truncate text-base font-medium">
        {{ t('accountAutomations.title') }}
        <span v-if="view.count" class="text-muted-foreground" data-account-automations-count>· {{ view.count }}</span>
      </h3>
      <RouterLink
        v-if="advanced"
        :to="all"
        class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground
          focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-account-automations-all
      >
        {{ t('accountAutomations.all') }}
        <ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <AutomationGroups :account="props.accountId" compact>
      <template v-if="advanced" #empty>
        <Button variant="outline" data-account-automations-create @click="create">
          <Plus class="size-4" />{{ t('accountAutomations.create') }}
        </Button>
      </template>
    </AutomationGroups>
    <div v-if="advanced && view.count" class="px-4 pb-4">
      <Button variant="outline" size="sm" data-account-automations-create data-tour="account-automations-create" @click="create">
        <Plus class="size-4" />{{ t('automationsManager.create') }}
      </Button>
    </div>
  </Card>
  <Skeleton v-else-if="undecided" class="h-28 rounded-xl" data-account-automations-pending />
</template>
