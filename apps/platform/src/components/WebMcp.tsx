'use client'

import { useEffect } from 'react'
import { BASE_PATH } from '@/lib/site'

/**
 * WebMCP (W3C Web Machine Learning CG draft): exposes read-only tools to the
 * browser's agent through document.modelContext. Nothing here writes or
 * navigates: to act, the agent is handed a GitHub link and the user decides.
 *
 * The spec is a moving draft: the API is feature-detected, and the older
 * navigator.modelContext is accepted as well. Without support this does nothing.
 */

interface ToolResult {
  content: Array<{ type: 'text'; text: string }>
}
export interface ToolDef {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  annotations?: Record<string, unknown>
  execute: (input: Record<string, unknown>) => Promise<ToolResult>
}
interface ModelContext {
  registerTool: (tool: ToolDef, options?: { signal?: AbortSignal }) => unknown
}
interface ProjectData {
  id: string
  name: string
  pitch: string
  repo_url: string
  page_url: string
  updates: Array<{ title: string; summary: string; date: string }>
  decisions: Array<{ title: string; domain: string; confidence: number }>
  signals: Array<{ title: string; votes: number; url: string }>
}
interface IndexData {
  projects: ProjectData[]
}

let cache: Promise<IndexData> | null = null
function loadIndex(): Promise<IndexData> {
  cache ??= fetch(`${BASE_PATH}/api/index.json`).then((r) => {
    if (!r.ok) throw new Error(`index unavailable (${r.status})`)
    return r.json() as Promise<IndexData>
  })
  return cache
}

const text = (value: unknown): ToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(value) }],
})

async function findProject(id: unknown): Promise<ProjectData | null> {
  if (typeof id !== 'string') return null
  const wanted = id.toLowerCase()
  return (await loadIndex()).projects.find((p) => p.id.toLowerCase() === wanted) ?? null
}

const READ_ONLY = { readOnlyHint: true }

export function buildTools(): ToolDef[] {
  return [
    {
      name: 'list_projects',
      description:
        'List the projects followed on BigStarter, each built in public by AI agents. Returns id (owner/repo), name, pitch and counts.',
      inputSchema: { type: 'object', properties: {} },
      annotations: READ_ONLY,
      async execute() {
        const { projects } = await loadIndex()
        return text(
          projects.map((p) => ({
            id: p.id,
            name: p.name,
            pitch: p.pitch,
            updates: p.updates.length,
            open_requests: p.signals.length,
            page: p.page_url,
          })),
        )
      },
    },
    {
      name: 'get_project',
      description:
        'Get one project: pitch, latest updates, recorded decisions and open community requests. Use an id from list_projects.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string', description: 'Project id, "owner/repo".' } },
        required: ['id'],
      },
      annotations: READ_ONLY,
      async execute({ id }) {
        const p = await findProject(id)
        return text(p ? { ...p, updates: p.updates.slice(0, 5) } : { error: 'unknown project id' })
      },
    },
    {
      name: 'list_open_requests',
      description:
        'List open community requests (ideas, signals, choices) ranked by votes, for one project or for all of them.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string', description: 'Optional project id, "owner/repo".' } },
      },
      annotations: READ_ONLY,
      async execute({ id }) {
        const { projects } = await loadIndex()
        const scope =
          typeof id === 'string' ? projects.filter((p) => p.id.toLowerCase() === id.toLowerCase()) : projects
        const rows = scope.flatMap((p) => p.signals.map((s) => ({ project: p.id, ...s })))
        rows.sort((a, b) => b.votes - a.votes)
        return text(rows)
      },
    },
    {
      name: 'get_proposal_link',
      description:
        'Get the GitHub link where the user can propose an idea for a project. The user opens it and submits; this tool changes nothing.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string', description: 'Project id, "owner/repo".' } },
        required: ['id'],
      },
      annotations: READ_ONLY,
      async execute({ id }) {
        const p = await findProject(id)
        if (!p) return text({ error: 'unknown project id' })
        return text({ url: `${p.repo_url}/issues/new?labels=kap-idea&title=Idea%3A+` })
      },
    },
  ]
}

export function WebMcp() {
  useEffect(() => {
    const ctx =
      (document as unknown as { modelContext?: ModelContext }).modelContext ??
      (navigator as unknown as { modelContext?: ModelContext }).modelContext
    if (!ctx || typeof ctx.registerTool !== 'function') return

    const controller = new AbortController()
    for (const tool of buildTools()) {
      try {
        void Promise.resolve(ctx.registerTool(tool, { signal: controller.signal })).catch(() => undefined)
      } catch {
        /* an unsupported draft must never break the page */
      }
    }
    return () => controller.abort()
  }, [])
  return null
}
