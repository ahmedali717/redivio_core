/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './templates/**/*.html',
    './apps/**/templates/**/*.html',
    './redivio_project/static/js/**/*.js',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#0066FF',
          hover: '#0052cc',
          dark: '#003d99',
          light: '#3385ff',
          cyan: '#00D2FF',
          electric: '#00D2FF',
        },
        obsidian: {
          950: '#080C14',
          900: '#0B111E',
          850: '#0E1726',
          800: '#141F32',
        },
      },
    },
  },
  plugins: [],
};
