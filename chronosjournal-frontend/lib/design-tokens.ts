/**
 * Design Tokens for ChronosJournal
 * Generated from seed: 6cc04335921e0dbc7940bcde1033e2938b9c22489f80d02e922d97768f4aeb43
 * Based on: ChronosJournal + Sepolia + 202412 + ChronosJournal.sol
 */

// Color Palette (from seed 6cc04335)
export const colors = {
  light: {
    primary: {
      50: '#F3F1FF',
      100: '#E8E4FF',
      200: '#D4CEFF',
      300: '#B5ACFF',
      400: '#8F80FF',
      500: '#6C5CE7', // Main primary
      600: '#5745D4',
      700: '#4A38B3',
      800: '#3D2F93',
      900: '#342A77',
    },
    secondary: {
      50: '#F0FDFC',
      100: '#CCFBF1',
      200: '#99F6E4',
      300: '#5EEAD4',
      400: '#2DD4BF',
      500: '#00C9A7', // Main secondary
      600: '#00A688',
      700: '#00846F',
      800: '#00685A',
      900: '#00554B',
    },
    accent: {
      50: '#FFF4ED',
      100: '#FFE6D5',
      200: '#FFCCAA',
      300: '#FFA875',
      400: '#FF7A3D',
      500: '#FF6B43', // Main accent
      600: '#EE4D2B',
      700: '#CC3A1F',
      800: '#A82F1C',
      900: '#8B2B1B',
    },
    neutral: {
      50: '#F8F9FA',
      100: '#F1F3F5',
      200: '#E9ECEF',
      300: '#DEE2E6',
      400: '#CED4DA',
      500: '#ADB5BD',
      600: '#868E96',
      700: '#495057',
      800: '#343A40',
      900: '#2D3436', // Main neutral
    },
    background: '#FFFFFF',
    foreground: '#2D3436',
    card: '#FFFFFF',
    cardForeground: '#2D3436',
    border: '#E9ECEF',
    input: '#F1F3F5',
    ring: '#6C5CE7',
  },
  dark: {
    primary: {
      50: '#342A77',
      100: '#3D2F93',
      200: '#4A38B3',
      300: '#5745D4',
      400: '#6C5CE7',
      500: '#8F80FF', // Main primary (lighter in dark)
      600: '#B5ACFF',
      700: '#D4CEFF',
      800: '#E8E4FF',
      900: '#F3F1FF',
    },
    secondary: {
      50: '#00554B',
      100: '#00685A',
      200: '#00846F',
      300: '#00A688',
      400: '#00C9A7',
      500: '#2DD4BF', // Main secondary (lighter in dark)
      600: '#5EEAD4',
      700: '#99F6E4',
      800: '#CCFBF1',
      900: '#F0FDFC',
    },
    accent: {
      50: '#8B2B1B',
      100: '#A82F1C',
      200: '#CC3A1F',
      300: '#EE4D2B',
      400: '#FF6B43',
      500: '#FF7A3D', // Main accent (lighter in dark)
      600: '#FFA875',
      700: '#FFCCAA',
      800: '#FFE6D5',
      900: '#FFF4ED',
    },
    neutral: {
      50: '#1A1D23',
      100: '#252932',
      200: '#2F3540',
      300: '#3A4150',
      400: '#4A5468',
      500: '#5A6780',
      600: '#6B7A98',
      700: '#7D8DB0',
      800: '#9AA5C4',
      900: '#E4E6EB', // Main foreground (lighter)
    },
    background: '#1A1D23',
    foreground: '#E4E6EB',
    card: '#252932',
    cardForeground: '#E4E6EB',
    border: '#2F3540',
    input: '#252932',
    ring: '#8F80FF',
  },
};

// Typography
export const typography = {
  fontFamily: {
    sans: ['Inter', 'system-ui', 'sans-serif'],
    mono: ['Fira Code', 'Consolas', 'monospace'],
  },
  fontSize: {
    xs: ['0.75rem', { lineHeight: '1.5' }],      // 12px
    sm: ['0.875rem', { lineHeight: '1.5' }],     // 14px
    base: ['1rem', { lineHeight: '1.6' }],       // 16px (compact) / 1.8 (comfortable)
    lg: ['1.125rem', { lineHeight: '1.6' }],     // 18px
    xl: ['1.25rem', { lineHeight: '1.5' }],      // 20px
    '2xl': ['1.5rem', { lineHeight: '1.4' }],    // 24px
    '3xl': ['1.875rem', { lineHeight: '1.3' }],  // 30px
    '4xl': ['2.25rem', { lineHeight: '1.2' }],   // 36px
    '5xl': ['3rem', { lineHeight: '1.1' }],      // 48px
  },
  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
};

// Spacing (8px base unit)
export const spacing = {
  0: '0',
  1: '0.25rem',   // 4px
  2: '0.5rem',    // 8px (base)
  3: '0.75rem',   // 12px
  4: '1rem',      // 16px
  5: '1.25rem',   // 20px
  6: '1.5rem',    // 24px
  8: '2rem',      // 32px
  10: '2.5rem',   // 40px
  12: '3rem',     // 48px
  16: '4rem',     // 64px
  20: '5rem',     // 80px
  24: '6rem',     // 96px
};

// Border Radius
export const borderRadius = {
  none: '0',
  sm: '0.25rem',   // 4px (input)
  md: '0.5rem',    // 8px (button)
  lg: '0.75rem',   // 12px (card)
  xl: '1rem',      // 16px
  '2xl': '1.5rem', // 24px
  full: '9999px',
};

// Shadows
export const shadows = {
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
  lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  '2xl': '0 25px 50px -12px rgb(0 0 0 / 0.25)',
  inner: 'inset 0 2px 4px 0 rgb(0 0 0 / 0.05)',
};

// Transitions
export const transitions = {
  fast: '200ms ease-out',
  base: '300ms ease-out',
  slow: '500ms ease-out',
  easeIn: '300ms ease-in',
};

// Density variants
export const density = {
  compact: {
    spacing: 1,        // 1x spacing
    fontSize: 0.9,     // 0.9x font size
    lineHeight: 1.6,
  },
  comfortable: {
    spacing: 1.25,     // 1.25x spacing
    fontSize: 1,       // 1x font size
    lineHeight: 1.8,
  },
};

// Responsive breakpoints
export const breakpoints = {
  mobile: '640px',
  tablet: '1024px',
  desktop: '1280px',
};

// Z-index scale
export const zIndex = {
  base: 0,
  dropdown: 1000,
  sticky: 1020,
  fixed: 1030,
  modalBackdrop: 1040,
  modal: 1050,
  popover: 1060,
  tooltip: 1070,
};

export const designTokens = {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
  transitions,
  density,
  breakpoints,
  zIndex,
};

export default designTokens;
