// Keep transient pointer motion outside React. The route owns one stage and all of its timers.
type Drag = {
  button: HTMLElement
  x: number
  y: number
  dx: number
  dy: number
  id: number
  moved: boolean
}
export function mountLid(main: HTMLElement, onStep: (n: number) => void) {
  const $ = (id: string) => main.querySelector<HTMLElement>('#' + id)!
  const stage = main.querySelector<HTMLElement>('.stage')!
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const reduced = () => motion?.matches || !stage.animate
  const timers = new Set<number>(),
    motions = new Set<Animation>()
  let drag: Drag | null = null,
    busy = false,
    swallow = false,
    current = 0,
    delayUntil = 0
  const add = (name: string, on: boolean) => main.classList.toggle(name, on)
  function later(t: number, fn: () => void) {
    const id = window.setTimeout(() => {
      timers.delete(id)
      fn()
    }, t)
    timers.add(id)
  }
  function lock(on: boolean) {
    busy = on
    add('busy', on)
    $('act').setAttribute('aria-disabled', String(on))
  }
  function commit(n: number) {
    current = n
    add('closed', n === 1 || n === 4)
    add('expand', n >= 2)
    add('isolated', n >= 3)
    onStep(n)
  }
  function stop() {
    timers.forEach((id) => window.clearTimeout(id))
    timers.clear()
    motions.forEach((a) => a.cancel())
    motions.clear()
    cancelDrag()
    main.querySelector<HTMLElement>('.lid')!.removeAttribute('style')
    $('flying').removeAttribute('style')
    for (const s of ['flying', 'aiming', 'docking']) add(s, false)
    lock(false)
  }
  function reset() {
    stop()
    delayUntil = 0
    commit(0)
    $('act').focus({ preventScroll: true })
  }
  function centre(el: HTMLElement) {
    const b = el.getBoundingClientRect()
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }
  }
  // C only changes devices when the representation has actually arrived.
  function suspend() {
    const r = stage.getBoundingClientRect(),
      c = centre($('cSlot'))
    const f = $('flying')
    f.style.left = c.x - r.left - stage.clientLeft - c.w / 2 + 'px'
    f.style.top = c.y - r.top - stage.clientTop - c.h / 2 + 'px'
    f.style.width = c.w + 'px'
    f.style.height = c.h + 'px'
    f.style.setProperty('--flytext', c.w * 0.336 + 'px')
    add('flying', true)
  }
  function land(from: Drag | null) {
    const t = centre($('onSpare')),
      c = centre($('cSlot'))
    const f = $('flying'),
      travel = from ? 140 : 460
    if (!from) suspend()
    const dx = t.x - c.x,
      dy = t.y - c.y,
      k = t.w / c.w
    const pose = (x: number, y: number, z: number, offset: number) => ({
      transform: 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + z + ')',
      offset,
    })
    const frames = from
      ? [pose(from.dx, from.dy, 1.06, 0), pose(dx, dy, k, 1)]
      : [
          pose(0, 0, 1, 0),
          pose(0, -9, 1.08, 0.17),
          ...Array.from({ length: 16 }, (_, i) => {
            const a = (i + 1) / 16,
              m = a * a * (3 - 2 * a)
            return pose(
              dx * m + Math.sin(m * Math.PI) * c.w * 0.69,
              dy * m - 9 * (1 - m) - Math.sin(Math.PI * m) * c.w * 0.27,
              1.08 + (k - 1.08) * m,
              0.17 + a * 0.68,
            )
          }),
          pose(dx, dy, k * 0.95, 0.93),
          pose(dx, dy, k, 1),
        ]
    const flight = f.animate(frames, {
      duration: travel,
      fill: 'forwards',
      easing: from ? 'ease-out' : 'linear',
    })
    motions.add(flight)
    later(travel - 88, () => add('docking', true))
    later(travel, () => {
      flight.cancel()
      motions.delete(flight)
      add('docking', false)
      add('flying', false)
      commit(3)
      lock(false)
    })
  }

  function go(n: number, from: Drag | null = null, pointer = true) {
    if (busy || n < 0 || n > 4) return
    delayUntil = pointer ? performance.now() + 360 : 0
    if (reduced()) {
      commit(n)
      return
    }
    lock(true)
    if (n === 3) {
      land(from)
      return
    }
    if (n === 2) {
      add('closed', false)
      later(125, () => commit(2))
      later(420, () => lock(false))
      return
    }
    add('closed', true)
    if (current === 2) add('expand', false)
    later(353, () => commit(n))
    later(510, () => lock(false))
  }
  function activate(e: MouseEvent) {
    if (!busy && !drag && (!e.detail || performance.now() > delayUntil))
      go(current + 1, null, !!e.detail)
  }
  $('act').onclick = activate
  $('drop').onclick = activate
  $('secondary').onclick = () => {
    if (busy) return
    if (current === 2) go(1)
    else if (current === 3) {
      stop()
      commit(2)
    } else reset()
  }
  $('maya').onclick = (e) => {
    if (busy || (e.detail && performance.now() < delayUntil)) e.preventDefault()
  }
  function clearLid() {
    const lid = main.querySelector<HTMLElement>('.lid')!
    lid.style.removeProperty('transition')
    void lid.offsetWidth
    lid.style.removeProperty('transform')
  }
  function cancelDrag() {
    if (!drag) return
    drag = null
    add('aiming', false)
    add('flying', false)
    clearLid()
  }
  function nearDrop(x: number, y: number) {
    const b = $('target').getBoundingClientRect()
    return x >= b.left - 12 && x <= b.right + 12 && y >= b.top - 12 && y <= b.bottom + 12
  }
  for (const button of [$('loss'), $('pick')]) {
    const key = button.id === 'pick'
    button.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || busy || drag) return
      swallow = false
      drag = { button, x: e.clientX, y: e.clientY, dx: 0, dy: 0, id: e.pointerId, moved: false }
      button.setPointerCapture(e.pointerId)
    }
    button.onpointermove = (e) => {
      const d = drag
      if (!d || e.pointerId !== d.id) return
      d.dx = e.clientX - d.x
      d.dy = e.clientY - d.y
      if (!d.moved && Math.hypot(d.dx, d.dy) < 7) return
      if (key) {
        if (!d.moved && !reduced()) suspend()
        add('aiming', nearDrop(e.clientX, e.clientY))
        if (!reduced())
          $('flying').style.transform = 'translate3d(' + d.dx + 'px,' + d.dy + 'px,0) scale(1.06)'
      } else if (!reduced()) {
        const lid = main.querySelector<HTMLElement>('.lid')!
        lid.style.transition = 'none'
        lid.style.transform =
          'rotateX(' + -Math.min(81, Math.max(0, d.dy / lid.offsetHeight) * 96) + 'deg)'
      }
      d.moved = true
    }
    button.onpointerup = (e) => {
      const d = drag
      if (!d || d.id !== e.pointerId) return
      if (!d.moved) {
        drag = null
        return
      }
      swallow = true
      const ok = key
        ? nearDrop(e.clientX, e.clientY)
        : e.clientY - d.y >= Math.max(26, button.offsetHeight * 0.16)
      if (!ok) {
        cancelDrag()
        return
      }
      drag = null
      add('aiming', false)
      if (!key) clearLid()
      go(current + 1, key ? d : null)
    }
    button.onpointercancel = button.onlostpointercapture = () => {
      if (drag?.button === button) {
        swallow = true
        cancelDrag()
      }
    }
    button.onclick = (e) => {
      if (e.detail && swallow) {
        swallow = false
        return
      }
      activate(e)
    }
  }

  function keyboard(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || e.repeat)
      return
    if (e.key === 'Escape' && drag) {
      swallow = true
      cancelDrag()
    }
    if (e.key.toLowerCase() === 'r' && !(e.target instanceof HTMLInputElement)) reset()
  }
  function refresh() {
    stop()
    commit(current)
  }
  function resize() {
    if (drag) cancelDrag()
  }
  window.addEventListener('keydown', keyboard)
  window.addEventListener('resize', resize)
  motion?.addEventListener('change', refresh)
  return () => {
    window.removeEventListener('keydown', keyboard)
    window.removeEventListener('resize', resize)
    motion?.removeEventListener('change', refresh)
    stop()
    for (const id of ['loss', 'pick', 'act', 'drop', 'secondary', 'maya']) {
      const b = $(id)
      b.onclick =
        b.onpointerdown =
        b.onpointermove =
        b.onpointerup =
        b.onpointercancel =
        b.onlostpointercapture =
          null
    }
  }
}
