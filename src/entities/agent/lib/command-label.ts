type Translate = (key: string, params?: Record<string, unknown>) => string
type Has = (key: string) => boolean

/** A command in plain words when the locale has it (`agentCommand.<name>`), else its name as the table has it. */
export function commandLabel(command: string, t: Translate, te: Has): string {
  const key = `agentCommand.${command}`
  return te(key) ? t(key) : command
}

/** An area in plain words (`agentArea.<key>`), else as the backend named it. */
export function areaLabel(area: string, t: Translate, te: Has): string {
  const key = `agentArea.${area.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()}`
  return te(key) ? t(key) : area
}
