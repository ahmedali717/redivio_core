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
          DEFAULT: '#3360BC',
          hover: '#284F9E',
          dark: '#1E3E7F',
          light: '#4B75CA',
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
