<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, type RouteLocationRaw, useRouter } from 'vue-router'
import { Check, Plus } from 'lucide-vue-next'

import { useSandboxOpen } from '@/features/sandbox-open'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import type { HomeData } from '../model/use-home'

/**
 * Boards 398893 / 1047105: an empty Home is not empty but four steps. The hero says what it waits for; the vault
 * exists already, an account, the first operation and the limits follow, each row leads to its step. «Посмотреть на
 * примере» opens the sandbox: a demo vault to look around in, the real one closed meanwhile (spec A, 04 Home).
 */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()
const router = useRouter()
const sandbox = useSandboxOpen()

interface Step {
  key: 'vault' | 'account' | 'operation' | 'limits'
  done: boolean
  to?: RouteLocationRaw
  action?: () => void
}

const steps = computed<Step[]>(() => [
  { key: 'vault', done: true },
  { key: 'account', done: props.home.accounts.value.length > 0, to: { name: 'money-wealth' } },
  { key: 'operation', done: (props.home.recent.data.value?.total ?? 0) > 0, action: () => openQuickAdd() },
  { key: 'limits', done: (props.home.budgets.data.value ?? []).length > 0, to: { name: 'money' } },
])
const doneCount = computed(() => steps.value.filter((step) => step.done).length)
</script>

<template>
  <div class="grid items-start gap-4 lg:grid-cols-2 lg:gap-6" data-home-first-run>
    <Card flush class="grid gap-1 rounded-xl p-5">
      <p class="text-sm font-medium text-muted-foreground">{{ t('home.figures.leftToday') }}</p>
      <p class="figure">—</p>
      <p class="text-sm text-muted-foreground">{{ t('homeScreen.firstRun.heroHint') }}</p>
    </Card>
    <div class="grid gap-4 lg:gap-6">
      <Card flush class="p-4" data-tour="home-first-run">
        <p class="pb-2 font-medium">{{ t('homeScreen.firstRun.title', { done: doneCount, total: steps.length }) }}</p>
        <ul class="divide-y">
          <li v-for="step in steps" :key="step.key">
            <component
              :is="step.done ? 'div' : step.to ? RouterLink : 'button'"
              v-bind="step.done ? {} : step.to ? { to: step.to } : { type: 'button' }"
              class="flex min-h-14 w-full items-center gap-3 py-2.5 text-left"
              v-on="!step.done && step.action ? { click: step.action } : {}"
            >
              <span class="grid min-w-0 flex-1 gap-0.5">
                <span class="font-medium">{{ t(`homeScreen.firstRun.${step.key}`) }}</span>
                <span v-if="step.key !== 'vault'" class="text-sm text-muted-foreground">{{ t(`homeScreen.firstRun.${step.key}Hint`) }}</span>
              </span>
              <span
                class="grid size-5.5 shrink-0 place-items-center rounded-[5px]"
                :class="step.done ? 'bg-foreground text-background' : 'border-[1.5px] border-strong'"
                :aria-label="step.done ? t('homeScreen.firstRun.done') : undefined"
              >
                <Check v-if="step.done" class="size-3.5" stroke-width="3" aria-hidden="true" />
              </span>
            </component>
          </li>
        </ul>
      </Card>
      <Button v-if="!steps[1]?.done" size="lg" class="h-11 w-full" @click="router.push({ name: 'money-wealth' })">
        <Plus class="size-5" aria-hidden="true" />{{ t('homeScreen.firstRun.addAccount') }}
      </Button>
      <Button
        variant="outline"
        size="lg"
        class="h-11 w-full"
        :loading="sandbox.isPending.value"
        data-home-sandbox
        data-tour="home-sandbox"
        @click="sandbox.mutate()"
      >
        {{ t('homeLayout.sandbox') }}
      </Button>
      <p class="text-center text-xs text-muted-foreground">{{ t('homeLayout.sandboxHint') }}</p>
    </div>
  </div>
</template>
