/** @type {import('tailwindcss').Config} */

// "BigLeap" theme, taken from the BigLeap Design System: Sugar Cane White,
// Tangerine, Charleston and Concrete. Flat colour, sharp corners, no shadows.
// Overriding Tailwind's scales re-themes every existing screen.
const neutral = {
  50: '#F1F7EE', 100: '#E9EFE7', 200: '#D9DFDB', 300: '#BCC3C1', 400: '#8F9899',
  500: '#717B7C', 600: '#596162', 700: '#424949', 800: '#2E3434', 900: '#232929', 950: '#171B1B',
};
const tangerine = {
  50: '#FFF5E6', 100: '#FEE9CA', 200: '#FDD596', 300: '#FBBC5C', 400: '#F9A62E',
  500: '#F58F05', 600: '#F58F05', 700: '#D27A04', 800: '#AC6403', 900: '#6B3E00', 950: '#3D2300',
};
// Tangerine as lettering needs to be darker to stay readable on light surfaces
const tangerineText = { ...tangerine, 500: '#B26800', 600: '#9C5B00', 700: '#844D00', 800: '#6B3E00' };
// Second series / contrast colour: the dark half of the dual theme
const charleston = {
  50: '#F1F7EE', 100: '#E9EFE7', 200: '#D9DFDB', 300: '#BCC3C1', 400: '#596162',
  500: '#424949', 600: '#232929', 700: '#171B1B', 800: '#171B1B', 900: '#101313', 950: '#0B0D0D',
};
// Errors and destructive actions stay red (the brand has no semantic colours)
const red = {
  50: '#FEF2F2', 100: '#FEE2E2', 200: '#FECACA', 300: '#FCA5A5', 400: '#F87171',
  500: '#DC2626', 600: '#C81E1E', 700: '#B91C1C', 800: '#991B1B', 900: '#7F1D1D', 950: '#450A0A',
};
const flat = '0 0 #0000';
const outline = '0 0 0 1px #BCC3C1';

export default {
  // hover: styles apply only on devices that can hover, so phones never get stuck highlights
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        slate: neutral,
        gray: neutral,
        blue: tangerine,
        indigo: tangerine,
        teal: tangerine,
        cyan: tangerine,
        sky: tangerine,
        violet: charleston,
        purple: charleston,
        rose: red,
        pink: red,
        primary: {
          light: 'hsl(var(--primary-light) / <alpha-value>)',
          DEFAULT: 'hsl(var(--primary) / <alpha-value>)',
          dark: 'hsl(var(--primary-dark) / <alpha-value>)',
        },
        secondary: {
          light: 'hsl(var(--secondary-light) / <alpha-value>)',
          DEFAULT: 'hsl(var(--secondary) / <alpha-value>)',
          dark: 'hsl(var(--secondary-dark) / <alpha-value>)',
        },
        accent: {
          light: 'hsl(var(--accent-light) / <alpha-value>)',
          DEFAULT: 'hsl(var(--accent) / <alpha-value>)',
          dark: 'hsl(var(--accent-dark) / <alpha-value>)',
        },
        background: 'hsl(var(--background) / <alpha-value>)',
        surface: 'hsl(var(--surface) / <alpha-value>)',
        text: {
          primary: 'hsl(var(--text-primary) / <alpha-value>)',
          secondary: 'hsl(var(--text-secondary) / <alpha-value>)',
        },
        success: 'hsl(var(--success) / <alpha-value>)',
        warning: 'hsl(var(--warning) / <alpha-value>)',
        error: 'hsl(var(--error) / <alpha-value>)',
      },
      textColor: {
        blue: tangerineText,
        indigo: tangerineText,
        teal: tangerineText,
        cyan: tangerineText,
        sky: tangerineText,
        primary: { light: '#FEE9CA', DEFAULT: '#9C5B00', dark: '#232929' },
      },
      fontFamily: {
        // Trueno is the brand face; Montserrat is its closest free relative
        sans: ['Trueno', 'Montserrat', '"Noto Sans Devanagari"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', '"Noto Sans Devanagari"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        sm: '0px', DEFAULT: '0px', md: '0px', lg: '0px', xl: '0px', '2xl': '0px', '3xl': '0px',
      },
      boxShadow: {
        'sm': flat, DEFAULT: flat, 'md': flat, 'lg': flat, 'xl': outline, '2xl': outline,
        'inner': flat, 'glass': flat, 'glass-hover': flat, 'neumorphic': flat,
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'brand': 'linear-gradient(#F58F05, #F58F05)',
      },
      animation: {
        // "backwards" fill (not "both"): no transform lingers afterwards, so
        // fixed-position modals inside animated wrappers keep working.
        'fade-in': 'fadeIn 0.4s ease-out backwards',
        'slide-up': 'slideUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'pulse-slow': 'pulse 3s infinite',
        'float': 'float 6s ease-in-out infinite',
        'drift': 'drift 18s ease-in-out infinite alternate',
        'draw': 'draw 3.2s ease-in-out infinite',
        'grow': 'grow 0.9s cubic-bezier(0.22, 1, 0.36, 1) backwards',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(18px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        drift: {
          '0%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '100%': { transform: 'translate3d(6%, 4%, 0) scale(1.15)' },
        },
        draw: {
          '0%': { strokeDashoffset: '1' },
          '60%, 100%': { strokeDashoffset: '0' },
        },
        grow: {
          '0%': { transform: 'scaleY(0)' },
          '100%': { transform: 'scaleY(1)' },
        },
      },
    },
  },
  plugins: [],
}
