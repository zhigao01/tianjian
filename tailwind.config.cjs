/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
      },
      boxShadow: {
        hud: 'var(--shadow)',
      },
      fontSize: {
        hero: ['4.75rem', { lineHeight: '0.9', letterSpacing: '-0.045em', fontWeight: '300' }],
      },
    },
  },
  plugins: [],
}
