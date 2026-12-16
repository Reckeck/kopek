/** The command the owner runs where the agent lives; the name the agent will be known by. */
export const PAIR_COMMAND = 'kopek-cli pair --name "Помощник"'

/** The MCP server an assistant starts by itself, once paired. */
export const MCP_COMMAND = 'kopek-cli mcp'

/** «314159» → «314 159»: six digits read in two groups. */
export function groupCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code
}
