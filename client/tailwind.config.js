
/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        cricket: {
          dark: "#080D18",
          card: "#111827",
          green: "#22C55E",
          muted: "#94A3B8"
        }
      }
    }
  },
  plugins: []
};
