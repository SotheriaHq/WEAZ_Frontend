// Every colour resolves through a CSS variable in src/styles/color-palette.css
// (raw palette) or src/index.css (theme roles), so a colour is changed in one
// place. The standard palette names and shades match Tailwind's defaults.
const PALETTE_NAMES = [
  'slate', 'gray', 'zinc', 'neutral', 'stone', 'red', 'orange', 'amber',
  'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue',
  'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose', 'lagoon',
];
const SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
const channel = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const palette = (name) => channel(`palette-${name}`);
const paletteColors = Object.fromEntries(
  PALETTE_NAMES.map((name) => [
    name,
    Object.fromEntries(SHADES.map((shade) => [shade, palette(`${name}-${shade}`)])),
  ]),
);

export default {
  darkMode: "class",
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    colors: {
      inherit: 'inherit',
      current: 'currentColor',
      transparent: 'transparent',
      black: palette('black'),
      white: palette('white'),
      ...paletteColors,
    },
    screens: {
      sm: '480px',
      md: '640px',
      lg: '768px',
      xl: '1024px',
      '2xl': '1440px',
    },
    extend: {
      borderRadius: {
        modal: '28px',
        '4xl': '28px',
      },
      transitionDuration: {
        instant: '0ms',
        fast: '150ms',
        normal: '250ms',
        slow: '400ms',
      },

      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
        serif: ['"Playfair Display"', 'serif'],
      },
      colors: {
        border: "var(--border-default)",
        input: "var(--border-default)",
        ring: "var(--brand-primary)",
        background: "var(--surface-primary)",
        foreground: "var(--text-primary)",
        brand: {
          mark: 'var(--wiez-brand-mark)',
          'mark-ondark': 'var(--wiez-brand-mark-ondark)',
          primary: 'var(--brand-primary)',
          'primary-strong': 'var(--brand-primary-strong)',
          accent: 'var(--brand-accent)',
          dark: palette('black'),
          gold: palette('gold'),
        },
        aru: {
          mark: 'var(--aru-brand-mark, var(--wiez-brand-mark))',
          'mark-ondark': 'var(--aru-brand-mark-ondark, var(--wiez-brand-mark-ondark))',
          primary: 'var(--brand-primary)',
          'primary-strong': 'var(--brand-primary-strong)',
          accent: 'var(--brand-accent)',
          dark: palette('black'),
          gold: palette('gold'),
        },
        surface: {
          page: 'var(--wiez-surface-page)',
          card: 'var(--wiez-surface-card)',
          subtle: 'var(--wiez-surface-subtle)',
          recessed: 'var(--wiez-surface-recessed)',
          elevated: 'var(--wiez-surface-elevated)',
          modal: 'var(--wiez-surface-modal)',
          stage: 'var(--wiez-surface-stage)',
          primary: 'var(--surface-primary)',
          secondary: 'var(--surface-secondary)',
          muted: 'var(--surface-muted)',
        },
        action: {
          primary: 'var(--wiez-action-primary)',
          'primary-hover': 'var(--wiez-action-primary-hover)',
          brand: 'var(--wiez-action-brand)',
          'brand-hover': 'var(--wiez-action-brand-hover)',
          'brand-pressed': 'var(--wiez-action-brand-pressed)',
          secondary: 'var(--wiez-action-secondary)',
          danger: 'var(--wiez-action-danger)',
        },
        border: {
          DEFAULT: 'var(--border-default)',
          strong: 'var(--border-strong)',
        },
        ink: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        gray: {
          300: 'rgb(var(--ink-gray-300) / <alpha-value>)',
          400: 'rgb(var(--ink-gray-400) / <alpha-value>)',
          500: 'rgb(var(--ink-gray-500) / <alpha-value>)',
          600: 'rgb(var(--ink-gray-600) / <alpha-value>)',
        },
        slate: {
          400: 'rgb(var(--ink-slate-400) / <alpha-value>)',
          500: 'rgb(var(--ink-slate-500) / <alpha-value>)',
        },

        dark: palette('black'),
        'light-gray': palette('stone-100'),
        primary: palette('purple-600'),

        // Calm second colour and the roles it serves (theme-aware).
        calm: {
          DEFAULT: channel('aru-calm'),
          hover: channel('aru-calm-hover'),
          text: channel('aru-calm-text'),
          tint: channel('aru-calm-tint'),
          border: channel('aru-calm-border'),
          on: channel('aru-calm-on'),
        },
        link: channel('aru-link'),
        selected: {
          DEFAULT: channel('aru-selected-bg'),
          text: channel('aru-selected-text'),
          border: channel('aru-selected-border'),
        },
        focus: channel('aru-focus'),

        'outline-variant': 'rgb(var(--m3-outline-variant) / <alpha-value>)',
        outline: 'rgb(var(--m3-outline-variant) / <alpha-value>)',
        'surface-container-lowest': 'rgb(var(--m3-surface-lowest) / <alpha-value>)',
        'surface-container-low': 'rgb(var(--m3-surface-low) / <alpha-value>)',
        'surface-container': 'rgb(var(--m3-surface-low) / <alpha-value>)',
        'surface-container-high': 'rgb(var(--m3-surface-high) / <alpha-value>)',
        'surface-container-highest': 'rgb(var(--m3-surface-highest) / <alpha-value>)',
        'on-surface': 'rgb(var(--m3-on-surface) / <alpha-value>)',
        'on-surface-variant': 'rgb(var(--m3-on-surface-variant) / <alpha-value>)',
        'on-primary': 'rgb(var(--m3-on-primary) / <alpha-value>)',
        tertiary: 'rgb(var(--m3-tertiary) / <alpha-value>)',
      },

      // Tailwind's default ring colour (blue-500 at 50%), kept through the palette.
      ringColor: {
        DEFAULT: 'rgb(var(--palette-blue-500) / 0.5)',
      },
      borderColor: {
        DEFAULT: 'var(--border-default)',
        gray: {
          50: 'rgb(var(--bd-gray-50) / <alpha-value>)',
          100: 'rgb(var(--bd-gray-100) / <alpha-value>)',
          200: 'rgb(var(--bd-gray-200) / <alpha-value>)',
          300: 'rgb(var(--bd-gray-300) / <alpha-value>)',
          400: 'rgb(var(--bd-gray-400) / <alpha-value>)',
          500: 'rgb(var(--bd-gray-500) / <alpha-value>)',
          600: 'rgb(var(--bd-gray-600) / <alpha-value>)',
          700: 'rgb(var(--bd-gray-700) / <alpha-value>)',
          800: 'rgb(var(--bd-gray-800) / <alpha-value>)',
          900: 'rgb(var(--bd-gray-900) / <alpha-value>)',
        },
        slate: {
          100: 'rgb(var(--bd-slate-100) / <alpha-value>)',
          200: 'rgb(var(--bd-slate-200) / <alpha-value>)',
          300: 'rgb(var(--bd-slate-300) / <alpha-value>)',
          400: 'rgb(var(--bd-slate-400) / <alpha-value>)',
          500: 'rgb(var(--bd-slate-500) / <alpha-value>)',
          600: 'rgb(var(--bd-slate-600) / <alpha-value>)',
          700: 'rgb(var(--bd-slate-700) / <alpha-value>)',
          900: 'rgb(var(--bd-slate-900) / <alpha-value>)',
          950: 'rgb(var(--bd-slate-950) / <alpha-value>)',
        },
        zinc: {
          600: 'rgb(var(--bd-zinc-600) / <alpha-value>)',
          700: 'rgb(var(--bd-zinc-700) / <alpha-value>)',
          800: 'rgb(var(--bd-zinc-800) / <alpha-value>)',
          900: 'rgb(var(--bd-zinc-900) / <alpha-value>)',
        },
      },
      fontSize: {
        'display-xl': ['4rem',   { lineHeight: '1.05', letterSpacing: '-0.03em'  }],
        'display-lg': ['3rem',   { lineHeight: '1.08', letterSpacing: '-0.025em' }],
        'display-md': ['2.25rem',{ lineHeight: '1.1',  letterSpacing: '-0.02em'  }],
        'display-sm': ['1.75rem',{ lineHeight: '1.15', letterSpacing: '-0.015em' }],
        'ui-xl': ['1.25rem',  { lineHeight: '1.4',  letterSpacing: '-0.01em'  }],
        'ui-lg': ['1.125rem', { lineHeight: '1.45', letterSpacing: '-0.005em' }],
        'ui-md': ['1rem',     { lineHeight: '1.5',  letterSpacing: '0'        }],
        'ui-sm': ['0.875rem', { lineHeight: '1.5',  letterSpacing: '0.005em'  }],
        'ui-xs': ['0.75rem',  { lineHeight: '1.5',  letterSpacing: '0.01em'   }],

        xs:   ['0.8125rem', { lineHeight: '1.125rem', letterSpacing: '0.01em'   }],
        sm:   ['0.9375rem', { lineHeight: '1.375rem', letterSpacing: '0.005em'  }],
        base: ['1.0625rem', { lineHeight: '1.625rem', letterSpacing: '0'        }],
        lg:   ['1.1875rem', { lineHeight: '1.875rem', letterSpacing: '-0.005em' }],
        xl:   ['1.3125rem', { lineHeight: '1.875rem', letterSpacing: '-0.01em'  }],
        '2xl':['1.625rem',  { lineHeight: '2.125rem', letterSpacing: '-0.015em' }],
        '3xl':['2rem',      { lineHeight: '2.375rem', letterSpacing: '-0.02em'  }],
        '4xl':['2.375rem',  { lineHeight: '2.625rem', letterSpacing: '-0.025em' }],
        '5xl':['3.25rem',   { lineHeight: '1.05',     letterSpacing: '-0.03em'  }],
        '6xl':['4rem',      { lineHeight: '1.05',     letterSpacing: '-0.03em'  }],
        '7xl':['4.5rem',   { lineHeight: '1',       letterSpacing: '-0.035em' }],
        '8xl':['6rem',     { lineHeight: '1',       letterSpacing: '-0.035em' }],
        '9xl':['8rem',     { lineHeight: '1',       letterSpacing: '-0.04em'  }],
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'glass-gradient': 'linear-gradient(135deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.05))',
        'glass-shine': 'linear-gradient(45deg, transparent 25%, rgba(255,255,255,0.1) 50%, transparent 75%)',
      },
      keyframes: {
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'fade-out': {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        'scale-in': {
          '0%': { transform: 'scale(0.95)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        'slide-in-from-bottom': {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        'slide-up-fade': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' },
        },
        'wiez-rise': {
          '0%': { clipPath: 'inset(100% 0 0 0)' },
          '55%': { clipPath: 'inset(0 0 0 0)' },
          '100%': { clipPath: 'inset(0 0 100% 0)' },
        },
        'wiez-breathe': {
          '0%, 100%': { opacity: '0.78', transform: 'scale(0.97)' },
          '50%': { opacity: '1', transform: 'scale(1)' },
        },
        'attention-beat': {
          '0%, 60%, 100%': { transform: 'scale(1) rotate(0deg)' },
          '8%': { transform: 'scale(1.08) rotate(-4deg)' },
          '16%': { transform: 'scale(1.08) rotate(4deg)' },
          '24%': { transform: 'scale(1.08) rotate(-3deg)' },
          '32%': { transform: 'scale(1) rotate(0deg)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.5s infinite',
        'attention-beat': 'attention-beat 2.4s ease-in-out infinite',
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'fade-in': 'fade-in 0.3s ease-out',
        'fade-out': 'fade-out 0.3s ease-out',
        'scale-in': 'scale-in 0.2s ease-out',
        'slide-in-from-bottom': 'slide-in-from-bottom 0.4s ease-out',
        'slide-up-fade': 'slide-up-fade 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        float: 'float 6s ease-in-out infinite',
        pulse: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'wiez-rise': 'wiez-rise 1.9s linear infinite',
        'wiez-breathe': 'wiez-breathe 2.4s ease-in-out infinite',
      },
      boxShadow: {
        'sm': '0 2px 8px -2px rgba(124, 58, 237, 0.06), var(--wiez-shadow-specular, 0 0 #0000)',
        DEFAULT: '0 4px 14px -2px rgba(124, 58, 237, 0.08), var(--wiez-shadow-specular, 0 0 #0000)',
        'md': '0 6px 20px -3px rgba(124, 58, 237, 0.10), 0 2px 6px -2px rgba(168, 85, 247, 0.06)',
        'lg': '0 10px 28px -4px rgba(124, 58, 237, 0.12), 0 4px 10px -2px rgba(168, 85, 247, 0.08)',
        'xl': '0 16px 36px -6px rgba(124, 58, 237, 0.14), 0 6px 16px -3px rgba(168, 85, 247, 0.10)',
        '2xl': '0 24px 48px -8px rgba(124, 58, 237, 0.18), 0 8px 24px -4px rgba(168, 85, 247, 0.12)',
        'inner': 'inset 0 2px 6px 0 rgba(147, 51, 234, 0.08)',
        'glass': '0 8px 32px 0 rgba(124, 58, 237, 0.08)',
        'glass-hover': '0 12px 36px 0 rgba(147, 51, 234, 0.16)',
        'glow': '0 0 20px rgba(147, 51, 234, 0.5)',
        'glow-sm': '0 0 10px rgba(147, 51, 234, 0.3)',
      },
    },
  },
  plugins: [],
}
