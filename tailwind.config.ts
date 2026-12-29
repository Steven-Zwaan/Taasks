import type { Config } from 'tailwindcss'

const themed = (name: string) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  content: [
    './app/**/*.{vue,js,ts}',
    './components/**/*.{vue,js,ts}',
    './layouts/**/*.{vue,js,ts}',
    './pages/**/*.{vue,js,ts}',
  ],
  theme: {
    extend: {
      screens: {
        // Same as useIsDesktop; the height keeps phones in landscape out
        desktop: { raw: '(min-width: 768px) and (min-height: 480px)' },
      },
      colors: {
        // These change with the theme, see main.css
        surface: themed('surface'),
        gray: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(shade => [shade, themed(`gray-${shade}`)]),
        ),
        red: { 50: themed('red-50'), 100: themed('red-100'), 200: themed('red-200'), 800: themed('red-800') },
        green: { 50: themed('green-50'), 200: themed('green-200'), 800: themed('green-800') },
        yellow: { 50: themed('yellow-50'), 800: themed('yellow-800') },
        blue: { 50: themed('blue-50') },
        // Todo color palette (Apple-inspired)
        todo: {
          red: '#FF3B30',
          orange: '#FF9500',
          yellow: '#FFCC00',
          green: '#34C759',
          blue: '#007AFF',
          purple: '#AF52DE',
          pink: '#FF2D55',
          gray: '#8E8E93',
        },
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          'SF Pro Text',
          'SF Pro Display',
          'Helvetica Neue',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
      fontSize: {
        '2xs': ['0.625rem', { lineHeight: '0.75rem' }],
      },
      spacing: {
        safe: 'env(safe-area-inset-bottom)',
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'slide-down': 'slideDown 0.3s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(100%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
} satisfies Config
