import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'

import { Button } from '../components/ui/Button'
import { FormAlert } from '../components/ui/FormAlert'
import { MessageBubble } from '../components/MessageBubble'
import { MessageComposer } from '../components/MessageComposer'
import { useAuth } from '../lib/auth-context'
import { getErrorMessage, hasApiStatus } from '../lib/apiError'
import { useMessageNotifications } from '../lib/messageNotifications'
import { useAsyncResource } from '../lib/useAsyncResource'
import {
  getConversation,
  getMessages,
  markConversationRead,
  sendMessage,
  type Message,
} from '../services/conversationService'

const POLL_MS = 5000
const NEAR_BOTTOM_PX = 80

type MessageWithStatus = Message & { status?: 'sending' | 'failed' }

function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
      {children}
    </div>
  )
}

function BackToInbox({ className = '' }: { className?: string }) {
  return (
    <Link
      to="/inbox"
      className={`mt-2 inline-block text-sm font-medium text-accent-700 hover:text-accent-800 ${className}`}
    >
      ← All messages
    </Link>
  )
}

function NotFound() {
  return (
    <PageShell>
      <h1 className="text-xl font-semibold text-zinc-900">
        Conversation not found
      </h1>
      <BackToInbox />
    </PageShell>
  )
}

/** Highest real (server-assigned, positive) message id, used as the polling cursor. */
function lastRealId(messages: MessageWithStatus[]): number | undefined {
  let last: number | undefined
  for (const message of messages) {
    if (message.id > 0 && (last === undefined || message.id > last))
      last = message.id
  }
  return last
}

/**
 * Chat page for a single conversation.
 *
 * The chat is keyed by conversation id, so opening another conversation (for example from the
 * Message dropdown) remounts it: old messages, timers and in-flight results are dropped with it.
 */
export function ConversationPage() {
  const { id } = useParams()
  return <ConversationChat key={id} id={id} />
}

