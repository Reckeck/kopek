<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Plus } from 'lucide-vue-next'
import { RouterLink, useRoute } from 'vue-router'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { useAccountAutomations, useAccountStanding } from '../model/use-account-automations'
import { useMineMenu } from '../model/use-mine-menu'
import AutomationRow from './AutomationRow.vue'
import StandingRow from './StandingRow.vue'

/**
 * «Автоматизации» of an account's page (owner Q103, 29.11): in place of a jump to the whole list, the automations of
 * this account and its sub-accounts (`accountAutomations`, the same answer as the automations page's «Счёт» filter),
 * each in the shared row; a sub-account's one carries that sub-account's name. A row opens its card over the page
 * (`?card=`, the page hosts the sheet). Empty: «Создать для этого счёта» — the wizard with this account as the source.
 * «Все автоматизации ›» opens the automations page filtered by this account.
 */
const props = defineProps<{ accountId: string }>()
const { t } = useI18n()
const route = useRoute()
const { list, rows, pending } = useAccountAutomations(toRef(() => props.accountId))
const menuOf = useMineMenu()
/** Q107: the auto interest and the utility bills of this account, read-only lines after its automations. */
const standing = useAccountStanding(toRef(() => props.accountId))
const count = computed(() => rows.value.length + standing.value.length)

const target = (item: MineItem) => ({ query: { ...route.query, card: item.id } })
const create = computed(() => ({ name: 'automations', query: { new: 'blank', store: props.accountId } }))
const all = computed(() => ({ name: 'automations', query: { account: props.accountId } }))
</script>

<template>
  <Card flush class="overflow-hidden" data-account-automations data-tour="account-automations">
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-1">
      <h3 class="truncate text-base font-medium">
        {{ t('accountAutomations.title') }}
        <span v-if="count" class="text-muted-foreground" data-account-automations-count>· {{ count }}</span>
      </h3>
      <RouterLink
        :to="all"
        class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground
          focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-account-automations-all
      >
        {{ t('accountAutomations.all') }}
        <ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <SectionState
      :loading="pending"
      :error="list.error.value"
      :empty="!count"
      :empty-title="t('accountAutomations.empty')"
      :empty-description="t('accountAutomations.emptyHint')"
      :rows="2"
      compact
      @retry="list.refetch()"
    >
      <template #empty>
        <Button as-child variant="outline" data-account-automations-create>
          <RouterLink :to="create"><Plus class="size-4" />{{ t('accountAutomations.create') }}</RouterLink>
        </Button>
      </template>
      <ul class="px-4 pb-1.5" data-account-automations-rows>
        <AutomationRow
          v-for="row in rows"
          :key="`${row.item.kind}-${row.item.id}`"
          :item="row.item"
          :via="row.via"
          :to="target(row.item)"
          :actions="menuOf(row.item)"
          :picked="route.query.card === row.item.id"
        />
        <StandingRow v-for="line in standing" :key="`${line.kind}-${line.kind === 'interest' ? line.storeId : line.propertyId}`" :line="line" />
      </ul>
      <!-- Only interest or utilities, no rule yet: the way to make one stays (the empty state is not shown then). -->
      <div v-if="!rows.length" class="px-4 pb-4">
        <Button as-child variant="outline" size="sm" data-account-automations-create>
          <RouterLink :to="create"><Plus class="size-4" />{{ t('accountAutomations.create') }}</RouterLink>
        </Button>
      </div>
    </SectionState>
  </Card>
</template>
