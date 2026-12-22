export type ThemeId = 'sunburst' | 'mint-pop' | 'cyber-berry' | 'midnight-arcade';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  ink: string;
  inkMuted: string;
  border: string;
  shadow: string;
  primary: string;
  primaryInk: string;
  secondary: string;
  secondaryInk: string;
  accent: string;
  accentInk: string;
  success: string;
  warning: string;
  danger: string;
  dangerInk: string;
  seatColors: [string, string, string, string];
}

export const DEFAULT_THEME_ID: ThemeId = 'sunburst';
export const THEME_STORAGE_KEY = 'boardgame_theme_id';

const SEAT_COLORS: [string, string, string, string] = [
  '#FF6B6B',
  '#38BDF8',
  '#4ADE80',
  '#FACC15',
];

const EXTRA_SEAT_COLORS: readonly string[] = [
  '#A78BFA',
  '#FB923C',
  '#F472B6',
  '#2DD4BF',
];

export function getSeatColor(theme: ThemePalette, seatIndex: number): string {
  if (seatIndex >= 0 && seatIndex < theme.seatColors.length) {
    return theme.seatColors[seatIndex];
  }
  const combined = [...theme.seatColors, ...EXTRA_SEAT_COLORS];
  return combined[((seatIndex % combined.length) + combined.length) % combined.length];
}

export const THEMES: readonly ThemePalette[] = [
  {
    id: 'sunburst',
    name: 'Nắng Boardgame',
    isDark: false,
    bg: '#FFF8E7',
    surface: '#FFFFFF',
    surfaceAlt: '#FEF0C7',
    ink: '#18181B',
    inkMuted: '#52525B',
    border: '#18181B',
    shadow: '#18181B',
    primary: '#FFD23F',
    primaryInk: '#18181B',
    secondary: '#38BDF8',
    secondaryInk: '#0C1929',
    accent: '#FF6B6B',
    accentInk: '#18181B',
    success: '#4ADE80',
    warning: '#FB923C',
    danger: '#F43F5E',
    dangerInk: '#FFFFFF',
    seatColors: [...SEAT_COLORS],
  },
  {
    id: 'mint-pop',
    name: 'Bạc Hà Pop',
    isDark: false,
    bg: '#ECFDF5',
    surface: '#FFFFFF',
    surfaceAlt: '#D1FAE5',
    ink: '#0F172A',
    inkMuted: '#475569',
    border: '#0F172A',
    shadow: '#0F172A',
    primary: '#34D399',
    primaryInk: '#06281E',
    secondary: '#A78BFA',
    secondaryInk: '#1E1038',
    accent: '#FB923C',
    accentInk: '#18181B',
    success: '#22C55E',
    warning: '#FACC15',
    danger: '#EF4444',
    dangerInk: '#FFFFFF',
    seatColors: [...SEAT_COLORS],
  },
  {
    id: 'cyber-berry',
    name: 'Kẹo Dâu Cá Tính',
    isDark: false,
    bg: '#FFF1F2',
    surface: '#FFFFFF',
    surfaceAlt: '#FFE4E6',
    ink: '#1E1B4B',
    inkMuted: '#4C477A',
    border: '#1E1B4B',
    shadow: '#1E1B4B',
    primary: '#FB7185',
    primaryInk: '#1E1B4B',
    secondary: '#FACC15',
    secondaryInk: '#1E1B4B',
    accent: '#60A5FA',
    accentInk: '#0F172A',
    success: '#4ADE80',
    warning: '#F59E0B',
    danger: '#E11D48',
    dangerInk: '#FFFFFF',
    seatColors: [...SEAT_COLORS],
  },
  {
    id: 'midnight-arcade',
    name: 'Đêm Arcade',
    isDark: true,
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#2B3548',
    ink: '#F9FAFB',
    inkMuted: '#CBD5E1',
    border: '#F8FAFC',
    shadow: '#000000',
    primary: '#FACC15',
    primaryInk: '#111827',
    secondary: '#22D3EE',
    secondaryInk: '#082F49',
    accent: '#F472B6',
    accentInk: '#111827',
    success: '#4ADE80',
    warning: '#FB923C',
    danger: '#FB7185',
    dangerInk: '#111827',
    seatColors: [...SEAT_COLORS],
  },
];

export function isValidThemeId(id: string): id is ThemeId {
  return THEMES.some((theme) => theme.id === id);
}

export function getThemeById(id: ThemeId): ThemePalette {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}
