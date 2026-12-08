import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { getUnreadCount } from '../services/conversationService'
import { API_BASE_URL } from '../services/httpClient'
import { useAuth } from './auth-context'
import { playChime } from './chime'

export type MessageNotification = {
  conversationId: number
  messageId: number
  senderId: number
  senderName: string
  itemName: string
  preview: string
}

export type NotificationPermissionState = NotificationPermission | 'unsupported'

type MessageNotificationsContextValue = {
  unreadCount: number
  notificationPermission: NotificationPermissionState
  refreshUnread(): Promise<void>
  setActiveConversation(id: number | null): void
  subscribe(listener: (n: MessageNotification) => void): () => void
  enableBrowserNotifications(): void
}

const RECONNECT_MS = 3000

const noop = () => {}

const defaultContextValue: MessageNotificationsContextValue = {
  unreadCount: 0,
  notificationPermission: 'unsupported',
  refreshUnread: () => Promise.resolve(),
  setActiveConversation: noop,
  subscribe: () => noop,
  enableBrowserNotifications: noop,
}

const MessageNotificationsContext =
  createContext<MessageNotificationsContextValue>(defaultContextValue)

export function useMessageNotifications(): MessageNotificationsContextValue {
  return useContext(MessageNotificationsContext)
}

/** Keeps one Server-Sent Events connection per tab while logged in, and turns `new-message` events into the unread badge, a chime and (in background tabs) a browser notification. */
export function MessageNotificationsProvider({
  children,
}: {
  children: ReactNode
}) {
  const { student, hasProfile } = useAuth()
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  const [unreadCount, setUnreadCount] = useState(0)
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() =>
      typeof Notification === 'undefined'
        ? 'unsupported'
        : Notification.permission
    )

  const studentId = student?.id ?? null
  const studentIdRef = useRef(studentId)
  useEffect(() => {
    studentIdRef.current = studentId
  }, [studentId])

  const activeRef = useRef<number | null>(null)
  const listenersRef = useRef(new Set<(n: MessageNotification) => void>())

  const refreshUnread = useCallback(() => {
    const targetStudentId = studentIdRef.current
    return getUnreadCount()
      .then((count) => {
        if (studentIdRef.current === targetStudentId) {
          setUnreadCount(count)
        }
      })
      .catch(() => {})
  }, [])

  const setActiveConversation = useCallback((id: number | null) => {
    activeRef.current = id
  }, [])

  const subscribe = useCallback(
    (listener: (n: MessageNotification) => void) => {
      listenersRef.current.add(listener)
      return () => {
        listenersRef.current.delete(listener)
      }
    },
    []
  )

  const enableBrowserNotifications = useCallback(() => {
    if (typeof Notification === 'undefined') {
      return
    }
    void Notification.requestPermission()
      .then(setNotificationPermission)
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (
      studentId === null ||
      hasProfile !== true ||
      typeof EventSource === 'undefined'
    ) {
      return
    }

    let source: EventSource | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let disposed = false

    function connect() {
      const next = new EventSource(`${API_BASE_URL}/api/notifications/stream`, {
        withCredentials: true,
      })
      source = next

      next.addEventListener('open', () => {
        void refreshUnread()
      })

      next.addEventListener('new-message', (event) => {
        let notification: MessageNotification
        try {
          const parsed: unknown = JSON.parse(event.data)
          if (!parsed || typeof parsed !== 'object') {
            return
          }
          notification = parsed as MessageNotification
        } catch {
          return
        }

        const viewing =
          activeRef.current === notification.conversationId &&
          document.visibilityState === 'visible'

        if (!viewing) {
          void refreshUnread()
          playChime()
          if (
            document.visibilityState === 'hidden' &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            const browserNotification = new Notification(
              notification.senderName,
              {
                body: `${notification.itemName}: ${notification.preview}`,
                tag: `message-${notification.messageId}`,
              }
            )
            browserNotification.onclick = () => {
              window.focus()
              navigateRef.current(
                `/conversations/${notification.conversationId}`
              )
            }
          }
        }

        for (const listener of listenersRef.current) {
          listener(notification)
        }
      })

      next.addEventListener('error', () => {
        if (next.readyState !== EventSource.CLOSED || disposed) {
          return
        }
        if (reconnectTimer !== null) {
          clearTimeout(reconnectTimer)
        }
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null
          if (disposed) {
            return
          }
          void refreshUnread().then(() => {
            if (!disposed) connect()
          })
        }, RECONNECT_MS)
      })
    }

    connect()

    return () => {
      disposed = true
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
      source?.close()
      source = null
      setUnreadCount(0)
    }
  }, [studentId, hasProfile, refreshUnread])

  const value = useMemo<MessageNotificationsContextValue>(
    () => ({
      unreadCount,
      notificationPermission,
      refreshUnread,
      setActiveConversation,
      subscribe,
      enableBrowserNotifications,
    }),
    [
      unreadCount,
      notificationPermission,
      refreshUnread,
      setActiveConversation,
      subscribe,
      enableBrowserNotifications,
    ]
  )

  return (
    <MessageNotificationsContext.Provider value={value}>
      {children}
    </MessageNotificationsContext.Provider>
  )
}
