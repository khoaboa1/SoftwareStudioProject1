import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { IconButton } from './IconButton'
function renderButton() {
  const onClick = vi.fn()
  render(
    <>
      <IconButton
        label="Edit Desk Lamp"
        tooltip="Edit"
        icon={<svg />}
        onClick={onClick}
      />
      <button type="button">Next</button>
    </>
  )
  const button = screen.getByRole('button', { name: 'Edit Desk Lamp' })
  return { onClick, button }
}
// jsdom never matches :focus-visible, so say what a browser would answer.
function stubFocusVisible(element: Element, visible: boolean) {
  const original = element.matches.bind(element)
  vi.spyOn(element, 'matches').mockImplementation((selector: string) =>
    selector === ':focus-visible' ? visible : original(selector)
  )
}
describe('IconButton', () => {
  it('is named by its label and hides the tooltip from screen readers', async () => {
    const { button } = renderButton()
    await userEvent.setup().hover(button)
    expect(
      screen.getByText('Edit').closest('[aria-hidden="true"]')
    ).not.toBeNull()
    expect(button).not.toHaveAccessibleDescription()
  })
  it('shows the tooltip only while hovered', async () => {
    const user = userEvent.setup()
    const { button } = renderButton()
    expect(screen.queryByText('Edit')).not.toBeInTheDocument()
    await user.hover(button)
    expect(screen.getByText('Edit')).toBeInTheDocument()
    await user.unhover(button)
    expect(screen.queryByText('Edit')).not.toBeInTheDocument()
  })
  it('stays open while the pointer is on the tooltip', async () => {
    const { button } = renderButton()
    await userEvent.setup().hover(button)
    const tooltip = screen.getByText('Edit')
    // user-event omits relatedTarget, which browsers set when moving between elements.
    fireEvent.pointerOut(button, { relatedTarget: tooltip })
    fireEvent.pointerOver(tooltip, { relatedTarget: button })
    expect(screen.getByText('Edit')).toBeInTheDocument()
  })
  it('shows on keyboard focus and hides on blur', async () => {
    const user = userEvent.setup()
    const { button } = renderButton()
    stubFocusVisible(button, true)
    await user.tab()
    expect(button).toHaveFocus()
    expect(screen.getByText('Edit')).toBeInTheDocument()
    await user.tab()
    expect(screen.queryByText('Edit')).not.toBeInTheDocument()
  })
  it('stays closed when focus is not keyboard focus', () => {
    const { button } = renderButton()
    stubFocusVisible(button, false)
    fireEvent.focus(button)
    expect(screen.queryByText('Edit')).not.toBeInTheDocument()
  })
  it('closes on Escape without moving focus or clicking', async () => {
    const user = userEvent.setup()
    const { button, onClick } = renderButton()
    stubFocusVisible(button, true)
    await user.tab()
    await user.keyboard('{Escape}')
    expect(screen.queryByText('Edit')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
    expect(onClick).not.toHaveBeenCalled()
  })
  it('opens again on the next hover after Escape', async () => {
    const user = userEvent.setup()
    const { button } = renderButton()
    await user.hover(button)
    await user.keyboard('{Escape}')
    expect(screen.queryByText('Edit')).not.toBeInTheDocument()
    await user.unhover(button)
    await user.hover(button)
    expect(screen.getByText('Edit')).toBeInTheDocument()
  })
  it('ignores touch pointers but not the mouse', () => {
    const { button } = renderButton()
    fireEvent.pointerOver(button, { pointerType: 'touch' })
    expect(screen.queryByText('Edit')).not.toBeInTheDocument()
    fireEvent.pointerOut(button, { pointerType: 'touch' })
    fireEvent.pointerOver(button, { pointerType: 'mouse' })
    expect(screen.getByText('Edit')).toBeInTheDocument()
  })
  it('calls onClick and forwards focus handlers', async () => {
    const onFocus = vi.fn()
    const onBlur = vi.fn()
    const onClick = vi.fn()
    render(
      <IconButton
        label="Delete Desk Lamp"
        tooltip="Delete"
        icon={<svg />}
        onClick={onClick}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Delete Desk Lamp' }))
    await user.tab()
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onBlur).toHaveBeenCalledTimes(1)
  })
})
