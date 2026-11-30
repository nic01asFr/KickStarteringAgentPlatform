import { renderAiCatalog } from '@/lib/agent-text'
import { siteFacts } from '@/lib/site-index'

export const dynamic = 'force-static'

/**
 * AI Catalog (domain-level MCP discovery). Always valid; it lists the MCP
 * server only once a public endpoint is configured (BIGSTARTER_MCP_URL).
 */
export function GET(): Response {
  return new Response(JSON.stringify(renderAiCatalog(siteFacts, '0.4.0'), null, 2), {
    headers: { 'Content-Type': 'application/ai-catalog+json' },
  })
}
