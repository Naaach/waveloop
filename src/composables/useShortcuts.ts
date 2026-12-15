import { onBeforeUnmount, onMounted } from 'vue'
import { engine } from '../engine/AudioEngine'
import { player, togglePlay, skip, goToA, toggleLoop, markerHere, nudge, setRatePct, viewport, scheduleSave } from '../stores/player'

/** Atajos de teclado del reproductor (SPEC §7.3). */
export function usePlayerShortcuts() {
  let lastMarker: 'a' | 'b' = 'a'
  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
    if (e.metaKey || e.ctrlKey) return
    const pct = Math.round(player.rate * 100)
    let handled = true
    switch (e.code) {
      case 'Space':
        togglePlay()
        break
      case 'KeyI':
        markerHere('a')
        lastMarker = 'a'
        break
      case 'KeyO':
        markerHere('b')
        lastMarker = 'b'
        break
      case 'KeyL':
        toggleLoop()
        break
      case 'Enter':
        if (el?.tagName === 'BUTTON') return
        goToA()
        break
      case 'ArrowLeft':
      case 'ArrowRight': {
        const dir = e.code === 'ArrowLeft' ? -1 : 1
        if (e.altKey) nudge(lastMarker, dir * 10)
        else skip(dir * (e.shiftKey ? 1 : 5))
        break
      }
      case 'BracketLeft':
        setRatePct(pct - (e.shiftKey ? 5 : 1))
        break
      case 'BracketRight':
        setRatePct(pct + (e.shiftKey ? 5 : 1))
        break
      case 'Digit0':
        setRatePct(100)
        break
      case 'Equal':
      case 'NumpadAdd':
        viewport.zoomAt(2, centerPx())
        scheduleSave()
        break
      case 'Minus':
      case 'NumpadSubtract':
        viewport.zoomAt(0.5, centerPx())
        scheduleSave()
        break
      case 'KeyZ':
        if (e.shiftKey) viewport.fit()
        else viewport.zoomTo(player.a, player.b)
        scheduleSave()
        break
      default:
        handled = false
    }
    if (handled) e.preventDefault()
  }
  function centerPx() {
    const x = viewport.timeToPx(engine.position())
    return x >= 0 && x <= viewport.width ? x : viewport.width / 2
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}
