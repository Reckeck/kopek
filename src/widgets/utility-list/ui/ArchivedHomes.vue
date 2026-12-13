<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Archive } from 'lucide-vue-next'

import { Interactive } from '@/shared/ui/interactive'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «В архиве» of «Коммунальные» (owner 13.12): archived properties that still have rent or utility items. Their items
 * are switched off with them and bill nothing, so the page never claims there are none; a tap opens the property,
 * where «Вернуть из архива» brings them back.
 */
const props = defineProps<{ homes: { store: Store; items: number }[] }>()
const { t } = useI18n()
</script>

<template>
  <section class="grid" data-utilities-archived>
    <h2 class="pb-1 text-sm font-medium text-muted-foreground">{{ t('utilitiesScreen.archived.title') }}</h2>
    <p class="pb-2 text-sm text-muted-foreground">{{ t('utilitiesScreen.archived.text') }}</p>
    <div class="divide-y divide-border">
      <Interactive v-for="home in props.homes" :key="home.store.id" as-child kind="row">
        <RouterLink :to="{ name: 'wallet', params: { id: home.store.id } }" data-utilities-archived-home>
          <ListRow
            :icon="Archive"
            :title="home.store.name"
            :subtitle="t('utilitiesScreen.archived.items', { count: home.items })"
          />
        </RouterLink>
      </Interactive>
    </div>
  </section>
</template>
