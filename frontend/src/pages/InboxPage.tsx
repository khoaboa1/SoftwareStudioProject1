import { useEffect } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../lib/auth-context'
import { Button } from '../components/ui/Button'
import { AppHeader } from '../components/AppHeader'
import { FormAlert } from '../components/ui/FormAlert'
import { ConversationRow } from '../components/ConversationRow'
import { getErrorMessage, hasApiStatus } from '../lib/apiError'
import { useAsyncResource } from '../lib/useAsyncResource'
import {
  getConversations,
  sortNewestFirst,
  toSummary,
} from '../services/conversationService'

const POLL_MS = 5000

function ConversationRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-zinc-200 bg-white">
      <div className="shrink-0 inline-flex h-9 w-9 items-center justify-center rounded-full bg-zinc-200 animate-pulse" />
      <div className="flex-1 min-w-0 space-y-2">
        <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-200" />
        <div className="flex items-center gap-2">
          <div className="h-4 w-1/3 animate-pulse rounded bg-zinc-200" />
          <div className="h-4 w-1/4 animate-pulse rounded bg-zinc-200" />
        </div>
      </div>
    </div>
  )
}

/** The message page: conversation list on the left, the open chat (child route) on the right. */
export function InboxPage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const { student } = useAuth()
  const { state, reload, setData } = useAsyncResource(
    () => getConversations(),
    [],
    {
      onError: (error) => {
        if (hasApiStatus(error, 401)) {
          navigate('/login')
          return true
        }
        if (hasApiStatus(error, 404)) {
          navigate('/profile-setup')
          return true
        }
        return false
      },
    }
  )
  const ready = state.status === 'ready'
  /* Refresh previews and order quietly; pause while the tab is hidden. */
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') return
      getConversations()
        .then((data) => {
          if (!cancelled) setData(data)
        })
        .catch((error: unknown) => {
          if (!cancelled && hasApiStatus(error, 401)) navigate('/login')
        })
    }, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- setData only wraps a state setter.
  }, [ready, navigate])
  return (
    <div className="flex h-dvh flex-col bg-zinc-50">
      <AppHeader />
      <main className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 px-4 py-4">
        <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          <aside
            aria-label="Conversations"
            className={`min-h-0 w-full flex-col md:flex md:w-80 md:shrink-0 md:border-r md:border-zinc-200 ${id ? 'hidden' : 'flex'}`}
          >
            <h1 className="border-b border-zinc-200 px-4 py-3 text-xl font-semibold text-zinc-900">
              Messages
            </h1>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {state.status === 'loading' && (
                <div role="status" className="space-y-2">
                  <span className="sr-only">Loading conversations</span>
                  <ConversationRowSkeleton />
                  <ConversationRowSkeleton />
                  <ConversationRowSkeleton />
                  <ConversationRowSkeleton />
                </div>
              )}
              {state.status === 'error' && !hasApiStatus(state.error, 401) && (
                <div role="alert" className="p-4 text-center">
                  <FormAlert kind="error">
                    {getErrorMessage(
                      state.error,
                      'Could not load your conversations. Please try again.'
                    )}
                  </FormAlert>
                  <Button
                    type="button"
                    fullWidth={false}
                    className="mt-4"
                    onClick={reload}
                  >
                    Retry
                  </Button>
                </div>
              )}
              {state.status === 'ready' && state.data.length === 0 && (
                <div className="p-6 text-center">
                  <p className="text-sm font-medium text-zinc-900">
                    No conversations yet
                  </p>
                  <p className="mt-1 text-sm text-zinc-500">
                    Start a conversation by messaging a seller from a listing.
                  </p>
                </div>
              )}
              {state.status === 'ready' && state.data.length > 0 && student && (
                <div className="space-y-2">
                  {sortNewestFirst(state.data)
                    .map((c) => toSummary(c, student.id))
                    .map((conversation) => (
                      <ConversationRow
                        key={conversation.id}
                        conversation={conversation}
                      />
                    ))}
                </div>
              )}
            </div>
          </aside>
          <section
            aria-label="Chat"
            className={`min-h-0 min-w-0 flex-1 flex-col md:flex ${id ? 'flex' : 'hidden'}`}
          >
            {id ? (
              <Outlet />
            ) : (
              <p className="m-auto p-4 text-sm text-zinc-500">
                Select a conversation
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