function ConversationChat({ id }: { id: string | undefined }) {
  const conversationId = Number(id)
  const validId = Number.isInteger(conversationId) && conversationId > 0
  const { student } = useAuth()
  const { refreshUnread, setActiveConversation, subscribe } =
    useMessageNotifications()
  const navigate = useNavigate()
  const currentStudentId = student?.id ?? 0

  const listRef = useRef<HTMLUListElement>(null)
  const cursorRef = useRef<number | undefined>(undefined)
  const knownIdsRef = useRef(new Set<number>())
  /* False while the reader is scrolled up in older messages. */
  const followRef = useRef(true)

  const { state: convState, reload: reloadConv } = useAsyncResource(
    () => getConversation(conversationId),
    [conversationId],
    {
      enabled: validId,
      onError: (error) => {
        if (hasApiStatus(error, 401)) {
          navigate('/login')
          return true
        }
        if (hasApiStatus(error, 404) && error.message === 'Profile not found') {
          navigate('/profile-setup')
          return true
        }
        return false
      },
    }
  )
  const ready = convState.status === 'ready'

  const [messages, setMessages] = useState<MessageWithStatus[]>([])
  const [messagesError, setMessagesError] = useState<string | null>(null)
  const [messagesLoaded, setMessagesLoaded] = useState(false)
  const [sendingCount, setSendingCount] = useState(0)
  const [sendError, setSendError] = useState<string | null>(null)
  const [composerText, setComposerText] = useState('')

  useEffect(() => {
    cursorRef.current = lastRealId(messages)
  }, [messages])

  useEffect(() => {
    setActiveConversation(conversationId)
    return () => setActiveConversation(null)
  }, [conversationId, setActiveConversation])

  const markRead = useCallback(() => {
    if (document.visibilityState !== 'visible') return
    markConversationRead(conversationId)
      .then(refreshUnread)
      .catch(() => {})
  }, [conversationId, refreshUnread])

  const fetchNewer = useCallback(() => {
    getMessages(conversationId, cursorRef.current)
      .then((data) => {
        setMessagesError(null)
        const hasFresh = data.some((m) => !knownIdsRef.current.has(m.id))
        for (const m of data) knownIdsRef.current.add(m.id)
        setMessages((prev) => {
          const known = new Set(prev.map((m) => m.id))
          const fresh = data.filter((m) => !known.has(m.id))
          return fresh.length > 0 ? [...prev, ...fresh] : prev
        })
        if (hasFresh) markRead()
      })
      .catch((error: unknown) => {
        if (hasApiStatus(error, 401)) navigate('/login')
      })
  }, [conversationId, markRead, navigate])

  /* Initial history — only once the conversation itself has loaded. */
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    getMessages(conversationId)
      .then((data) => {
        if (cancelled) return
        for (const m of data) knownIdsRef.current.add(m.id)
        setMessages(data)
        setMessagesLoaded(true)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (hasApiStatus(error, 401)) {
          navigate('/login')
          return
        }
        setMessagesError(getErrorMessage(error, 'Could not load messages.'))
        setMessagesLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [conversationId, ready, navigate])

  /* Poll every 5 seconds for messages after the last real one; pause while the tab is hidden. */
  useEffect(() => {
    if (!ready || !messagesLoaded) return
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') return
      fetchNewer()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [ready, messagesLoaded, fetchNewer])

  /* Mark read once loaded, fetch immediately on live events for this chat, and mark read when returning to the tab. */
  useEffect(() => {
    if (!ready || !messagesLoaded) return
    markRead()
    const unsubscribe = subscribe((n) => {
      if (n.conversationId === conversationId) fetchNewer()
    })
    function onVisibilityChange() {
      if (document.visibilityState === 'visible') markRead()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [conversationId, ready, messagesLoaded, markRead, subscribe, fetchNewer])

  /* Keep the newest message in view. */
  useEffect(() => {
    if (!followRef.current) return
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'end' })
  }, [messages])

  /* Sends (or re-sends) the optimistic message `tempId`. */
  const deliver = useCallback(
    (tempId: number, content: string) => {
      setSendingCount((count) => count + 1)
      sendMessage(conversationId, content)
        .then((saved) => {
          knownIdsRef.current.add(saved.id)
          // Replace the placeholder in place (keeps order) and drop any polled copy of the same message.
          setMessages((prev) =>
            prev
              .filter((m) => m.id !== saved.id)
              .map((m) => (m.id === tempId ? saved : m))
          )
        })
        .catch((error: unknown) => {
          if (hasApiStatus(error, 401)) {
            navigate('/login')
          } else if (hasApiStatus(error, 400)) {
            // Rejected content: show why and give the text back for editing.
            setSendError(error.message)
            setComposerText(content)
            setMessages((prev) => prev.filter((m) => m.id !== tempId))
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempId ? { ...m, status: 'failed' } : m
              )
            )
          }
        })
        .finally(() => setSendingCount((count) => count - 1))
    },
    [conversationId, navigate]
  )

  function handleSend(content: string) {
    followRef.current = true
    setSendError(null)
    const tempId = -Date.now()
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        conversationId,
        senderId: currentStudentId,
        senderName: student?.studentName ?? 'You',
        content,
        createdAt: new Date().toISOString(),
        status: 'sending',
      },
    ])
    deliver(tempId, content)
  }

  function handleRetry(message: MessageWithStatus) {
    setSendError(null)
    setMessages((prev) =>
      prev.map((m) => (m.id === message.id ? { ...m, status: 'sending' } : m))
    )
    deliver(message.id, message.content)
  }

  if (!validId) return <NotFound />

  if (convState.status === 'error') {
    if (
      hasApiStatus(convState.error, 403) ||
      hasApiStatus(convState.error, 404)
    )
      return <NotFound />
    return (
      <PageShell>
        <FormAlert kind="error">
          {getErrorMessage(
            convState.error,
            'Could not load this conversation.'
          )}
        </FormAlert>
        <Button type="button" onClick={reloadConv} className="mt-4">
          Retry
        </Button>
      </PageShell>
    )
  }

  if (convState.status !== 'ready') {
    return (
      <PageShell>
        <div role="status" className="py-8 text-center">
          <span className="sr-only">Loading conversation</span>
        </div>
      </PageShell>
    )
  }

  const conversation = convState.data
  const otherPartyName =
    conversation.buyerId === currentStudentId
      ? conversation.sellerName
      : conversation.buyerName

  return (
    <PageShell>
      <div className="mb-3 border-b border-zinc-200 pb-3">
        <BackToInbox className="mt-0 mb-2 md:hidden" />
        <h2 className="text-lg font-semibold text-zinc-900">
          {otherPartyName}
        </h2>
        <p className="mt-1 flex items-center gap-2 text-sm text-zinc-500">
          <Link to={`/listings/${conversation.listingId}`}>
            {conversation.itemName}
          </Link>
          {conversation.listingStatus === 'SOLD' && (
            <span className="rounded-full bg-accent-50 px-2.5 py-0.5 text-xs font-medium text-accent-800">
              Sold
            </span>
          )}
        </p>
      </div>

      {messagesError && <FormAlert kind="error">{messagesError}</FormAlert>}

      <ul
        ref={listRef}
        aria-label="Messages"
        className="mb-3 min-h-0 flex-1 space-y-3 overflow-y-auto"
        onScroll={(event) => {
          const list = event.currentTarget
          followRef.current =
            list.scrollHeight - list.scrollTop - list.clientHeight <=
            NEAR_BOTTOM_PX
        }}
      >
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            content={message.content}
            createdAt={message.createdAt}
            mine={message.senderId === currentStudentId}
            status={message.status}
            onRetry={
              message.status === 'failed'
                ? () => handleRetry(message)
                : undefined
            }
          />
        ))}
      </ul>

      {messagesLoaded &&
        messages.length === 0 &&
        !messagesError &&
        !sendError && (
          <div className="mb-6 rounded-2xl border border-zinc-200 bg-white p-10 text-center">
            <p className="text-sm font-medium text-zinc-900">
              No messages yet. Say hi about {conversation.itemName}.
            </p>
          </div>
        )}

      {sendError && <FormAlert kind="error">{sendError}</FormAlert>}

      <MessageComposer
        value={composerText}
        onChange={setComposerText}
        onSend={handleSend}
        sending={sendingCount > 0}
      />
    </PageShell>
  )
}
