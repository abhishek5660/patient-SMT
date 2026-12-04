/** @type {import('tailwindcss').Config} */

// "Aurora" light palette: porcelain surfaces, indigo-tinted ink, iris + lagoon
// brand colours. Overriding Tailwind's scales re-themes every existing screen.
const ink = {
  50: '#F7F8FD', 100: '#EFF1FA', 200: '#E3E6F4', 300: '#CCD1E8', 400: '#8E95B8',
  500: '#636A8E', 600: '#494F73', 700: '#353B5E', 800: '#232848', 900: '#161A35', 950: '#0C0F24',
};
const iris = {
  50: '#F1F0FF', 100: '#E6E4FF', 200: '#D0CCFF', 300: '#AFA8FD', 400: '#8D82F9',
  500: '#6F5DF2', 600: '#5B45E3', 700: '#4C37C4', 800: '#3F309D', 900: '#362D7D', 950: '#211A4D',
};
const lagoon = {
  50: '#EBFBF9', 100: '#CEF6F1', 200: '#9FEBE3', 300: '#63DAD1', 400: '#2BC2BD',
  500: '#0EA7A6', 600: '#08878B', 700: '#0C6B71', 800: '#10555B', 900: '#12474C', 950: '#042A2F',
};
const orchid = {
  50: '#FBF2FF', 100: '#F5E3FF', 200: '#EBCBFF', 300: '#DCA3FF', 400: '#C874FA',
  500: '#AE4BEC', 600: '#962FD0', 700: '#7D24AB', 800: '#68218B', 900: '#561E71', 950: '#37094E',
};
const coral = {
  50: '#FFF1F4', 100: '#FFE3E9', 200: '#FFCBD7', 300: '#FFA0B5', 400: '#FD6C8D',
  500: '#F43F6B', 600: '#E01E55', 700: '#BD1246', 800: '#9E1241', 900: '#87133D', 950: '#4B041D',
};

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        slate: ink,
        gray: ink,
        blue: iris,
        indigo: iris,
        teal: lagoon,
        violet: orchid,
        purple: orchid,
        rose: coral,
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
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'sm': '0 1px 2px rgba(35, 40, 72, 0.05), 0 2px 8px -2px rgba(79, 70, 180, 0.07)',
        'md': '0 4px 8px -2px rgba(35, 40, 72, 0.06), 0 10px 22px -6px rgba(79, 70, 180, 0.14)',
        'lg': '0 6px 12px -4px rgba(35, 40, 72, 0.07), 0 18px 36px -10px rgba(79, 70, 180, 0.18)',
        'xl': '0 10px 18px -6px rgba(35, 40, 72, 0.08), 0 28px 52px -14px rgba(79, 70, 180, 0.22)',
        '2xl': '0 36px 72px -20px rgba(63, 48, 157, 0.30)',
        'glass': '0 4px 30px rgba(63, 48, 157, 0.08)',
        'glass-hover': '0 18px 44px -12px rgba(63, 48, 157, 0.20)',
        'neumorphic': '20px 20px 60px #d1d6ee, -20px -20px 60px #ffffff',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'glass-gradient': 'linear-gradient(135deg, rgba(255, 255, 255, 0.4), rgba(255, 255, 255, 0.1))',
        'brand': 'linear-gradient(120deg, #5B45E3 0%, #8B4FEA 48%, #0EA7A6 100%)',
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
