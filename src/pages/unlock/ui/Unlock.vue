<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { useSandboxOpen } from '@/features/sandbox-open'
import { VaultCreateDialog } from '@/features/vault-create'
import { ShowQr } from '@/features/pair-qr'
import { ReceiveVaultDialog } from '@/features/vault-transfer'
import { useOpenReceivedVault, VaultUnlockDialog } from '@/features/vault-unlock'
import { useVaultStore } from '@/shared/store/vault'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { RecentVaults } from '@/widgets/recent-vaults'
import { Scroller } from '@/shared/ui/scroller'

/**
 * The way in (mockup page 12). A first run (nothing opened here yet) is the welcome — «Тихая бухгалтерия», create,
 * «У меня уже есть», the example (boards 394501, 1037291). Otherwise the last vault with its password (394375,
 * 394690) and the links under it: another vault, a new one, the sandbox (a phone keeps only «Другое хранилище»;
 * the other two are in its sheet). The app shell is not mounted on this public route.
 */
const { t } = useI18n()
const vault = useVaultStore()
const sandbox = useSandboxOpen()
const createOpen = ref(false)
const fileOpen = ref(false)
const listOpen = ref(false)
const receiveOpen = ref(false)
/** The vault that just arrived from another device and waits for its password (or for the base currency). */
const receivedPath = ref<string | null>(null)
const receivedOpen = ref(false)
const route = useRoute()
const { openIfPlain } = useOpenReceivedVault()

/** A plain vault opens at once; one with a password is left to the unlock sheet, nothing is typed twice. */
async function onReceived(path: string) {
  if (await openIfPlain(path)) return
  receivedPath.value = path
  receivedOpen.value = true
}
/** Switched to from the settings: the open vault was locked and the received one waits here. */
onMounted(() => {
  const received = route.query.received
  if (typeof received === 'string' && received) void onReceived(received)
})
/** A first run: the list came back empty, i.e. nothing was opened here yet, so the page welcomes instead of asking for a password. */
const firstRun = computed(() => vault.recentsLoaded && vault.recents.length === 0)
const ready = computed(() => vault.recentsLoaded || Boolean(vault.recentsError))
</script>

<template>
  <Scroller :fade="false" class="flex h-full flex-col bg-background px-6 pt-safe pb-safe">
    <main
      v-if="firstRun"
      class="mx-auto flex w-full max-w-sm flex-1 flex-col pt-[20dvh] pb-6 md:max-w-105 md:justify-center md:pt-6"
      data-unlock-welcome
    >
      <div class="grid gap-3">
        <h1 class="text-hero font-medium text-balance md:text-display" data-unlock-title>{{ t('unlockScreen.welcomeTitle') }}</h1>
        <p class="text-sm text-muted-foreground">{{ t('unlockScreen.welcomeHint') }}</p>
      </div>
      <div class="mt-auto grid gap-3 pt-8 md:mt-4 md:pt-0">
        <Button size="lg" class="w-full" data-unlock-create @click="createOpen = true">{{ t('unlockScreen.welcomeCreate') }}</Button>
        <Button variant="outline" size="lg" class="w-full bg-card" data-recents-other @click="fileOpen = true">
          {{ t('unlockScreen.welcomeHave') }}
        </Button>
        <Button variant="outline" size="lg" class="w-full" data-tour="unlock-receive" data-unlock-receive @click="receiveOpen = true">
          {{ t('transfer.receive.cardButton') }}
        </Button>
        <Button variant="outline" size="lg" class="w-full" data-tour="unlock-sandbox" data-sandbox-open :loading="sandbox.isPending.value" @click="sandbox.mutate()">
          {{ t('unlockScreen.welcomeExample') }}
        </Button>
      </div>
    </main>

    <main v-else class="mx-auto flex w-full max-w-sm flex-1 flex-col items-center pt-24 pb-6 md:max-w-105 md:justify-center md:pt-6">
      <div v-if="!ready" class="grid w-full justify-items-center gap-4" data-unlock-skeleton>
        <Skeleton class="size-12 rounded-full md:size-16" />
        <Skeleton class="h-7 w-1/2" />
        <Skeleton class="h-5 w-2/3" />
      </div>
      <div v-show="ready" class="contents">
        <RecentVaults v-model:list-open="listOpen">
          <template #sheet>
            <div class="grid gap-1 border-t border-border pt-2">
              <Button variant="ghost" class="min-h-10 justify-start" data-unlock-sheet-create @click="listOpen = false; createOpen = true">{{ t('unlockScreen.create') }}</Button>
              <Button variant="ghost" class="min-h-10 justify-start" data-unlock-sheet-receive @click="listOpen = false; receiveOpen = true">
                {{ t('transfer.receive.cardButton') }}
              </Button>
              <Button variant="ghost" class="min-h-10 justify-start" :loading="sandbox.isPending.value" @click="sandbox.mutate()">
                {{ t('unlockScreen.sandbox') }}
              </Button>
            </div>
          </template>
        </RecentVaults>
      </div>
      <nav v-show="ready" class="mt-auto flex flex-wrap justify-center gap-x-2 pt-6 md:mt-4 md:pt-2" data-unlock-links>
        <Button variant="ghost" data-unlock-other @click="listOpen = true">{{ t('unlockScreen.other') }}</Button>
        <Button variant="ghost" class="max-md:hidden" data-unlock-create @click="createOpen = true">{{ t('unlockScreen.create') }}</Button>
        <Button variant="ghost" class="max-md:hidden" data-tour="unlock-receive" data-unlock-receive @click="receiveOpen = true">
          {{ t('transfer.receive.cardButton') }}
        </Button>
        <Button
          variant="ghost"
          class="max-md:hidden"
          data-tour="unlock-sandbox"
          data-sandbox-open
          :loading="sandbox.isPending.value"
          @click="sandbox.mutate()"
        >
          {{ t('unlockScreen.sandbox') }}
        </Button>
      </nav>
    </main>
    <VaultCreateDialog v-model:open="createOpen" />
    <VaultUnlockDialog v-model:open="fileOpen" :path="null" />
    <ReceiveVaultDialog v-model:open="receiveOpen" @received="onReceived">
      <template #qr><ShowQr purpose="transfer" embedded /></template>
    </ReceiveVaultDialog>
    <VaultUnlockDialog v-if="receivedPath" v-model:open="receivedOpen" :path="receivedPath" />
  </Scroller>
</template>
