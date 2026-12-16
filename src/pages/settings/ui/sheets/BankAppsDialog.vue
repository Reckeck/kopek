<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { Smartphone } from 'lucide-vue-next'

import { call } from '@/shared/api/ipc'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { interactiveVariants } from '@/shared/ui/interactive'
import { ListRow } from '@/shared/ui/list-row'
import { PickerSearch } from '@/shared/ui/picker-search'
import { SectionState } from '@/shared/ui/section-state'

/** The apps of the phone to read notifications of: those with one on the screen now come first. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ added: string[] }>()
const emit = defineEmits<{ pick: [app: BankApp] }>()
const { t } = useI18n()
const query = useQuery({ queryKey: ['bank-apps'], queryFn: () => call<BankApp[]>('list_bank_apps'), enabled: open, staleTime: 0 })
const search = ref('')
watch(open, () => {
  search.value = ''
})
const apps = computed(() => {
  const words = search.value.trim().toLowerCase()
  return (query.data.value ?? [])
    .filter((app) => !props.added.includes(app.package) && app.name.toLowerCase().includes(words))
    .sort((left, right) => Number(right.notifies) - Number(left.notifies) || left.name.localeCompare(right.name))
})
</script>

<template>
  <Dialog v-model:open="open" overlay="bank-apps" plain :title="t('bankRule.apps.title')" :description="t('bankRule.apps.body')">
    <div class="grid gap-2" data-bank-apps>
      <PickerSearch v-model="search" :label="t('bankRule.apps.search')" />
      <SectionState
        :loading="query.isPending.value"
        :error="query.error.value"
        :empty="apps.length === 0"
        :empty-title="t('bankRule.apps.none')"
        :rows="5"
        @retry="query.refetch()"
      >
        <ul class="divide-y divide-border">
          <li v-for="app in apps" :key="app.package">
            <Button
              variant="row"
              :class="[interactiveVariants({ kind: 'row', bleed: true }), 'block h-auto w-full rounded-none py-0 text-left font-normal']"
              :data-bank-app="app.package"
              @click="emit('pick', app)"
            >
              <ListRow :icon="Smartphone" :title="app.name" :subtitle="app.notifies ? t('bankRule.apps.notifies') : undefined" />
            </Button>
          </li>
        </ul>
      </SectionState>
    </div>
  </Dialog>
</template>
