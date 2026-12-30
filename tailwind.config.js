// tailwind.config.js

const brandFont = ['Inter', 'system-ui', 'sans-serif'];
const chatFont = brandFont;

module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    // Existing utilities resolve to the two real cuts shipped with the app.
    fontWeight: {
      thin: '400', extralight: '400', light: '400', normal: '400',
      medium: '600', semibold: '600', bold: '600', extrabold: '600', black: '600',
    },
    extend: {
      fontFamily: {
        heading: ['Cabin', 'Arial', 'sans-serif'],
        brand: brandFont,
        chat: chatFont,
        sans: brandFont,
      },
      colors: {
        ht: {
          orange: "var(--ht-orange)",
          "orange-light": "var(--ht-orange-light)",
          cyan: "var(--ht-cyan)",
          "cyan-light": "var(--ht-cyan-light)",
          purple: "var(--ht-purple)",
          "purple-light": "var(--ht-purple-light)",
          green: "var(--ht-green)",
          "green-light": "var(--ht-green-light)",
          black: "var(--ht-black)",
          dark: "var(--ht-dark)",
          grey: "var(--ht-mid-grey)",
          "grey-light": "var(--ht-light-grey)",
          white: "var(--ht-white)",
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
}
