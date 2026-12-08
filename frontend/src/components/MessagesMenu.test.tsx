import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MessagesMenu } from './MessagesMenu'
import type { NotificationPermissionState } from '../lib/messageNotifications'
import {
  getConversations,
  type Conversation,
} from '../services/conversationService'

const notifications: {
  unreadCount: number
  notificationPermission: NotificationPermissionState
  enableBrowserNotifications: ReturnType<typeof vi.fn>
} = {
  unreadCount: 0,
  notificationPermission: 'granted',
  enableBrowserNotifications: vi.fn(),
}

vi.mock('../lib/messageNotifications', () => ({
  useMessageNotifications: () => notifications,
}))

vi.mock('../lib/auth-context', () => ({
  useAuth: () => ({
    student: { id: 1, studentName: 'Jane Doe', email: 'jane@tulane.edu' },
  }),
}))

vi.mock('../services/conversationService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/conversationService')>()),
  getConversations: vi.fn(),
}))

function conversation(
  id: number,
  createdAt: string,
  overrides: Partial<Conversation> = {}
): Conversation {
  return {
    id,
    listingId: id,
    itemName: `Item ${id}`,
    buyerId: 1,
    buyerName: 'Jane Doe',
    sellerId: 2,
    sellerName: `Seller ${id}`,
    createdAt,
    ...overrides,
  }
}

function renderMenu() {
  return render(
    <MemoryRouter>
      <MessagesMenu />
    </MemoryRouter>
  )
}

describe('MessagesMenu', () => {
  beforeEach(() => {
    vi.mocked(getConversations).mockReset()
    notifications.unreadCount = 0
    notifications.notificationPermission = 'granted'
    notifications.enableBrowserNotifications.mockReset()
  })

  it('does not fetch or show the box until the button is pressed', () => {
    renderMenu()
    expect(
      screen.queryByRole('region', { name: 'Messages' })
    ).not.toBeInTheDocument()
    expect(getConversations).not.toHaveBeenCalled()
  })

  it('shows All messages and only the latest 3 conversations, newest first', async () => {
    vi.mocked(getConversations).mockResolvedValue([
      conversation(1, '2026-11-01T00:00:00Z'),
      conversation(2, '2026-11-04T00:00:00Z'),
      conversation(3, '2026-11-02T00:00:00Z'),
      conversation(4, '2026-11-03T00:00:00Z'),
    ])
    renderMenu()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /message/i }))

    expect(screen.getByRole('link', { name: 'All messages' })).toHaveAttribute(
      'href',
      '/inbox'
    )
    const rows = await screen.findAllByRole('link', {
      name: /Conversation with/,
    })
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/conversations/2',
      '/conversations/4',
      '/conversations/3',
    ])
  })

  it('resolves the other party for a seller', async () => {
    vi.mocked(getConversations).mockResolvedValue([
      conversation(5, '2026-11-01T00:00:00Z', {
        buyerId: 9,
        buyerName: 'Bob Buyer',
        sellerId: 1,
        sellerName: 'Jane Doe',
      }),
    ])
    renderMenu()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /message/i }))

    expect(
      await screen.findByRole('link', {
        name: 'Conversation with Bob Buyer about Item 5',
      })
    ).toBeInTheDocument()
  })

  it('shows an empty message when there are no conversations', async () => {
    vi.mocked(getConversations).mockResolvedValue([])
    renderMenu()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /message/i }))

    expect(await screen.findByText('No conversations yet')).toBeInTheDocument()
  })

  it('shows an error and retries', async () => {
    vi.mocked(getConversations)
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce([])
    renderMenu()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /message/i }))
    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('No conversations yet')).toBeInTheDocument()
  })

  it('closes on Escape', async () => {
    vi.mocked(getConversations).mockResolvedValue([])
    renderMenu()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /message/i }))
    await user.keyboard('{Escape}')

    expect(
      screen.queryByRole('region', { name: 'Messages' })
    ).not.toBeInTheDocument()
  })

  it('shows the last message of each conversation and orders by last activity', async () => {
    vi.mocked(getConversations).mockResolvedValue([
      conversation(1, '2026-11-05T00:00:00Z'),
      conversation(2, '2026-11-01T00:00:00Z', {
        lastMessage: {
          content: 'See you at 5',
          senderId: 1,
          createdAt: '2026-11-09T00:00:00Z',
        },
      }),
    ])
    renderMenu()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /message/i }))

    const rows = await screen.findAllByRole('link', {
      name: /Conversation with/,
    })
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/conversations/2',
      '/conversations/1',
    ])
    expect(rows[0]).toHaveTextContent('You: See you at 5')
    expect(rows[1]).toHaveTextContent('No messages yet')
  })

  it('spans the screen on phones instead of hanging off the button', async () => {
    vi.mocked(getConversations).mockResolvedValue([])
    renderMenu()
    const button = screen.getByRole('button', { name: /message/i })
    await userEvent.setup().click(button)
    const panel = screen.getByRole('region', { name: 'Messages' })

    expect(button.parentElement).toHaveClass('sm:relative')
    expect(button.parentElement).not.toHaveClass('relative')
    expect(panel).toHaveClass(
      'absolute',
      'inset-x-4',
      'sm:left-auto',
      'sm:right-0',
      'sm:w-72'
    )
    expect(panel).not.toHaveClass('right-0', 'w-72')
  })

  it('shows only the icon on phones but keeps the button name', () => {
    renderMenu()
    expect(screen.getByRole('button', { name: 'Message' })).toBeInTheDocument()
    expect(screen.getByText('Message')).toHaveClass('sr-only', 'sm:not-sr-only')
  })

  it('shows the unread count on the right of the Message label', () => {
    notifications.unreadCount = 3
    renderMenu()
    const button = screen.getByRole('button', { name: /Message/ })
    const label = screen.getByText('Message')
    const badge = screen.getByText('3')

    expect(button).toHaveAccessibleName('Message, 3 unread messages')
    expect(button).toContainElement(badge)
    expect(
      label.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('shows no number when nothing is unread', () => {
    notifications.unreadCount = 0
    renderMenu()
    expect(
      screen.getByRole('button', { name: /Message/ })
    ).toHaveAccessibleName('Message')
    expect(screen.queryByText('0')).toBeNull()
  })

  it('updates the badge when the count changes', () => {
    notifications.unreadCount = 2
    const { rerender } = renderMenu()
    expect(screen.getByText('2')).toBeInTheDocument()

    notifications.unreadCount = 0
    rerender(
      <MemoryRouter>
        <MessagesMenu />
      </MemoryRouter>
    )
    expect(screen.queryByText('2')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Message/ })
    ).toHaveAccessibleName('Message')
  })

  it('offers to turn on message alerts when the browser has not been asked', async () => {
    vi.mocked(getConversations).mockResolvedValue([])
    notifications.notificationPermission = 'default'
    renderMenu()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /message/i }))
    await user.click(
      screen.getByRole('button', { name: 'Turn on message alerts' })
    )

    expect(notifications.enableBrowserNotifications).toHaveBeenCalledTimes(1)
  })

  it('hides the alerts button once allowed, blocked or unsupported', async () => {
    vi.mocked(getConversations).mockResolvedValue([])
    const user = userEvent.setup()

    for (const permission of ['granted', 'denied', 'unsupported'] as const) {
      notifications.notificationPermission = permission
      const view = renderMenu()
      await user.click(screen.getByRole('button', { name: /message/i }))
      await screen.findByText('No conversations yet')
      expect(
        screen.queryByRole('button', { name: 'Turn on message alerts' })
      ).not.toBeInTheDocument()
      view.unmount()
    }
  })
})
