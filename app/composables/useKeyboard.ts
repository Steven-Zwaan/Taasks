import { useEventListener } from '@vueuse/core'

const TEXT_FIELDS = 'input:not([type=date], [type=time]), textarea'

/**
 * Keeps the app in the part of the screen above the on-screen keyboard. Phones do not make
 * the page smaller for it, iOS moves the whole page up instead, with the navigation on top
 * of the keyboard.
 */
export function useKeyboard(app: Ref<HTMLElement | undefined>) {
  const isKeyboardOpen = ref(false)
  const visibleArea = ref<{ height: string, marginTop: string }>()

  let width = 0
  let fullHeight = 0
  let isShrunk = false

  const isTyping = () => !!document.activeElement?.matches(TEXT_FIELDS)

  function measure() {
    const { width: newWidth, height, offsetTop } = window.visualViewport!
    // Rotating the phone starts over
    fullHeight = newWidth === width ? Math.max(fullHeight, height) : height
    width = newWidth

    const wasShrunk = isShrunk
    // More than the browser bars that come and go
    isShrunk = height < fullHeight - 120
    // Android can close the keyboard and leave the field focused
    if (isShrunk || wasShrunk) isKeyboardOpen.value = isShrunk && isTyping()

    visibleArea.value = isShrunk && isKeyboardOpen.value
      // A margin, because a transform would make the page scroll
      ? { height: `${height}px`, marginTop: `${offsetTop}px` }
      : undefined
    if (isShrunk && !wasShrunk) {
      nextTick(() => document.activeElement?.scrollIntoView({ block: 'nearest' }))
    }
  }

  // An installed app on iOS can stay as much as the status bar too short after the keyboard
  // closes, with a gap at the bottom. Laying out the app again restores it.
  // https://bugs.webkit.org/show_bug.cgi?id=313800
  function restoreHeight() {
    const element = app.value
    if (!element || isTyping() || !window.matchMedia('(display-mode: standalone)').matches) return
    if (window.visualViewport!.height > fullHeight - 4) return

    const scrolled = [...element.querySelectorAll('.overflow-y-auto')].map(el => [el, el.scrollTop] as const)
    element.style.display = 'none'
    void element.offsetHeight
    element.style.display = ''
    for (const [el, top] of scrolled) el.scrollTop = top
  }

  onMounted(() => {
    if (!window.visualViewport || !window.matchMedia('(pointer: coarse)').matches) return

    measure()
    useEventListener(window.visualViewport, ['resize', 'scroll'], measure)
    // Already before the keyboard slides in, or the navigation would ride along
    useEventListener(document, 'focusin', () => { isKeyboardOpen.value = isTyping() })
    useEventListener(document, 'focusout', () => {
      // Moving on to another field keeps the keyboard open
      setTimeout(() => {
        if (isTyping()) return
        isKeyboardOpen.value = false
        visibleArea.value = undefined
        window.scrollTo(0, 0)
      })
      setTimeout(restoreHeight, 400)
    })
  })

  return { isKeyboardOpen, visibleArea }
}
