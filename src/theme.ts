import { useColorScheme } from 'react-native';

const light = {
  dark: false,
  background: '#F6F5FA',
  surface: '#FFFFFF',
  surfaceAlt: '#EFEDF5',
  border: '#E2DFEA',
  text: '#16141C',
  textSecondary: '#625E70',
  textMuted: '#8E8A9B',
  accent: '#6D4AEF',
  accentSoft: '#EAE4FF',
  onAccent: '#FFFFFF',
  destructive: '#D92D20',
  overlay: 'rgba(10, 8, 20, 0.45)',
  tones: {
    danger: { bg: '#FEE4E2', fg: '#B42318' },
    warning: { bg: '#FFEAD5', fg: '#B93815' },
    caution: { bg: '#FEF0C7', fg: '#93370D' },
    neutral: { bg: '#EAECF0', fg: '#475467' },
    positive: { bg: '#DCFAE6', fg: '#067647' },
    love: { bg: '#FCE7F6', fg: '#C11574' },
  },
};

const dark: typeof light = {
  dark: true,
  background: '#0E0D12',
  surface: '#1A1820',
  surfaceAlt: '#24212C',
  border: '#2F2B38',
  text: '#F4F2FA',
  textSecondary: '#B4AFC2',
  textMuted: '#857F94',
  accent: '#9B82FF',
  accentSoft: '#2D2550',
  onAccent: '#0E0D12',
  destructive: '#F97066',
  overlay: 'rgba(0, 0, 0, 0.6)',
  tones: {
    danger: { bg: '#55160C', fg: '#FDA29B' },
    warning: { bg: '#511C10', fg: '#FDB022' },
    caution: { bg: '#4E1D09', fg: '#FEC84B' },
    neutral: { bg: '#2B2F38', fg: '#CFD4DC' },
    positive: { bg: '#053321', fg: '#75E0A7' },
    love: { bg: '#4E0D30', fg: '#FAA7E0' },
  },
};

export type Theme = typeof light;
export type Tone = keyof Theme['tones'];

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const font = {
  title: { fontSize: 28, fontWeight: '700' as const },
  heading: { fontSize: 20, fontWeight: '700' as const },
  section: { fontSize: 13, fontWeight: '600' as const, letterSpacing: 0.4, textTransform: 'uppercase' as const },
  body: { fontSize: 16 },
  bodyStrong: { fontSize: 16, fontWeight: '600' as const },
  small: { fontSize: 13 },
};
