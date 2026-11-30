import { renderSitemap } from '@/lib/agent-text'
import { getSiteIndex, siteFacts } from '@/lib/site-index'

export const dynamic = 'force-static'

export async function GET(): Promise<Response> {
  return new Response(renderSitemap(await getSiteIndex(), siteFacts), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  })
}
