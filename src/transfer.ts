// The moving vote stays in the roster's coordinate space, even on a scrolled phone.
type Origin = { vote: DOMRect; retained: DOMRect }
export function captureVote(roster: HTMLDivElement | null): Origin | null {
  const vote = roster?.querySelector('.story-person:first-child .story-votes i:last-child')
  if (!roster || !vote || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches)
    return null
  const bounds = vote.getBoundingClientRect()
  if (!bounds.width) return null
  return {
    vote: bounds,
    retained: roster.querySelector('.story-votes i')!.getBoundingClientRect(),
  }
}

export function deliverVote(roster: HTMLDivElement, origin: Origin, done: () => void) {
  const people = Array.from(roster.querySelectorAll<HTMLElement>('.story-person'))
  const avatar = people[3]
  const coin = avatar?.querySelector<HTMLElement>('.story-votes i')
  if (!coin?.animate || people.length !== 4) {
    done()
    return
  }
  const slot = coin.parentElement!.getBoundingClientRect()
  const tray = roster.getBoundingClientRect()
  const cx = (b: DOMRect) => b.x + b.width / 2
  const cy = (b: DOMRect) => b.y + b.height / 2
  const frames: Animation[] = []
  const move = (x: number, y: number, k = 1) =>
    'translate3d(' + (x - cx(slot)) + 'px,' + (y - cy(slot)) + 'px,0) scale(' + k + ')'
  const row = people[0].getBoundingClientRect()
  const grid = people[1].getBoundingClientRect().x > row.x + row.width * 0.5
  const lane = grid ? (row.bottom + people[2].getBoundingClientRect().top) / 2 : tray.right - 23
  // Use the gap between rows on mobile. On desktop route around the outside edge.
  const x = cx(slot),
    y = cy(slot),
    initial = origin.vote
  const path = grid
    ? [
        { transform: move(cx(initial), cy(initial), initial.width / slot.width), offset: 0 },
        { transform: move(cx(row) + row.width * 0.4, lane, 1.08), offset: 0.28 },
        { transform: move(x - 34, lane, 1.09), offset: 0.7 },
        { transform: move(x - 6, y - 22, 1.03), offset: 0.84 },
        { transform: move(x, y), offset: 1 },
      ]
    : [
        { transform: move(cx(initial), cy(initial)), offset: 0 },
        ...Array.from({ length: 19 }, (_, j) => {
          const k = (j + 1) / 20
          return {
            transform: move(
              cx(initial) +
                (x - cx(initial)) * k +
                (lane - (x + cx(initial)) / 2) * Math.sin(k * Math.PI) ** 0.65,
              cy(initial) + (y - cy(initial)) * (0.5 - 0.5 * Math.cos(Math.PI * k)),
              1 + 0.12 * Math.sin(k * Math.PI),
            ),
            offset: k,
          }
        }),
        { transform: move(x, y), offset: 1 },
      ]
  const timing = {
    duration: 530,
    delay: 45,
    easing: 'cubic-bezier(.28,.09,.69,.87)',
    fill: 'backwards' as const,
  }
  const token = coin.animate(path, timing)
  frames.push(token)
  // Keep the first vote in place until the second clears Maya's row.
  const keep = people[0].querySelector<HTMLElement>('.story-votes i')!
  const target = keep.getBoundingClientRect()
  const dx = cx(origin.retained) - cx(target)
  const dy = cy(origin.retained) - cy(target)
  frames.push(
    keep.animate(
      [
        {
          transform:
            'translate(' +
            dx +
            'px,' +
            dy +
            'px) scale(' +
            origin.retained.width / target.width +
            ')',
        },
        { transform: 'none' },
      ],
      { duration: 270, delay: 195, fill: 'backwards', easing: 'ease-out' },
    ),
  )
  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)')
  function finish() {
    cleanup()
    done()
  }
  function cleanup() {
    token.onfinish = token.oncancel = null
    quiet.removeEventListener('change', finish)
    window.removeEventListener('resize', finish)
    frames.forEach((a) => a.cancel())
  }
  token.onfinish = token.oncancel = finish
  quiet.addEventListener('change', finish)
  window.addEventListener('resize', finish)
  return cleanup
}
