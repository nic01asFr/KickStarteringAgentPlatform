'use client'

import { useEffect, useState } from 'react'
import { STATUS_TEXT, TYPE_LABEL, proposalUrl, toRequests } from '@/lib/feedback'
import type { CommunityRequest, RawIssue } from '@/lib/feedback'

/**
 * Community requests with live vote counts.
 *
 * Nothing to host and no account to link: the page reads api.github.com (open
 * to browsers) and a vote is a +1 reaction on the GitHub issue, which the link
 * opens. If the read fails (the anonymous limit is 60 an hour per visitor) the
 * counts from the last build stay on screen.
 */

const TTL_MS = 5 * 60 * 1000

async function loadLive(owner: string, repo: string): Promise<CommunityRequest[] | null> {
  const key = `bigstarter:requests:${owner}/${repo}`
  try {
    const cached = sessionStorage.getItem(key)
    if (cached) {
      const { at, items } = JSON.parse(cached) as { at: number; items: CommunityRequest[] }
      if (Date.now() - at < TTL_MS) return items
    }
  } catch {
    /* storage unavailable: carry on */
  }
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues?state=open&per_page=100`, {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!res.ok) return null
    const items = toRequests((await res.json()) as RawIssue[])
    try {
      sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), items }))
    } catch {
      /* ignore */
    }
    return items
  } catch {
    return null
  }
}

export function CommunityRequests({ owner, repo, initial }: { owner: string; repo: string; initial: CommunityRequest[] }) {
  const [items, setItems] = useState(initial)
  const [live, setLive] = useState(false)

  useEffect(() => {
    let cancelled = false
    void loadLive(owner, repo).then((fresh) => {
      if (cancelled || !fresh) return
      setItems(fresh)
      setLive(true)
    })
    return () => {
      cancelled = true
    }
  }, [owner, repo])

  return (
    <section className="mb-10" aria-labelledby="community-requests">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="community-requests" className="text-lg font-semibold text-gray-200">
          Community requests
          <span className="ml-2 text-xs font-normal text-gray-500">
            {items.length} open{live ? ' · live' : ''}
          </span>
        </h2>
        <a
          href={proposalUrl(owner, repo)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-indigo-400 hover:text-indigo-300"
        >
          Propose an idea
        </a>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-700 px-4 py-6 text-center text-sm text-gray-500">
          No request yet. Be the first to propose one.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((r) => (
            <li
              key={r.number}
              className="flex items-center justify-between gap-4 rounded-lg border border-gray-700 bg-gray-900 px-4 py-3"
            >
              <span className="min-w-0">
                <span className="mr-2 rounded-full border border-gray-700 px-2 py-0.5 text-xs text-gray-400">
                  {TYPE_LABEL[r.type]}
                </span>
                {r.status !== 'open' && (
                  <span className="mr-2 rounded-full border border-indigo-500/40 px-2 py-0.5 text-xs text-indigo-300">
                    {STATUS_TEXT[r.status]}
                    {r.assignees.length > 0 && ` · ${r.assignees.map((a) => '@' + a).join(', ')}`}
                  </span>
                )}
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-gray-200 hover:text-indigo-300"
                >
                  {r.title}
                </a>
              </span>
              <a
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${r.votes} votes. Open the issue on GitHub to vote with a +1 reaction`}
                className="flex shrink-0 items-center gap-1 rounded-full border border-indigo-500/40 px-3 py-1 text-xs text-indigo-300 transition hover:bg-indigo-500/10"
              >
                <span aria-hidden="true">+1</span>
                <span className="font-bold">{r.votes}</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-xs text-gray-500">
        To vote, add a +1 reaction on the GitHub issue: no account to link here. Your agent can do it too, with the
        BigStarter MCP server.
      </p>
    </section>
  )
}
