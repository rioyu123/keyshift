// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { App } from '../src/main'
import { keys, original } from '../src/model'
import { Keypair } from '@stellar/stellar-sdk/base'
import { webcrypto } from 'node:crypto'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  window.scrollTo = () => {}
  HTMLElement.prototype.scrollIntoView = () => {}
  HTMLElement.prototype.hasPointerCapture = () => false
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})
beforeEach(() => window.history.replaceState(null, '', '#lab'))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const field = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
async function load(key = keys.Owner) {
  render(<App />)
  click('Load account')
  field('Public address', key)
  click('Load from Testnet')
  await screen.findByRole('button', { name: 'Start check-in' })
}
const sample = (master = keys.Owner) => ({
  account_id: master,
  thresholds: { low_threshold: 1, med_threshold: 2, high_threshold: 3 },
  signers: original.signers.map((s) => ({
    key: s.master ? master : s.id,
    weight: s.weight,
    type: 'ed25519_public_key',
  })),
})
describe('browser workflows', () => {
  it('shows a lit conductor only for authorized outcomes and labels draft changes', () => {
    const { container } = render(<App />)
    const paths = () =>
      [...container.querySelectorAll('.outgoing > g')].map((el) =>
        el.classList.contains('conducting'),
      )
    expect(paths()).toEqual([true, false])
    expect(screen.getByRole('img', { name: /2 of 4 assumed weight/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Owner available' }))
    expect(paths()).toEqual([true, true])
    click('Proposed')
    expect(screen.getByText('Demo · No wallet')).toBeTruthy()
    expect(screen.getByText('After approval · 1')).toBeTruthy()
    expect(screen.getByText('Weight 2 → 1')).toBeTruthy()
    expect(button('Proposed').getAttribute('aria-pressed')).toBe('true')
  })
  it('keeps a double tap on See plan from simulating a return', () => {
    render(<App />)
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    fireEvent.click(button('See plan'), { detail: 1 })
    now.mockReturnValue(1160)
    fireEvent.click(button('Simulate return'), { detail: 1 })
    const owner = screen.getByRole('switch', { name: 'Owner available' })
    expect(owner.getAttribute('aria-checked')).toBe('false')
    now.mockReturnValue(1400)
    fireEvent.click(button('Simulate return'), { detail: 1 })
    expect(owner.getAttribute('aria-checked')).toBe('true')
  })
  it('lets the keyboard activate the new action immediately', () => {
    render(<App />)
    fireEvent.click(button('See plan'), { detail: 1 })
    fireEvent.click(button('Simulate return'), { detail: 0 })
    const owner = screen.getByRole('switch', { name: 'Owner available' })
    expect(owner.getAttribute('aria-checked')).toBe('true')
  })
  it('separates what a proposed key can do from who can approve its addition', () => {
    const { container } = render(<App />)
    const notice = () => container.querySelector('.verdict')!.textContent
    const arc = () => container.querySelector('.arc')!.getAttribute('stroke-dasharray')
    expect(arc()).toBe('50 100')
    expect(container.querySelector('.deficit')).toBeTruthy()
    click('See plan')
    expect(parseFloat(arc()!)).toBeCloseTo((2 / 3) * 100)
    expect(
      screen.getByRole('img', { name: /Approval now: 2 of 4 available weight, 3 required/ }),
    ).toBeTruthy()
    expect(screen.getByText('Weight 3')).toBeTruthy()
    expect(screen.getAllByText('Would pass')).toHaveLength(2)
    expect(container.querySelectorAll('.wires .prospective')).toHaveLength(1)
    expect(container.querySelector('.prospective .pulse')).toBeNull()
    expect(notice()).toContain('Cannot adopt now · Weight 2, need 3')
    expect(container.querySelector('.deficit')).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Owner available' }))
    expect(notice()).toContain('Can adopt now · Weight 4, need 3')
    fireEvent.click(screen.getByRole('switch', { name: 'Reserve available' }))
    expect(notice()).toContain('Can adopt now')
    expect(arc()).toBe('100 100')
    expect(screen.getByText('Weight 3')).toBeTruthy()
  })
  it('restores only the missing demo owner without adopting the proposal', () => {
    const { container } = render(<App />)
    click('See plan')
    expect(container.querySelector('.gauge')?.textContent).toContain('2 / 3')
    click('Simulate return')
    expect(screen.getByText('Weight 4')).toBeTruthy()
    expect(container.querySelector('.verdict')?.textContent).toContain('Can adopt now')
    click('Current')
    expect(screen.getAllByRole('switch')).toHaveLength(3)
    expect(
      screen.getByRole('switch', { name: 'Owner available' }).getAttribute('aria-checked'),
    ).toBe('true')
  })
  it('separates the device result from current approval and sizes menus to both setups', () => {
    render(<App />)
    click('Policy test')
    expect(screen.getByText('Only the proposed setup meets your goals.')).toBeTruthy()
    expect(screen.getAllByText('Weight for 2 devices')).toHaveLength(2)
    expect(screen.getAllByText('Weight for 3 devices')).toHaveLength(2)
    const trigger = screen.getByRole('combobox', { name: 'Minimum to pay' })
    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(screen.getAllByRole('option')).toHaveLength(4)
    fireEvent.click(screen.getByRole('option', { name: '4 devices' }))
    expect(screen.getByText('Neither setup meets your goals.')).toBeTruthy()
  })
  it('makes the source of approval distinct from device loss targets', () => {
    render(<App />)
    click('Policy test')
    expect(screen.getByText('Current weight 2 · Need 3')).toBeTruthy()
    expect(screen.getByText('Gap of 2')).toBeTruthy()
    expect(screen.getByText('Target 3')).toBeTruthy()
  })
  it('copies a full public receipt hash after displaying its short form', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<App />)
    click('Testnet evidence')
    const copy = (await screen.findAllByRole('button', { name: /Copy transaction hash/ }))[0]
    const hash = copy.getAttribute('aria-label')!.split(' ').pop()
    fireEvent.click(copy)
    await screen.findByText('Copied')
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    expect(writeText).toHaveBeenCalledWith(hash)
  })
  it('explains a shared 2-of-3 failure entirely offline and preserves the rehearsal', () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    render(<App />)
    click('See plan')
    click('Try a 60-second drill')
    click('Lose one laptop key')
    expect(screen.getByText('2 of 3 keys available · Can pay and change signers')).toBeTruthy()
    click('Lose the laptop')
    expect(screen.getByText('1 of 3 keys available · Both actions blocked')).toBeTruthy()
    click('Try an independent device')
    expect(screen.getByText('2 of 3 keys available · Can pay and change signers')).toBeTruthy()
    click('Back to rehearsal')
    expect(button('Put Backup and Reserve on one laptop')).toBeTruthy()
    expect(fetch).not.toHaveBeenCalled()
  })
  it('builds a two-operation replacement and discards it when timing changes', async () => {
    const row = {
      ...sample(),
      sequence: '20',
      subentry_count: 2,
      num_sponsoring: 0,
      num_sponsored: 0,
      balances: [{ asset_type: 'native', balance: '5.0000000', selling_liabilities: '0.0000000' }],
    }
    const ledger = {
      base_fee_in_stroops: 100,
      base_reserve_in_stroops: 5000000,
      sequence: 30,
      closed_at: new Date().toISOString(),
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        json: async () => (url.includes('/accounts/') ? row : { _embedded: { records: [ledger] } }),
      })),
    )
    await load()
    click('Proposed')
    click('Edit proposal')
    click('Remove Signer 2')
    field('Add a public signer to the draft', keys.Reserve)
    click('Add public key')
    await screen.findByRole('button', { name: /Remove GBITEY/ })
    click('Apply locally')
    fireEvent.click(await screen.findByText('Build unsigned XDR'))
    await screen.findByText('Atomic signer swap')
    expect(screen.getByText(/5000200 stroops/)).toBeTruthy()
    expect(screen.getByRole('radio', { name: '15 minutes', checked: true })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: '3 minutes' }))
    expect(screen.getByRole('radio', { name: '3 minutes', checked: true })).toBeTruthy()
    expect(screen.queryByText('Atomic signer swap')).toBeNull()
  })
  it('keeps a live account and its proposal through a device edit, then reverts the proposal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => sample() })),
    )
    await load()
    click('Proposed')
    click('Edit policy')
    field('Weight 1', '1')
    click('Apply locally')
    await screen.findByText('Review the transaction')
    click('Current')
    click('Edit policy')
    field('Device 2', 'Desk')
    field('Device 3', 'Desk')
    field('Name 1', 'Leader')
    click('Apply locally')
    expect(button('Start check-in')).toBeTruthy()
    expect(screen.getByText('Lose desk')).toBeTruthy()
    click('Proposed')
    expect(screen.getByText('Can the team adopt this change?')).toBeTruthy()
    click('Edit policy')
    click('Use current policy')
    click('Apply locally')
    expect(screen.getByText('Start with a copy of the current policy')).toBeTruthy()
    expect(screen.queryByText('Can the team adopt this change?')).toBeNull()
  })
  it('replays one shared device loss and rebuilds the archived preparation', async () => {
    render(<App />)
    click('See plan')
    fireEvent.click(await screen.findByText('Rebuild preparation from policy'))
    await screen.findByText(/Exact match · Ledger 6298289/)
    click('Put Backup and Reserve on one laptop')
    expect(screen.getByText(/Lose Laptop and the remaining weight is 2/)).toBeTruthy()
    click('Replay this loss')
    expect(screen.getAllByRole('switch', { checked: false })).toHaveLength(2)
  })
  it('protects check-ins from Escape and backdrop dismissal and supports explicit discard', async () => {
    vi.stubGlobal('crypto', webcrypto)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<App />)
    click('Practice check-in')
    fireEvent.click(await screen.findByText('Try Backup'))
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByText('Verified')
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    fireEvent.click(dialog)
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(within(dialog).getByText('Verified')).toBeTruthy()
    confirm.mockReturnValue(true)
    click('Close')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('discards a live result if the signing policy changes during the drill', async () => {
    vi.stubGlobal('crypto', webcrypto)
    const key = Keypair.random()
    const acct = sample(key.publicKey())
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => structuredClone(acct) })),
    )
    await load(key.publicKey())
    click('Start check-in')
    await screen.findByText('Copy message')
    const message = screen.getByRole('dialog').querySelector('pre')!.textContent!
    expect(message).toContain('Keyshift signer check-in')
    const signature = btoa(String.fromCharCode(...key.signMessage(message)))
    field('SEP-0053 signature', signature)
    acct.thresholds.high_threshold = 4
    click('Verify signature')
    await waitFor(() => expect(screen.getByText(/Check-ins cleared/)).toBeTruthy())
    expect(screen.queryByText('Verified')).toBeNull()
  })
})

