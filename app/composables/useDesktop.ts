import { createSharedComposable, useMediaQuery } from '@vueuse/core'

/** Sidebar layout, same as the `desktop` screen in the Tailwind config */
export const useIsDesktop = createSharedComposable(() =>
  useMediaQuery('(min-width: 768px) and (min-height: 480px)'),
)

/** Room for a month grid beside the sidebar and a day list */
export const useIsWide = createSharedComposable(() =>
  useMediaQuery('(min-width: 1100px) and (min-height: 480px)'),
)
