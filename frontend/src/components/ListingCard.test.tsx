import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ListingCard } from './ListingCard'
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
  onDelete?: () => void,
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

  it('does not render edit or delete buttons when the handlers are not provided', () => {
    renderCard()

    expect(
      screen.queryByRole('button', { name: 'Delete' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Edit' })
    ).not.toBeInTheDocument()
  })

  it('calls onDelete without navigating', async () => {
    const user = userEvent.setup()
    const handleDelete = vi.fn()

    renderCard(undefined, handleDelete)
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(handleDelete).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('location')).toHaveTextContent('/feed')
  })

  it('calls onEdit without navigating', async () => {
    const user = userEvent.setup()
    const handleEdit = vi.fn()

    renderCard(handleEdit)
    await user.click(screen.getByRole('button', { name: 'Edit' }))

    expect(handleEdit).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('location')).toHaveTextContent('/feed')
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
})
