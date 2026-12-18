// @vitest-environment jsdom
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import LidTest from '../src/LidTest'

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw Error('Unexpected fetch')
    }),
  )
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const check = (n: number, keys: string) => {
  const announcement = screen.getByRole('status').textContent!
  expect(announcement).toContain(n + ' of 3 usable')
  expect(screen.getByText('2 needed')).toBeTruthy()
  expect(screen.getByText(keys)).toBeTruthy()
}
it('replays the same lost device with the same signing threshold and different custody', () => {
  render(<LidTest film={false} openSimulator={() => {}} />)
  check(3, 'Ready to pay')
  click('Lose the laptop')
  check(1, 'Payment blocked')
  expect(screen.getByText(/Laptop holds B and C, offline/)).toBeTruthy()
  click('Rewind before the loss')
  click('Move C to backup phone')
  check(3, 'Ready to pay')
  click('Back')
  click('Move C to backup phone')
  click('Lose the laptop again')
  check(2, 'A + C can pay')
  expect(screen.getByText(/Laptop holds B, offline/)).toBeTruthy()
  expect(screen.getByRole('link', { name: /Maya’s team drill/ }).getAttribute('href')).toBe(
    '#story',
  )
  click('Replay drill')
  check(3, 'Ready to pay')
  expect(fetch).not.toHaveBeenCalled()
})
it('supports direct controls, backtracking and keyboard restart', () => {
  render(<LidTest film={false} openSimulator={() => {}} />)
  click('Simulate laptop loss')
  click('Rewind before the loss')
  click('Back')
  check(1, 'Payment blocked')
  click('Rewind before the loss')
  click('Place C here')
  click('Simulate laptop loss')
  check(2, 'A + C can pay')
  fireEvent.keyDown(window, { key: 'r' })
  expect(screen.getByText('Three keys on two devices')).toBeTruthy()
})
it('connects the optional example to the simulator and team walkthrough', () => {
  render(<LidTest film={false} openSimulator={() => {}} />)
  expect(screen.getByRole('link', { name: /Simulator/ }).getAttribute('href')).toBe('#lab')
  expect(screen.getByRole('link', { name: /Team drill/ }).getAttribute('href')).toBe('#story')
  expect(screen.getByRole('link', { name: /Watch/ }).getAttribute('href')).toBe('#film')
})
