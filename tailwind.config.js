/** @type {import('tailwindcss').Config} */
/* --------------------------------------------------------------------------
   One palette for the whole app.
   Templates keep using normal Tailwind names (bg-emerald-50, text-rose-600...).
   Each name resolves to a CSS variable. redivio_cozy.css defines them as
   black, white and blue only. The original colour is only a fallback.
   So a new screen gets the right colours in light and dark without extra work.
   Families: cool = accent (blue), warm = ink, neutral = greys.
   -------------------------------------------------------------------------- */
const palette = require('tailwindcss/colors');
const plugin = require('tailwindcss/plugin');

const COOL = ['blue', 'indigo', 'violet', 'purple', 'fuchsia', 'sky', 'cyan', 'teal', 'emerald', 'green'];
const WARM = ['red', 'rose', 'pink', 'orange', 'amber', 'yellow', 'lime'];
const NEUTRAL = ['slate', 'gray', 'zinc', 'neutral', 'stone'];
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

const CUSTOM = {
  brand: { family: 'cool', DEFAULT: '#3360BC', hover: '#284F9E', dark: '#1E3E7F', light: '#4B75CA', cyan: '#00D2FF', electric: '#00D2FF', bolt: '#0066FF', soft: '#5A82D6' },
  obsidian: { family: 'neutral', 950: '#080C14', 900: '#0B111E', 850: '#0E1726', 800: '#141F32' },
  coal: { family: 'neutral', 600: '#161B22', 700: '#14171D', 800: '#101318', 900: '#0D0F12' },
};

const rgb = (hex) => {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' ');
};
const between = (s, a, b) => s >= a && s <= b;

// Which variable each colour uses, per kind of property.
const STEP = {
  bg: {
    neutral: (s) => (s === 50 ? 'n1' : s === 100 ? 'n2' : s === 200 ? 'n3' : between(s, 300, 400) ? 'n4' : between(s, 500, 600) ? 'n6' : 'n7'),
    cool: (s) => (between(s, 50, 100) ? 'c1' : s === 200 ? 'c2' : between(s, 300, 600) ? 'c5' : 'c6'),
    warm: (s) => (between(s, 50, 100) ? 'h1' : s === 200 ? 'h2' : 'h5'),
  },
  text: {
    neutral: (s) => (between(s, 50, 200) ? 'n1' : s === 300 ? 'n3' : s === 400 ? 'n4' : s === 500 ? 'n5' : s === 600 ? 'n6' : 'n7'),
    cool: (s) => (between(s, 50, 200) ? 'c1' : 'c5'),
    warm: (s) => (between(s, 50, 200) ? 'h1' : 'h5'),
  },
  line: {
    neutral: (s) => (between(s, 50, 300) ? 'n1' : between(s, 400, 500) ? 'n4' : 'n7'),
    cool: (s) => (between(s, 50, 300) ? 'c1' : 'c5'),
    warm: (s) => (between(s, 50, 300) ? 'h1' : 'h5'),
  },
};

const make = (kind, family, shade, hex) => ({ opacityValue }) => {
  const base = rgb(hex);
  const numeric = opacityValue !== undefined && !String(opacityValue).includes('var(');
  const a = opacityValue === undefined ? 1 : opacityValue;
  if (kind === 'bg' && numeric && Number(a) < 1 && shade > 200) {
    // Tints: see-through accents and overlays.
    const v = family === 'neutral' ? (shade >= 600 ? 'ad' : 'al') : family === 'cool' ? 'ac' : 'ah';
    return `rgb(var(--b-${v}, ${base}) / ${a})`;
  }
  return `rgb(var(--${kind[0]}-${STEP[kind][family](shade)}, ${base}) / ${a})`;
};
const mono = (kind, name, base) => ({ opacityValue }) => {
  const numeric = opacityValue !== undefined && !String(opacityValue).includes('var(');
  const a = opacityValue === undefined ? 1 : opacityValue;
  if (kind === 'bg' && name === 'w' && numeric && Number(a) < 0.5) return `rgb(var(--b-wa, ${base}) / ${a})`;
  if (kind === 'bg' && name === 'k' && numeric) return `rgb(${base} / ${a})`;
  return `rgb(var(--${kind[0]}-${name}, ${base}) / ${a})`;
};

