import { renderRobots } from '@/lib/agent-text'
import { siteFacts } from '@/lib/site-index'

export const dynamic = 'force-static'

export function GET(): Response {
  return new Response(renderRobots(siteFacts), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