it('compares limits and returns to the proposed rehearsal without mutating switches', () => {
  render(<App />)
  click('Policy test')
  expect(screen.getByText('The current team cannot adopt this proposal')).toBeTruthy()
  expect(screen.getByText('Meets goals')).toBeTruthy()
  const trigger = screen.getByRole('combobox', { name: 'Must survive losing' })
  fireEvent.keyDown(trigger, { key: 'Enter' })
  expect(screen.getAllByRole('option')).toHaveLength(5)
  fireEvent.click(screen.getByRole('option', { name: '2 devices' }))
  expect(screen.queryByText('Meets goals')).toBeNull()
  click('Reset goals')
  click('Review proposed keys')
  expect(screen.getByRole('switch', { name: 'Owner available' }).getAttribute('aria-checked')).toBe(
    'false',
  )
  click('Put Backup and Reserve on one laptop')
  click('Find feasible thresholds')
  expect(screen.getAllByText('Conflict')).toHaveLength(2)
})

it('can review both a partial and a complete signed change offline', async () => {
  render(<App />)
  click('See plan')
  fireEvent.click(await screen.findByRole('button', { name: 'Rebuild preparation from policy' }))
  click('Withhold last signature')
  expect(screen.getByText('Short by 1 · 2/3')).toBeTruthy()
  click('Check complete record')
  expect(screen.getByText('Required weight met · 3/3')).toBeTruthy()
})

