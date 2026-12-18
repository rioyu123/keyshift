// @vitest-environment jsdom
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { App } from '../src/main'

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw Error('The walkthrough must stay offline')
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const next = () =>
  screen.getByRole('button', {
    name: /Try a safer setup|Move 1 vote to Ava|Replay the loss|Start again/i,
  })
const expectVotes = (n: number) => {
  const status = screen.getByRole('status')
  expect(status.querySelector('h2 b')?.textContent).toBe(String(n))
  const gates = Array.from(status.querySelectorAll('.story-rule'), (el) =>
    el.getAttribute('data-pass'),
  )
  expect(gates).toEqual([String(n >= 2), String(n >= 3)])
}
it('teaches payment and permission checks without a wallet or network', () => {
  render(<App />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Maya')
  expectVotes(2)
  fireEvent.click(next())
  expectVotes(4)
  fireEvent.click(next())
  expectVotes(4)
  expect(screen.queryByRole('switch')).toBeNull()
  fireEvent.click(next())
  expectVotes(3)
  fireEvent.click(next())
  expectVotes(2)
  expect(fetch).not.toHaveBeenCalled()
})
it('counts each phone once in all 16 prepared combinations', () => {
  render(<App />)
  fireEvent.click(next())
  fireEvent.click(next())
  fireEvent.click(next())
  const phones = screen.getAllByRole('switch')
  expect(phones.length).toBe(4)
  fireEvent.click(screen.getByRole('button', { name: 'Compare setups' }))
  const table = screen.getByRole('table')
  const verdict = (n: number, threshold: number) =>
    n >= threshold ? 'Yes' : threshold - n + ' short'
  for (let mask = 0; mask < 16; mask++) {
    phones.forEach((el, i) => {
      if (el.getAttribute('aria-checked') !== String(!!(mask & (1 << i)))) fireEvent.click(el)
    })
    if ([7, 11, 13, 14].includes(mask)) {
      const name = ['Maya', 'Leo', 'Sam', 'Ava'].find((_, i) => !(mask & (1 << i)))
      const heading = screen.getByRole('heading', { level: 1 }).textContent
      expect(heading).toBe(name === 'Maya' ? 'Same loss, 3 votes left.' : name + ' is offline.')
    }
    const newVotes = mask.toString(2).split('1').length - 1
    const oldVotes = (mask & 1 ? 2 : 0) + (mask & 2 ? 1 : 0) + (mask & 4 ? 1 : 0)
    expectVotes(newVotes)
    const example = screen.getByText('What changes for Maya?').parentElement?.textContent || ''
    if (newVotes < 2) expect(example).toContain('No available pair')
    else if (newVotes === 4) expect(example).toContain('Any two teammates')
    else if (newVotes === 3) {
      const names = ['Maya', 'Leo', 'Sam', 'Ava'].filter((_, i) => mask & (1 << i))
      expect(example).toContain(
        'Any two of ' + names[0] + ', ' + names[1] + ' and ' + names[2] + ' can pay.',
      )
    } else {
      const pair = example.split('alone. ')[1].split(' can pay')[0].split(' and ')
      expect(new Set(pair).size).toBe(2)
      for (const name of pair) {
        const index = ['Maya', 'Leo', 'Sam', 'Ava'].indexOf(name)
        expect(index).toBeGreaterThanOrEqual(0)
        expect(mask & (1 << index)).toBeTruthy()
      }
    }
    expect(Array.from(table.querySelectorAll('td'), (cell) => cell.textContent)).toEqual([
      String(oldVotes),
      String(newVotes),
      verdict(oldVotes, 2),
      verdict(newVotes, 2),
      verdict(oldVotes, 3),
      verdict(newVotes, 3),
    ])
  }
  expect(fetch).not.toHaveBeenCalled()
})
it('never skips the explanation after a double tap and lets keyboard users go on', () => {
  render(<App />)
  vi.spyOn(performance, 'now').mockReturnValue(350)
  fireEvent.click(next(), { detail: 1 })
  fireEvent.click(next(), { detail: 1 })
  expectVotes(4)
  fireEvent.click(next(), { detail: 0 })
  expectVotes(4)
  fireEvent.click(next(), { detail: 0 })
  expectVotes(3)
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expectVotes(4)
})
it('shows the departing vote in transit until it reaches Ava', () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 24, 24))
  const token = { cancel: vi.fn(), onfinish: null as null | (() => void) }
  const original = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value: vi.fn().mockReturnValueOnce(token).mockReturnValue({ cancel: vi.fn() }),
  })
  try {
    render(<App />)
    fireEvent.click(next())
    fireEvent.click(next())
    expect(next().textContent).toContain('Move 1 vote to Ava')
    expect(screen.getByText('Ava').parentElement?.textContent).toBe('Ava0 votes')
    expect(screen.getByText('Maya').parentElement?.textContent).toBe('Maya1 vote')
    fireEvent.click(next())
    expect(screen.queryByRole('switch')).toBeNull()
    act(() => token.onfinish!())
    expect(screen.getByText('Ava').parentElement?.textContent).toBe('Ava1 vote')
    expect(screen.getByText('Maya').parentElement?.textContent).toBe('Maya1 vote')
    expect(screen.getByText('Four phones, one vote each.')).toBeTruthy()
    expect(next().textContent).toContain('Replay the loss')
    expect(screen.getByText('Lose any phone and keep 3 votes.')).toBeTruthy()
    fireEvent.click(next())
    expect(screen.getByText('Try losing Leo’s phone too.')).toBeTruthy()
  } finally {
    if (original) Object.defineProperty(Element.prototype, 'animate', original)
    else Reflect.deleteProperty(Element.prototype, 'animate')
  }
})
