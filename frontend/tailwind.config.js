/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        fintech: {
          bg: '#0F172A', // Deep slate background
          card: '#1E293B', // Dark card
          border: '#334155', // Slate border
          accent: '#06B6D4', // Cyan accent
          green: '#10B981', // Emerals green success
          red: '#EF4444', // Red failed
          yellow: '#F59E0B', // Amber warning
          primary: '#3B82F6', // Blue primary
        }
      }
    },
  },
  plugins: [],
}
