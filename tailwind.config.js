/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/renderer/**/*.{html,tsx,ts,jsx,js}'],
  theme: {
    extend: {
      colors: {
        // ── Surfaces (spec: Digital Nocturne obsidian stack)
        background:                  '#0C0B0F',
        surface:                     '#141317',
        'surface-container-lowest':  '#0f0e12',
        'surface-container-low':     '#1c1b1f',
        'surface-container':         '#201f23',
        'surface-container-high':    '#2b292e',
        'surface-container-highest': '#363439',

        // ── Primary — Live / Active / Recording (blue)
        primary:           '#82cfff',
        'primary-container': '#4da8da',
        'on-primary':      '#003352',

        // ── Secondary — Resolved / OK / Done (green)
        secondary:           '#a0d57d',
        'secondary-container': '#245106',
        'on-secondary':      '#1a3700',

        // ── Tertiary — Ideas / Insights / Brain items (lavender)
        tertiary:           '#dab9ff',
        'tertiary-container': '#b291d8',
        'on-tertiary':      '#2a0051',

        // ── Error — Overdue / Alert / Danger (soft coral)
        error:           '#ffb4ab',
        'error-container': '#93000a',
        'on-error':      '#690005',

        // ── Text
        'on-surface':         '#e6e1e7',
        'on-surface-variant': '#bfc8d0',

        // ── Outlines
        outline:         '#899299',
        'outline-variant': '#3f484f',

        // ── Semantic aliases (convenience)
        'urgent-amber': '#f59e0b',
        'surface-tint': '#82cfff',
      },
      fontFamily: {
        sans:    ['Atkinson Hyperlegible', 'sans-serif'],
        mono:    ['JetBrains Mono', 'monospace'],
        heading: ['Fraunces', 'serif'],
      },
      borderRadius: {
        DEFAULT: '0.5rem',
        md:  '0.375rem',
        lg:  '0.75rem',
        xl:  '1rem',
        full: '9999px',
      },
    },
  },
  plugins: [],
};
