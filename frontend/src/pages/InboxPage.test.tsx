import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { InboxPage } from './InboxPage'
import { ApiError } from '../services/httpClient'
import {
  getConversations,
  type Conversation,
} from '../services/conversationService'

vi.mock('../lib/auth-context', () => ({
  useAuth: () => ({
    student: { id: 1, studentName: 'Jane Doe', email: 'jane@tulane.edu' },
    setStudent: vi.fn(),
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

function renderInbox() {
  return render(
    <MemoryRouter initialEntries={['/inbox']}>
      <Routes>
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="/login" element={<p>Login screen</p>} />
        <Route path="/profile-setup" element={<p>Setup screen</p>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('InboxPage', () => {
  beforeEach(() => {
    vi.mocked(getConversations).mockReset()
  })

  it('shows a loading state', () => {
    vi.mocked(getConversations).mockReturnValue(new Promise(() => {}))
    renderInbox()
    expect(screen.getByText('Loading conversations')).toBeInTheDocument()
  })

  it('lists conversations newest first with the other party and a sold badge', async () => {
    vi.mocked(getConversations).mockResolvedValue([
      conversation(1, '2026-11-01T00:00:00Z'),
      conversation(2, '2026-11-05T00:00:00Z', { listingStatus: 'SOLD' }),
    ])
    renderInbox()

    const rows = await screen.findAllByRole('link', {
      name: /Conversation with/,
    })
    expect(rows[0]).toHaveAccessibleName(
      'Conversation with Seller 2 about Item 2'
    )
    expect(rows[0]).toHaveAttribute('href', '/conversations/2')
    expect(rows[0]).toHaveTextContent('Sold')
    expect(rows[1]).not.toHaveTextContent('Sold')
  })

  it('shows the empty state', async () => {
    vi.mocked(getConversations).mockResolvedValue([])
    renderInbox()
    expect(await screen.findByText('No conversations yet')).toBeInTheDocument()
  })

  it('shows an error with a retry that refetches', async () => {
    vi.mocked(getConversations)
      .mockRejectedValueOnce(new ApiError(500, 'Server down'))
      .mockResolvedValueOnce([])
    renderInbox()
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('No conversations yet')).toBeInTheDocument()
    expect(getConversations).toHaveBeenCalledTimes(2)
  })

  it('redirects to login on 401', async () => {
    vi.mocked(getConversations).mockRejectedValue(new ApiError(401, 'Nope'))
    renderInbox()
    expect(await screen.findByText('Login screen')).toBeInTheDocument()
  })

  it('redirects to profile setup on 404', async () => {
    vi.mocked(getConversations).mockRejectedValue(
      new ApiError(404, 'Profile not found')
    )
    renderInbox()
    expect(await screen.findByText('Setup screen')).toBeInTheDocument()
  })
})

describe('InboxPage two panes', () => {
  beforeEach(() => {
    vi.mocked(getConversations).mockReset()
  })
  function renderAt(path: string) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<InboxPage />}>
            <Route path="/inbox" element={<></>} />
            <Route path="/conversations/:id" element={<p>Chat pane</p>} />
          </Route>
          <Route path="/login" element={<p>Login screen</p>} />
        </Routes>
      </MemoryRouter>
    )
  }
  const list = () =>
    screen.getByRole('complementary', { name: 'Conversations' })
  const chat = () => screen.getByRole('region', { name: 'Chat' })
  const rows = () => screen.getAllByRole('link', { name: /Conversation with/ })
  async function tick() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
  }
  async function start(path = '/inbox') {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const view = renderAt(path)
    await screen.findAllByRole('link', { name: /Conversation with/ })
    return view
  }
  const first = conversation(1, '2026-11-05T00:00:00Z')
  const second = conversation(2, '2026-11-01T00:00:00Z')
  it('asks to select a conversation when none is open', async () => {
    vi.mocked(getConversations).mockResolvedValue([first])
    renderAt('/inbox')
    await screen.findByRole('link', { name: /Conversation with/ })
    expect(chat()).toHaveTextContent('Select a conversation')
    expect(chat()).toHaveClass('hidden', 'md:flex')
    expect(list()).not.toHaveClass('hidden')
  })
  it('shows the list beside the open chat and marks its row', async () => {
    vi.mocked(getConversations).mockResolvedValue([first, second])
    renderAt('/conversations/2')
    await screen.findAllByRole('link', { name: /Conversation with/ })
    expect(chat()).toHaveTextContent('Chat pane')
    expect(chat()).not.toHaveClass('hidden')
    expect(list()).toHaveClass('hidden', 'md:flex')
    expect(rows()[1]).toHaveAttribute('aria-current', 'page')
  })
  it('refreshes previews and order every 5 seconds without a loading state', async () => {
    const updated = {
      ...second,
      lastMessage: {
        content: 'New one',
        senderId: 2,
        createdAt: '2026-11-09T00:00:00Z',
      },
    }
    vi.mocked(getConversations)
      .mockResolvedValueOnce([first, second])
      .mockResolvedValue([first, updated])
    await start()
    await tick()
    expect(rows()[0]).toHaveTextContent('New one')
    expect(screen.queryByText('Loading conversations')).not.toBeInTheDocument()
    vi.useRealTimers()
  })
  it('does not refresh while the tab is hidden', async () => {
    vi.mocked(getConversations).mockResolvedValue([first])
    await start()
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    await tick()
    expect(getConversations).toHaveBeenCalledTimes(1)
    Reflect.deleteProperty(document, 'visibilityState')
    vi.useRealTimers()
  })
  it('keeps the list when a refresh fails', async () => {
    vi.mocked(getConversations)
      .mockResolvedValueOnce([first])
      .mockRejectedValue(new ApiError(500, 'Down'))
    await start()
    await tick()
    expect(rows()).toHaveLength(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    vi.useRealTimers()
  })
  it('redirects to login when a refresh returns 401', async () => {
    vi.mocked(getConversations)
      .mockResolvedValueOnce([first])
      .mockRejectedValue(new ApiError(401, 'Nope'))
    await start()
    await tick()
    expect(screen.getByText('Login screen')).toBeInTheDocument()
    vi.useRealTimers()
  })
  it('stops refreshing after leaving the page', async () => {
    vi.mocked(getConversations).mockResolvedValue([first])
    const view = await start()
    view.unmount()
    await tick()
    expect(getConversations).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
