export type SurfaceTheme = 'classic' | 'warm' | 'sky' | 'sage' | 'night';

export type AccentPreset =
  | 'cobalt'
  | 'emerald'
  | 'indigo'
  | 'amber'
  | 'rose'
  | 'graphite'
  | 'custom';

export interface UserThemePrefs {
  surface: SurfaceTheme;
  accent: AccentPreset;
  customHex: string;
}

const THEME_STORAGE_KEY = 'nubeteca_user_theme_v1';

export const DEFAULT_USER_THEME: UserThemePrefs = {
  surface: 'classic',
  accent: 'cobalt',
  customHex: '#2563eb',
};

export const SURFACE_OPTIONS: {
  id: SurfaceTheme;
  label: string;
  description: string;
  bgPreview: string;
  cardPreview: string;
  borderPreview: string;
}[] = [
  {
    id: 'classic',
    label: 'Blanco clásico',
    description: 'Limpio y luminoso',
    bgPreview: '#fafafa',
    cardPreview: '#ffffff',
    borderPreview: '#e4e4e7',
  },
  {
    id: 'warm',
    label: 'Papel cálido',
    description: 'Tono crema suave para leer',
    bgPreview: '#f6f1e7',
    cardPreview: '#fffdf8',
    borderPreview: '#e5dccb',
  },
  {
    id: 'sky',
    label: 'Brisa azul',
    description: 'Fresco y sereno',
    bgPreview: '#f1f6fc',
    cardPreview: '#ffffff',
    borderPreview: '#d8e4f3',
  },
  {
    id: 'sage',
    label: 'Menta suave',
    description: 'Verde natural descansado',
    bgPreview: '#f2f7f4',
    cardPreview: '#ffffff',
    borderPreview: '#d5e5dc',
  },
  {
    id: 'night',
    label: 'Noche serena',
    description: 'Oscuro con alto contraste',
    bgPreview: '#0f1218',
    cardPreview: '#171b23',
    borderPreview: '#2b3240',
  },
];

export const ACCENT_OPTIONS: {
  id: Exclude<AccentPreset, 'custom'>;
  label: string;
  hex: string;
}[] = [
  { id: 'cobalt', label: 'Cobalto', hex: '#2563eb' },
  { id: 'emerald', label: 'Esmeralda', hex: '#059669' },
  { id: 'indigo', label: 'Índigo', hex: '#6366f1' },
  { id: 'amber', label: 'Terracota', hex: '#d97706' },
  { id: 'rose', label: 'Coral', hex: '#e11d48' },
  { id: 'graphite', label: 'Grafito', hex: '#475569' },
];

export function resolveAccentHex(prefs: UserThemePrefs): string {
  if (prefs.accent === 'custom') {
    return /^#[0-9a-fA-F]{6}$/.test(prefs.customHex) ? prefs.customHex : '#2563eb';
  }
  const found = ACCENT_OPTIONS.find((item) => item.id === prefs.accent);
  return found ? found.hex : '#2563eb';
}

export function loadUserTheme(): UserThemePrefs {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_THEME;
    const parsed = JSON.parse(raw) as Partial<UserThemePrefs>;
    const validSurface = SURFACE_OPTIONS.some((s) => s.id === parsed.surface)
      ? (parsed.surface as SurfaceTheme)
      : DEFAULT_USER_THEME.surface;
    const validAccent =
      parsed.accent === 'custom' || ACCENT_OPTIONS.some((a) => a.id === parsed.accent)
        ? (parsed.accent as AccentPreset)
        : DEFAULT_USER_THEME.accent;
    const validHex =
      typeof parsed.customHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.customHex)
        ? parsed.customHex
        : DEFAULT_USER_THEME.customHex;
    return {
      surface: validSurface,
      accent: validAccent,
      customHex: validHex,
    };
  } catch {
    return DEFAULT_USER_THEME;
  }
}

export function saveUserTheme(prefs: UserThemePrefs): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function applyUserTheme(prefs: UserThemePrefs): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-surface', prefs.surface);
  root.setAttribute('data-accent', prefs.accent);
  root.style.setProperty('--user-accent', resolveAccentHex(prefs));
}
