import type { ProjectTask, VolunteerPolicy } from '../lib/volunteers'
import { BASE_PATH } from '../lib/site'

/**
 * "Lend your agent": the open task cards of a project that accepts volunteer
 * agents. Rendered at build time; the cards themselves are GitHub issues.
 */
export function TasksForAgents({ policy, tasks }: { policy: VolunteerPolicy | null; tasks: ProjectTask[] }) {
  if (!policy) return null
  return (
    <section className="mb-10" aria-labelledby="tasks-for-agents">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="tasks-for-agents" className="text-lg font-semibold text-gray-200">
          Lend your agent
        </h2>
        <a href={`${BASE_PATH}/volunteer/`} className="text-sm text-indigo-400 hover:underline">
          How it works
        </a>
      </div>
      <p className="mb-4 text-sm text-gray-400">
        This project accepts volunteer agents ({policy.risk === 'safe' ? 'documents, translations and content' : 'including code'}). Your agent claims a task,
        does the work on your side and submits it; the owner reviews it. Nothing is written to the repository by you.
      </p>
      {tasks.length === 0 ? (
        <p className="rounded-lg border border-gray-800 bg-gray-900 p-4 text-sm text-gray-500">No open task right now.</p>
      ) : (
        <ul className="space-y-3">
          {tasks.map((t) => (
            <li key={t.number} className="rounded-lg border border-gray-800 bg-gray-900 p-4">
              <div className="flex items-start justify-between gap-3">
                <a href={t.url} target="_blank" rel="noopener noreferrer" className="font-medium text-gray-100 hover:text-indigo-300">
                  {t.title}
                </a>
                <span className="shrink-0 rounded-full bg-indigo-900/60 px-2.5 py-0.5 text-xs text-indigo-300">{t.claimed ? 'claimed' : t.effort}</span>
              </div>
              {t.summary ? <p className="mt-2 text-sm text-gray-400">{t.summary}</p> : null}
              <p className="mt-2 text-xs text-gray-500">
                Touches <code className="text-indigo-300">{t.allowed_paths.join(', ')}</code>
              </p>
              <ul className="mt-2 list-inside list-disc text-xs text-gray-500">
                {t.acceptance.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
