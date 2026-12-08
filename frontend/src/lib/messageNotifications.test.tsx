import { useEffect } from 'react'
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Student } from '../services/authService'
import { getUnreadCount } from '../services/conversationService'
import { playChime } from './chime'
import {
  MessageNotificationsProvider,
  useMessageNotifications,
} from './messageNotifications'

const defaultStudent: Student = {
  id: 1,
  studentName: 'Jane Doe',
  email: 'jane@tulane.edu',
  emailVerified: true,
  sellingItems: null,
  dormLocation: null,
}

const auth = vi.hoisted(() => ({
  student: null as Student | null,
  hasProfile: true as boolean | null,
}))

vi.mock('./auth-context', () => ({
  useAuth: () => auth,
}))

vi.mock('../services/conversationService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/conversationService')>()),
  getUnreadCount: vi.fn(),
}))

vi.mock('./chime', () => ({ playChime: vi.fn() }))

const navigate = vi.hoisted(() => vi.fn())

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}))

type EventSourceListener = (event: MessageEvent) => void

class FakeEventSource {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2
  static instances: FakeEventSource[] = []

  url: string
  init?: EventSourceInit
  readyState = FakeEventSource.CONNECTING
  close = vi.fn(() => {
    this.readyState = FakeEventSource.CLOSED
  })
  private listeners = new Map<string, EventSourceListener[]>()

  constructor(url: string, init?: EventSourceInit) {
    this.url = url
    this.init = init
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, fn: EventSourceListener) {
    const list = this.listeners.get(type) ?? []
    list.push(fn)
    this.listeners.set(type, list)
  }

  removeEventListener(type: string, fn: EventSourceListener) {
    const list = this.listeners.get(type)
    if (!list) return
    this.listeners.set(
      type,
      list.filter((entry) => entry !== fn)
    )
  }

  emit(type: string, data?: unknown) {
    if (type === 'open') {
      this.readyState = FakeEventSource.OPEN
    }
    const serialized =
      typeof data === 'string'
        ? data
        : data === undefined
          ? undefined
          : JSON.stringify(data)
    const event = { data: serialized } as MessageEvent
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event)
    }
  }
}

class FakeNotification {
  static permission: NotificationPermission = 'default'
  static requestPermission = vi.fn<() => Promise<NotificationPermission>>()
  static instances: FakeNotification[] = []

  title: string
  options?: NotificationOptions
  onclick: (() => void) | null = null
  close = vi.fn()

  constructor(title: string, options?: NotificationOptions) {
    this.title = title
    this.options = options
    FakeNotification.instances.push(this)
  }
}

const sampleMessage = {
  conversationId: 7,
  messageId: 30,
  senderId: 2,
  senderName: 'Sam Seller',
  itemName: 'Desk Lamp',
  preview: 'Still available?',
}

let visibilityState: DocumentVisibilityState = 'visible'

function Probe({ onMessage }: { onMessage?: () => void }) {
  const {
    unreadCount,
    notificationPermission,
    enableBrowserNotifications,
    setActiveConversation,
    subscribe,
  } = useMessageNotifications()

  useEffect(() => {
    if (!onMessage) return
    return subscribe(onMessage)
  }, [onMessage, subscribe])

  return (
    <div>
      <p data-testid="unread-count">unread: {unreadCount}</p>
      <p data-testid="permission">permission: {notificationPermission}</p>
      <button
        type="button"
        onClick={() => {
          void enableBrowserNotifications()
        }}
      >
        Enable alerts
      </button>
      <button type="button" onClick={() => setActiveConversation(7)}>
        View 7
      </button>
    </div>
  )
}

function renderProvider(onMessage?: () => void) {
  return render(
    <MessageNotificationsProvider>
      <Probe onMessage={onMessage} />
    </MessageNotificationsProvider>
  )
}

