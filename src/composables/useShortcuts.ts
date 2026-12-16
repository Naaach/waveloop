import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { settings } from '../stores/settings'
import { engine } from '../engine/AudioEngine'
import { player, togglePlay, skip, goToA, toggleLoop, markerHere, nudge, setRatePct as applyPct, viewport, scheduleSave } from '../stores/player'
import { trackOnce, trackSettled } from '../analytics'

function setRatePct(v: number) {
  applyPct(v)
  trackSettled('speed', 'speed-change', () => ({ pct: Math.round(player.rate * 100), via: 'keyboard' }))
}

/** Atajos de teclado del reproductor (SPEC §7.3). */
export function usePlayerShortcuts() {
  const router = useRouter()
  let lastMarker: 'a' | 'b' = 'a'
  function onKey(e: KeyboardEvent) {
    const el = e.target as HTMLElement
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
    if (e.metaKey || e.ctrlKey) return
    if (e.key === '?') {
      e.preventDefault()
      router.push('/atajos')
      return
    }
    const pct = Math.round(player.rate * 100)
    let handled = true
    // Símbolos por el carácter (funciona igual en teclado español y estadounidense)
    switch (e.key) {
      case '+':
      case '=':
        viewport.zoomAt(2, centerPx())
        scheduleSave()
        break
      case '-':
      case '_':
        viewport.zoomAt(0.5, centerPx())
        scheduleSave()
        break
      case '[':
      case '{':
        setRatePct(pct - (e.shiftKey ? 5 : 1))
        break
      case ']':
      case '}':
        setRatePct(pct + (e.shiftKey ? 5 : 1))
        break
      case '0':
        setRatePct(100)
        break
      default:
        handled = false
    }
    if (handled) {
      e.preventDefault()
      trackOnce(`key:${e.key}`, 'shortcut', { key: e.key })
      return
    }
    handled = true
    // Letras, flechas y espacio por la tecla física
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
      case 'NumpadEnter':
        if (el?.tagName === 'BUTTON') return
        goToA()
        break
      case 'ArrowLeft':
      case 'ArrowRight': {
        const dir = e.code === 'ArrowLeft' ? -1 : 1
        if (e.altKey) nudge(lastMarker, dir * 10)
        else skip(dir * (e.shiftKey ? 1 : settings.skipSeconds))
        break
      }
      case 'ArrowUp':
        setRatePct(pct + (e.shiftKey ? 5 : 1))
        break
      case 'ArrowDown':
        setRatePct(pct - (e.shiftKey ? 5 : 1))
        break
      case 'KeyZ':
        if (e.shiftKey) viewport.fit()
        else viewport.zoomTo(player.a, player.b)
        scheduleSave()
        break
      default:
        handled = false
    }
    if (handled) {
      e.preventDefault()
      trackOnce(`key:${e.code}${e.shiftKey ? '+shift' : ''}`, 'shortcut', { key: `${e.shiftKey ? 'Shift+' : ''}${e.code}` })
    }
  }
  function centerPx() {
    const x = viewport.timeToPx(engine.position())
    return x >= 0 && x <= viewport.width ? x : viewport.width / 2
  }
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}
