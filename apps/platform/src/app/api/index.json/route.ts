import { getSiteIndex } from '@/lib/site-index'

export const dynamic = 'force-static'

export async function GET(): Promise<Response> {
  return Response.json(await getSiteIndex())
}
