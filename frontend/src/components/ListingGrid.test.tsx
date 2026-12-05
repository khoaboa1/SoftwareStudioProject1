import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ListingGrid } from './ListingGrid'

describe('ListingGrid', () => {
  it('fits as many columns of at least 14rem as its width allows', () => {
    render(
      <ListingGrid>
        <p>First listing</p>
      </ListingGrid>
    )

    const grid = screen.getByText('First listing').parentElement
    expect(grid).toHaveClass(
      'grid',
      'gap-4',
      'grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))]'
    )
    expect(grid?.className).not.toMatch(/(sm|lg|xl):grid-cols/)
  })
})