const build = (kind) => {
  const out = {
    transparent: 'transparent', current: 'currentColor', inherit: 'inherit',
    white: mono(kind, 'w', '255 255 255'), black: mono(kind, 'k', '0 0 0'),
  };
  const add = (names, family) => names.forEach((n) => {
    out[n] = {};
    SHADES.forEach((s) => { out[n][s] = make(kind, family, s, palette[n][s]); });
  });
  add(COOL, 'cool'); add(WARM, 'warm'); add(NEUTRAL, 'neutral');
  Object.entries(CUSTOM).forEach(([n, { family, ...shades }]) => {
    out[n] = {};
    Object.entries(shades).forEach(([s, hex]) => {
      const step = Number(s) || (s === 'hover' || s === 'dark' ? 700 : 500);
      out[n][s] = make(kind, family, step, hex);
    });
  });
  return out;
};

/* Text colours follow the surface they sit on. Solid blue or black surfaces switch
   the text variables to white; light surfaces switch them back. Because the switch
   lives on the background class itself, hover: and group-hover: work too. */
const TEXT_VARS = ['w', 'k', 'n1', 'n3', 'n4', 'n5', 'n6', 'n7', 'c1', 'c5', 'h1', 'h5'];
const surface = (set) => Object.fromEntries(TEXT_VARS.map((v) => [`--t-${v}`, `var(--${set}-${v})`]));
const surfaces = () => {
  const v = {}; const strong = surface('on'); const light = surface('of');
  v.white = light; v.black = strong;
  const put = (n, s, isStrong) => { v[s === 'DEFAULT' ? n : `${n}-${s}`] = isStrong ? strong : light; };
  [...COOL, ...WARM].forEach((n) => SHADES.forEach((s) => put(n, s, s >= 300)));
  NEUTRAL.forEach((n) => SHADES.forEach((s) => {
    put(n, s, s >= 500);
    if (s >= 700) for (let a = 50; a <= 95; a += 5) v[`${n}-${s}/${a}`] = strong;
  }));
  Object.entries(CUSTOM).forEach(([n, { family, ...shades }]) => Object.keys(shades).forEach((s) => put(n, s, true)));
  return v;
};

const size = (name, fs, lh) => [`var(--fs-${name}, ${fs})`, { lineHeight: `var(--lh-${name}, ${lh})` }];

module.exports = {
  darkMode: 'class',
  content: [
    './templates/**/*.html',
    './apps/**/templates/**/*.html',
    './redivio_project/static/js/**/*.js',
  ],
  theme: {
    fontSize: {
      xs: size('xs', '0.75rem', '1rem'), sm: size('sm', '0.875rem', '1.25rem'), base: size('base', '1rem', '1.5rem'),
      lg: size('lg', '1.125rem', '1.75rem'), xl: size('xl', '1.25rem', '1.75rem'), '2xl': size('2xl', '1.5rem', '2rem'),
      '3xl': size('3xl', '1.875rem', '2.25rem'), '4xl': size('4xl', '2.25rem', '2.5rem'), '5xl': size('5xl', '3rem', '1'),
      '6xl': size('5xl', '3.75rem', '1'), '7xl': size('5xl', '4.5rem', '1'), '8xl': size('5xl', '6rem', '1'), '9xl': size('5xl', '8rem', '1'),
    },
    borderRadius: {
      none: '0', sm: 'var(--rd-sm, 0.125rem)', DEFAULT: 'var(--rd-sm, 0.25rem)', md: 'var(--rd-md, 0.375rem)', lg: 'var(--rd-md, 0.5rem)',
      xl: 'var(--rd-md, 0.75rem)', '2xl': 'var(--rd-lg, 1rem)', '3xl': 'var(--rd-lg, 1.5rem)', full: '9999px',
    },
    fontWeight: {
      thin: '100', extralight: '200', light: '300', normal: '400', medium: 'var(--fw-medium, 500)', semibold: 'var(--fw-semibold, 600)',
      bold: 'var(--fw-bold, 700)', extrabold: 'var(--fw-bold, 800)', black: 'var(--fw-bold, 900)',
    },
    letterSpacing: {
      tighter: 'var(--ls, -0.05em)', tight: 'var(--ls, -0.025em)', normal: '0em', wide: 'var(--ls, 0.025em)', wider: 'var(--ls, 0.05em)', widest: 'var(--ls, 0.1em)',
    },
    extend: {
      colors: build('line'),
      backgroundColor: build('bg'),
      gradientColorStops: build('bg'),
      textColor: build('text'),
      placeholderColor: build('text'),
      fill: build('text'),
      stroke: build('text'),
      accentColor: build('bg'),
      borderColor: { DEFAULT: 'rgb(var(--l-n1, 229 231 235))' },
    },
  },
  plugins: [
    plugin(({ matchUtilities }) => {
      matchUtilities({ bg: (vars) => vars, from: (vars) => vars }, { values: surfaces(), type: 'lookup' });
    }),
  ],
};
