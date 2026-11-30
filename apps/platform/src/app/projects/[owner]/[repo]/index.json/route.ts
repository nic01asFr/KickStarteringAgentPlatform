import { getIndexProject, getSiteIndex } from '@/lib/site-index'

export const dynamic = 'force-static'

export async function generateStaticParams(): Promise<Array<{ owner: string; repo: string }>> {
  return (await getSiteIndex()).projects.map((p) => ({ owner: p.owner, repo: p.repo }))
}

export async function GET(_req: Request, ctx: { params: Promise<{ owner: string; repo: string }> }): Promise<Response> {
  const { owner, repo } = await ctx.params
  const project = await getIndexProject(owner, repo)
  if (!project) return Response.json({ error: 'not found' }, { status: 404 })
  return Response.json(project)
}
