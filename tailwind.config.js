/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        'dark-bg': '#0a0f16',
        'dark-surface': '#131e2c',
        'dark-border': '#2a3645',
        'accent-cyan': '#7cc7e8',
        'accent-yellow': '#FFF096',
        'accent-green': '#00e054',
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
  ],
}
