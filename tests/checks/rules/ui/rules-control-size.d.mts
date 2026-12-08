interface UiRule {
  id: string
  vueOnly: boolean
  skip?: (file: string) => boolean
  find: (text: string) => { index: number }[]
  say: string
}

export const CONTROL_SIZE_RULES: UiRule[]
