import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ListingThumbnail } from './ListingThumbnail'

describe('ListingThumbnail', () => {
  it('labels the placeholder with the category', () => {
    render(<ListingThumbnail category="ELECTRONICS" />)

    expect(
      screen.getByRole('img', { name: 'Electronics listing' })
    ).toBeInTheDocument()
  })

  it('renders the photo when imageUrl is set', () => {
    const url = 'https://images.unsplash.com/photo-1?w=800'
    const { container } = render(
      <ListingThumbnail
        category="ELECTRONICS"
        imageUrl={url}
        itemName="Mini Fridge"
      />
    )
    expect(screen.getByRole('img', { name: 'Mini Fridge' })).toHaveAttribute(
      'src',
      url
    )
    expect(screen.getByRole('img', { name: 'Mini Fridge' })).toHaveClass(
      'absolute',
      'inset-0',
      'object-contain'
    )
    expect(container.firstChild).toHaveClass('aspect-[4/3]')
  })

  it('keeps the category placeholder when imageUrl is null', () => {
    render(<ListingThumbnail category="ELECTRONICS" imageUrl={null} />)
    expect(
      screen.getByRole('img', { name: 'Electronics listing' })
    ).toBeInTheDocument()
  })

  it('falls back to the category icon when the image fails to load', () => {
    const url = 'https://images.unsplash.com/photo-1?w=800'
    render(
      <ListingThumbnail
        category="ELECTRONICS"
        imageUrl={url}
        itemName="Mini Fridge"
      />
    )
    fireEvent.error(screen.getByRole('img', { name: 'Mini Fridge' }))
    expect(
      screen.getByRole('img', { name: 'Electronics listing' })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('img', { name: 'Mini Fridge' })
    ).not.toBeInTheDocument()
  })

  it('clips the photo so a tall picture cannot stretch the 4:3 frame', () => {
    render(
      <ListingThumbnail
        category="FURNITURE"
        imageUrl="https://example.com/tall.jpg"
        itemName="Tall photo"
      />
    )
    expect(
      screen.getByRole('img', { name: 'Tall photo' }).parentElement
    ).toHaveClass('aspect-[4/3]', 'overflow-hidden')
  })

  it('fills the space around the whole photo with a blurred copy of it', () => {
    const url = 'https://example.com/tall.jpg'
    const { container } = render(
      <ListingThumbnail
        category="FURNITURE"
        imageUrl={url}
        itemName="Tall photo"
      />
    )

    const backdrop = container.querySelector('img[aria-hidden="true"]')
    expect(backdrop).toHaveAttribute('src', url)
    expect(backdrop).toHaveAttribute('alt', '')
    expect(backdrop).toHaveClass(
      'absolute',
      'inset-0',
      'object-cover',
      'blur-xl'
    )
  })

  it('removes the blurred copy too when the photo fails to load', () => {
    const { container } = render(
      <ListingThumbnail
        category="FURNITURE"
        imageUrl="https://example.com/broken.jpg"
        itemName="Broken photo"
      />
    )
    fireEvent.error(screen.getByRole('img', { name: 'Broken photo' }))

    expect(container.querySelectorAll('img')).toHaveLength(0)
    expect(
      screen.getByRole('img', { name: 'Furniture listing' })
    ).toBeInTheDocument()
  })
})
