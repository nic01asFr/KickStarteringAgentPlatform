/**
 * Site-wide constants. Everything that depends on where the platform is
 * hosted comes from here so a move (custom domain, user site) is one env var.
 */

export const SITE_NAME = 'BigStarter'
export const SITE_ORIGIN = process.env['NEXT_PUBLIC_SITE_ORIGIN'] ?? 'https://nic01asfr.github.io'
export const BASE_PATH = process.env['NEXT_PUBLIC_BASE_PATH'] ?? '/KickStarteringAgentPlatform'
export const SITE_URL = `${SITE_ORIGIN}${BASE_PATH}`
export const REPO_URL = 'https://github.com/nic01asFr/KickStarteringAgentPlatform'

/** Public Streamable HTTP MCP endpoint, when one is deployed. Enables the Server Card. */
export const MCP_URL = process.env['BIGSTARTER_MCP_URL'] ?? null

/**
 * Whether crawlers may train on the content. Off by default: project pages
 * mirror other people's repositories, so granting training rights is not ours
 * to give. Set BIGSTARTER_AI_TRAIN=yes to change it.
 */
export const AI_TRAIN = process.env['BIGSTARTER_AI_TRAIN'] === 'yes'

/** Absolute URL of a site path ("/llms.txt" -> "https://host/base/llms.txt"). */
export function abs(path: string): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}
