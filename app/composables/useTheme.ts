import { createSharedComposable, useColorMode } from '@vueuse/core'

/**
 * Chosen theme of this device: auto, light or dark. The colors are in main.css
 */
export const useTheme = createSharedComposable(() =>
  useColorMode({ storageKey: 'theme', emitAuto: true }),
)