describe('MessageNotificationsProvider', () => {
  beforeEach(() => {
    auth.student = { ...defaultStudent }
    auth.hasProfile = true
    vi.mocked(getUnreadCount).mockReset().mockResolvedValue(0)
    vi.mocked(playChime).mockReset()
    navigate.mockReset()
    FakeEventSource.instances = []
    FakeNotification.instances = []
    FakeNotification.permission = 'default'
    FakeNotification.requestPermission.mockReset().mockResolvedValue('default')
    visibilityState = 'visible'
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    })
    vi.stubGlobal('EventSource', FakeEventSource)
    vi.stubGlobal('Notification', FakeNotification)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(document, 'visibilityState')
  })

  it('does not connect when logged out', () => {
    auth.student = null
    renderProvider()

    expect(FakeEventSource.instances).toHaveLength(0)
  })

  it('does not connect without a profile', () => {
    auth.hasProfile = false
    renderProvider()

    expect(FakeEventSource.instances).toHaveLength(0)
  })

  it('connects to the stream with cookies', () => {
    renderProvider()

    expect(FakeEventSource.instances).toHaveLength(1)
    expect(FakeEventSource.instances[0].url).toMatch(
      /\/api\/notifications\/stream$/
    )
    expect(FakeEventSource.instances[0].init).toEqual({
      withCredentials: true,
    })
  })

  it('loads the unread count when the stream opens', async () => {
    vi.mocked(getUnreadCount).mockResolvedValue(4)
    renderProvider()

    await act(async () => {
      FakeEventSource.instances[0].emit('open')
    })

    expect(await screen.findByText('unread: 4')).toBeInTheDocument()
  })

  it('on a new message: refetches the count, chimes and tells subscribers', async () => {
    const subscriber = vi.fn()
    vi.mocked(getUnreadCount).mockResolvedValueOnce(1).mockResolvedValueOnce(5)
    renderProvider(subscriber)

    await act(async () => {
      FakeEventSource.instances[0].emit('open')
    })
    expect(await screen.findByText('unread: 1')).toBeInTheDocument()

    await act(async () => {
      FakeEventSource.instances[0].emit('new-message', sampleMessage)
    })

    expect(await screen.findByText('unread: 5')).toBeInTheDocument()
    expect(playChime).toHaveBeenCalledTimes(1)
    expect(subscriber).toHaveBeenCalledTimes(1)
  })

  it('shows a browser notification when hidden and allowed', async () => {
    visibilityState = 'hidden'
    FakeNotification.permission = 'granted'
    renderProvider()

    await act(async () => {
      FakeEventSource.instances[0].emit('new-message', sampleMessage)
    })

    expect(FakeNotification.instances).toHaveLength(1)
    const [notification] = FakeNotification.instances
    expect(notification.title).toBe('Sam Seller')
    expect(notification.options).toMatchObject({
      body: 'Desk Lamp: Still available?',
      tag: 'message-30',
    })

    act(() => {
      notification.onclick?.()
    })
    expect(navigate).toHaveBeenCalledWith('/conversations/7')
  })

  it('no browser notification when the tab is visible', async () => {
    visibilityState = 'visible'
    FakeNotification.permission = 'granted'
    renderProvider()

    await act(async () => {
      FakeEventSource.instances[0].emit('new-message', sampleMessage)
    })

    expect(FakeNotification.instances).toHaveLength(0)
  })

  it('no browser notification without permission', async () => {
    visibilityState = 'hidden'
    for (const permission of ['default', 'denied'] as const) {
      FakeNotification.permission = permission
      FakeEventSource.instances = []
      const view = renderProvider()

      await act(async () => {
        FakeEventSource.instances[0].emit('new-message', sampleMessage)
      })

      expect(FakeNotification.instances).toHaveLength(0)
      view.unmount()
    }
  })

  it('stays quiet for the conversation being viewed', async () => {
    visibilityState = 'visible'
    const subscriber = vi.fn()
    const user = userEvent.setup()
    renderProvider(subscriber)

    await user.click(screen.getByRole('button', { name: 'View 7' }))
    vi.mocked(getUnreadCount).mockClear()

    await act(async () => {
      FakeEventSource.instances[0].emit('new-message', sampleMessage)
    })

    expect(playChime).not.toHaveBeenCalled()
    expect(getUnreadCount).not.toHaveBeenCalled()
    expect(FakeNotification.instances).toHaveLength(0)
    expect(subscriber).toHaveBeenCalledTimes(1)
  })

  it('reconnects only after the unread refresh has settled', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let resolve!: (n: number) => void
    vi.mocked(getUnreadCount).mockReturnValueOnce(
      new Promise((r) => {
        resolve = r
      })
    )
    renderProvider()
    expect(FakeEventSource.instances).toHaveLength(1)

    FakeEventSource.instances[0].readyState = FakeEventSource.CLOSED
    act(() => {
      FakeEventSource.instances[0].emit('error')
    })
    expect(FakeEventSource.instances).toHaveLength(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    expect(FakeEventSource.instances).toHaveLength(1)

    await act(async () => {
      resolve(2)
    })
    expect(FakeEventSource.instances).toHaveLength(2)
    expect(await screen.findByText('unread: 2')).toBeInTheDocument()
  })

  it('reconnects even when the refresh fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(getUnreadCount).mockRejectedValueOnce(new Error('network error'))
    renderProvider()
    expect(FakeEventSource.instances).toHaveLength(1)

    FakeEventSource.instances[0].readyState = FakeEventSource.CLOSED
    act(() => {
      FakeEventSource.instances[0].emit('error')
    })
    expect(FakeEventSource.instances).toHaveLength(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
      await Promise.resolve()
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    expect(FakeEventSource.instances).toHaveLength(2)
  })

  it('does not reconnect itself while the browser is retrying', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderProvider()
    expect(FakeEventSource.instances).toHaveLength(1)

    FakeEventSource.instances[0].readyState = FakeEventSource.CONNECTING
    act(() => {
      FakeEventSource.instances[0].emit('error')
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(FakeEventSource.instances).toHaveLength(1)
  })

  it('closes the stream on logout and on unmount', () => {
    const { rerender, unmount } = renderProvider()
    expect(FakeEventSource.instances).toHaveLength(1)
    const first = FakeEventSource.instances[0]

    auth.student = null
    rerender(
      <MessageNotificationsProvider>
        <Probe />
      </MessageNotificationsProvider>
    )
    expect(first.close).toHaveBeenCalledTimes(1)
    expect(FakeEventSource.instances).toHaveLength(1)

    auth.student = { ...defaultStudent }
    rerender(
      <MessageNotificationsProvider>
        <Probe />
      </MessageNotificationsProvider>
    )
    expect(FakeEventSource.instances).toHaveLength(2)
    const second = FakeEventSource.instances[1]

    unmount()
    expect(second.close).toHaveBeenCalledTimes(1)
  })

  it('ignores a failed unread count fetch', async () => {
    vi.mocked(getUnreadCount).mockRejectedValue(new Error('network error'))
    renderProvider()

    await act(async () => {
      FakeEventSource.instances[0].emit('open')
    })

    await waitFor(() => expect(getUnreadCount).toHaveBeenCalled())
    expect(screen.getByTestId('unread-count')).toHaveTextContent('unread: 0')
  })

  it('enableBrowserNotifications asks for permission', async () => {
    FakeNotification.permission = 'default'
    FakeNotification.requestPermission.mockResolvedValue('granted')
    const user = userEvent.setup()
    renderProvider()

    expect(screen.getByTestId('permission')).toHaveTextContent(
      'permission: default'
    )

    await user.click(screen.getByRole('button', { name: 'Enable alerts' }))

    expect(FakeNotification.requestPermission).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('permission: granted')).toBeInTheDocument()
  })

  it('reports unsupported when the browser has no Notification', async () => {
    vi.stubGlobal('Notification', undefined)
    Reflect.deleteProperty(globalThis, 'Notification')
    const user = userEvent.setup()
    renderProvider()

    expect(screen.getByTestId('permission')).toHaveTextContent(
      'permission: unsupported'
    )

    await user.click(screen.getByRole('button', { name: 'Enable alerts' }))
    expect(screen.getByTestId('permission')).toHaveTextContent(
      'permission: unsupported'
    )
  })

  it('useMessageNotifications outside a provider returns safe defaults', async () => {
    const { result } = renderHook(() => useMessageNotifications())

    expect(result.current.unreadCount).toBe(0)
    const unsubscribe = result.current.subscribe(() => {})
    expect(typeof unsubscribe).toBe('function')
    expect(() => unsubscribe()).not.toThrow()
    expect(() => result.current.setActiveConversation(7)).not.toThrow()
    let maybePromise: unknown
    expect(() => {
      maybePromise = result.current.enableBrowserNotifications()
    }).not.toThrow()
    await maybePromise
    let refreshPromise: unknown
    expect(() => {
      refreshPromise = result.current.refreshUnread()
    }).not.toThrow()
    expect(refreshPromise).toBeInstanceOf(Promise)
    await refreshPromise
  })

  it('ignores a malformed event', async () => {
    renderProvider()

    await act(async () => {
      expect(() => {
        FakeEventSource.instances[0].emit('new-message', 'not json')
      }).not.toThrow()
    })

    expect(playChime).not.toHaveBeenCalled()
    expect(FakeNotification.instances).toHaveLength(0)
    expect(screen.getByTestId('unread-count')).toHaveTextContent('unread: 0')
  })
})
