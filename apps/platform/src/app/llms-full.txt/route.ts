import { renderLlmsFull } from '@/lib/agent-text'
import { getSiteIndex, siteFacts } from '@/lib/site-index'

export const dynamic = 'force-static'

export async function GET(): Promise<Response> {
  return new Response(renderLlmsFull(await getSiteIndex(), siteFacts), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