it('keeps a typed G-address visible until it is added or cleared', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => sample() })),
  )
  await load()
  click('Proposed')
  click('Edit proposal')
  field('Add a public signer to the draft', keys.Reserve)
  click('Apply locally')
  expect(screen.getByRole('alert').textContent).toContain('Add public key')
  expect(screen.getByDisplayValue(keys.Reserve)).toBeTruthy()
  click('Add public key')
  await screen.findByLabelText('Name 4')
  click('Apply locally')
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('gives a fresh name to a signer added after an earlier removal', () => {
  render(<App />)
  click('Edit policy')
  click('Add simulated signer')
  click('Add simulated signer')
  click('Remove New signer 3')
  click('Add simulated signer')
  click('Apply locally')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('switch', { name: 'New signer 5 available' })).toBeTruthy()
})

it('offers a reversible comparison without changing any device labels', () => {
  render(<App />)
  click('See plan')
  click('Put Backup and Reserve on one laptop')
  click('Find feasible thresholds')
  fireEvent.click(screen.getAllByRole('button', { name: 'Can device separation fix this?' })[1])
  expect(screen.getByText('Minimum change · 1 key')).toBeTruthy()
  click('Review proposed keys')
  expect(screen.getByRole('button', { name: 'Separate the two keys' })).toBeTruthy()
})

it('recomputes device loss from practice responses while leaving the rehearsal untouched', async () => {
  vi.stubGlobal('crypto', webcrypto)
  render(<App />)
  click('See plan')
  click('Practice check-in')
  for (const name of ['Finance', 'Backup', 'Reserve']) {
    fireEvent.click(await screen.findByRole('button', { name: 'Try ' + name }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Try ' + name })).toBeNull())
  }
  expect(screen.getByText('Fewest additional check-ins · 1')).toBeTruthy()
  expect(screen.getByText(/One option is Owner/)).toBeTruthy()
  click('Try Owner')
  await screen.findByText('The replies cover both actions after the selected loss.')
})
