import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ListingCard } from './ListingCard'
import { ApiError } from '../services/httpClient'
import type { Listing } from '../services/listingService'

const listing: Listing = {
  id: 1,
  itemName: 'Desk Lamp',
  description: 'Works great',
  price: 10,
  condition: 'GOOD',
  category: 'FURNITURE',
  sellerId: 7,
  sellerName: 'Jane Doe',
  createdAt: '2026-01-01T00:00:00Z',
}

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

function renderCard(
  onEdit?: () => void,
  onDelete?: () => Promise<void>,
  overrides: Partial<Listing> = {},
  onMessage?: () => void
) {
  return render(
    <MemoryRouter initialEntries={['/feed']}>
      <ListingCard
        listing={{ ...listing, ...overrides }}
        onEdit={onEdit}
        onDelete={onDelete}
        onMessage={onMessage}
      />
      <LocationProbe />
    </MemoryRouter>
  )
}

describe('ListingCard', () => {
  it('shows the listing photo when imageUrl is present', () => {
    const url = 'https://images.unsplash.com/photo-1?w=800'
    renderCard(undefined, undefined, { imageUrl: url })
    expect(screen.getByRole('img', { name: 'Desk Lamp' })).toHaveAttribute(
      'src',
      url
    )
  })
  it('renders the listing details', () => {
    renderCard()

    expect(screen.getByText('Desk Lamp')).toBeInTheDocument()
    expect(screen.queryByText('Works great')).not.toBeInTheDocument()
    expect(screen.getByText('$10.00')).toBeInTheDocument()
    expect(screen.getByText('Furniture')).toBeInTheDocument()
    expect(screen.getByText('Good')).toBeInTheDocument()
    expect(screen.getByText(/Jane Doe/)).toBeInTheDocument()
  })

  it('links the card to the listing detail page', () => {
    renderCard()

    expect(screen.getByRole('link', { name: 'Desk Lamp' })).toHaveAttribute(
      'href',
      '/listings/1'
    )
  })

  it('renders no owner controls or dim layer without handlers', () => {
    renderCard()
    expect(
      within(screen.getByRole('article')).queryAllByRole('button')
    ).toHaveLength(0)
    expect(screen.queryByTestId('listing-card-dim')).not.toBeInTheDocument()
  })

  it('shows pencil and trash buttons named after the listing on own cards', () => {
    renderCard(vi.fn(), vi.fn())
    expect(
      screen.getByRole('button', { name: 'Edit Desk Lamp' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Delete Desk Lamp' })
    ).toBeInTheDocument()
    expect(screen.getByTestId('listing-card-dim')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    expect(screen.getByTestId('listing-card-dim')).toHaveClass(
      'pointer-events-none',
      'group-hover:bg-zinc-950/40'
    )
  })

  it('hides the icons only where hover can bring them back', () => {
    renderCard(vi.fn(), vi.fn())
    const actions = screen.getByTestId('listing-card-actions')
    expect(actions).toHaveClass(
      '[@media(hover:hover)]:opacity-0',
      'group-hover:opacity-100',
      'group-has-focus-visible:opacity-100'
    )
    expect(actions).not.toHaveClass('opacity-0')
  })

  it('shows a tooltip when hovering an icon', async () => {
    const user = userEvent.setup()
    renderCard(vi.fn(), vi.fn())
    await user.hover(screen.getByRole('button', { name: 'Edit Desk Lamp' }))
    expect(screen.getByText('Edit')).toBeInTheDocument()
    await user.hover(screen.getByRole('button', { name: 'Delete Desk Lamp' }))
    expect(screen.getByText('Delete')).toBeInTheDocument()
    expect(screen.queryByText('Edit')).not.toBeInTheDocument()
  })

  it('calls onEdit without navigating', async () => {
    const handleEdit = vi.fn()
    renderCard(handleEdit)
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Edit Desk Lamp' }))
    expect(handleEdit).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('location')).toHaveTextContent('/feed')
  })

  it('asks for confirmation before deleting', async () => {
    const handleDelete = vi.fn().mockResolvedValue(undefined)
    renderCard(undefined, handleDelete)
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Delete Desk Lamp' }))
    expect(handleDelete).not.toHaveBeenCalled()
    expect(
      screen.getByRole('group', { name: 'Delete this listing?' })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(
      screen.queryByRole('button', { name: 'Delete Desk Lamp' })
    ).not.toBeInTheDocument()
  })

  it('deletes after confirming, without navigating', async () => {
    const user = userEvent.setup()
    const handleDelete = vi.fn().mockResolvedValue(undefined)
    renderCard(undefined, handleDelete)
    await user.click(screen.getByRole('button', { name: 'Delete Desk Lamp' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(handleDelete).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('location')).toHaveTextContent('/feed')
  })

  it('keeps the listing on Cancel and returns focus to the trash button', async () => {
    const user = userEvent.setup()
    const handleDelete = vi.fn().mockResolvedValue(undefined)
    renderCard(undefined, handleDelete)
    await user.click(screen.getByRole('button', { name: 'Delete Desk Lamp' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(handleDelete).not.toHaveBeenCalled()
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Delete Desk Lamp' })
    ).toHaveFocus()
  })

  it('closes the confirmation on Escape', async () => {
    const user = userEvent.setup()
    const handleDelete = vi.fn().mockResolvedValue(undefined)
    renderCard(undefined, handleDelete)
    await user.click(screen.getByRole('button', { name: 'Delete Desk Lamp' }))
    await user.keyboard('{Escape}')
    expect(handleDelete).not.toHaveBeenCalled()
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Delete Desk Lamp' })
    ).toHaveFocus()
  })

  it('shows a delete error inside the card', async () => {
    const user = userEvent.setup()
    const handleDelete = vi
      .fn()
      .mockRejectedValue(new ApiError(500, 'Server down'))
    renderCard(undefined, handleDelete)
    await user.click(screen.getByRole('button', { name: 'Delete Desk Lamp' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(
      await within(screen.getByRole('article')).findByText('Server down')
    ).toBeInTheDocument()
    expect(screen.getByRole('group')).toBeInTheDocument()
  })

  it('shows a Message button when onMessage is given and calls it without navigating', async () => {
    const user = userEvent.setup()
    const onMessage = vi.fn()

    renderCard(undefined, undefined, {}, onMessage)
    await user.click(
      screen.getByRole('button', { name: 'Message seller about Desk Lamp' })
    )

    expect(onMessage).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('location')).toHaveTextContent('/feed')
  })

  it('hides the Message button when onMessage is not given', () => {
    renderCard()

    expect(
      screen.queryByRole('button', { name: /Message seller about/ })
    ).not.toBeInTheDocument()
  })

  describe('verified seller badge', () => {
    it('shows the Verified Student badge beside the seller when sellerVerified is true', () => {
      renderCard(undefined, undefined, { sellerVerified: true })

      const badge = screen.getByText('Verified Student')
      expect(screen.getByTestId('listing-seller')).toContainElement(badge)
      expect(screen.getByTestId('listing-seller')).toHaveTextContent('Jane Doe')
    })

    it('does not show the badge when sellerVerified is false', () => {
      renderCard(undefined, undefined, { sellerVerified: false })

      expect(screen.queryByText('Verified Student')).not.toBeInTheDocument()
    })

    it('does not show the badge when sellerVerified is missing (legacy payload)', () => {
      renderCard()

      expect(screen.queryByText('Verified Student')).not.toBeInTheDocument()
    })

    it('does not show the badge when sellerVerified is null', () => {
      renderCard(undefined, undefined, { sellerVerified: null })

      expect(screen.queryByText('Verified Student')).not.toBeInTheDocument()
    })

    it('does not show the badge for a non-boolean truthy sellerVerified value', () => {
      renderCard(undefined, undefined, {
        sellerVerified: 'true' as unknown as boolean,
      })

      expect(screen.queryByText('Verified Student')).not.toBeInTheDocument()
    })

    it('keeps the card link name unchanged when verified', () => {
      renderCard(undefined, undefined, { sellerVerified: true })

      expect(screen.getByRole('link', { name: 'Desk Lamp' })).toHaveAttribute(
        'href',
        '/listings/1'
      )
    })
  })

  it('shows the status badge for a sold listing', () => {
    renderCard(undefined, undefined, { status: 'SOLD' })
    expect(screen.getByText('Sold')).toBeInTheDocument()
  })

  it('shows no status badge for an available listing', () => {
    renderCard(undefined, undefined, { status: 'ACTIVE' })
    expect(screen.queryByText('Available')).not.toBeInTheDocument()
    expect(screen.queryByText('Sold')).not.toBeInTheDocument()
    expect(screen.queryByText('Pending')).not.toBeInTheDocument()
  })

  it('draws a high-contrast outline and darker text', () => {
    renderCard()
    expect(screen.getByRole('article')).toHaveClass('border-zinc-400')
    expect(screen.getByRole('article')).not.toHaveClass('border-zinc-200')
    expect(screen.getByRole('heading', { name: 'Desk Lamp' })).toHaveClass(
      'font-bold',
      'text-zinc-950'
    )
    expect(screen.getByText('$10.00')).toHaveClass(
      'font-bold',
      'text-accent-800'
    )
    expect(screen.getByText('Furniture')).toHaveClass(
      'font-semibold',
      'text-accent-900'
    )
    expect(screen.getByText('Good')).toHaveClass(
      'font-semibold',
      'text-zinc-800'
    )
    expect(screen.getByText(/Jane Doe/)).toHaveClass(
      'font-medium',
      'text-zinc-600'
    )
    expect(screen.getByText(/Jane Doe/)).not.toHaveClass('text-zinc-400')
  })

  it('keeps its layers inside the card so page dropdowns stay above them', () => {
    renderCard(vi.fn(), vi.fn())
    expect(screen.getByRole('article')).toHaveClass('isolate')
  })

  it('wraps a long word in the title so the price stays inside the card', () => {
    renderCard(undefined, undefined, { itemName: 'Refrigerator/Freezer' })
    expect(
      screen.getByRole('heading', { name: 'Refrigerator/Freezer' })
    ).toHaveClass('min-w-0', 'break-words')
  })
})
