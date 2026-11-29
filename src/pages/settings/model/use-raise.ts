import { computed, ref } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { SECURITY_STATE_QUERY_KEY } from '@/shared/api/security-state'
import { useBackendEvent } from '@/shared/api/use-backend-event'

import { RAISE_STAGES } from '../lib/raise'

/** The move to level 3 (board 395024): the passwords, then the backend's stages one by one. */
export function useRaise() {
  const queryClient = useQueryClient()
  const stage = ref<RaiseStage | null>(null)
  useBackendEvent<RaiseProgress>('security-raise-progress', (progress) => {
    stage.value = progress.stage
  })

  const run = useMutation({
    mutationFn: (input: { current: string; next: string }) =>
      call<RaiseToCryptoReport>('raise_to_crypto_level', {
        input: {
          current_password: input.current,
          new_password: input.next,
          backup_path: '',
        } satisfies RaiseToCryptoInput,
      }),
    onMutate: () => {
      stage.value = null
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [SECURITY_STATE_QUERY_KEY] }),
    meta: { success: 'settingsScreen.raise.finished', error: 'settingsScreen.raise.failed' },
  })

  /** How far the run is, 0-100, for the bar under the stage that runs. */
  const percent = computed(() => {
    if (run.isSuccess.value) return 100
    const index = stage.value ? RAISE_STAGES.indexOf(stage.value) : -1
    return Math.round(((index + 0.5) / RAISE_STAGES.length) * 100)
  })

  return { stage, run, percent }
}
