import { Check, Palette, RotateCcw, X } from 'lucide-react';
import {
  ACCENT_OPTIONS,
  DEFAULT_USER_THEME,
  SURFACE_OPTIONS,
  resolveAccentHex,
  type AccentPreset,
  type SurfaceTheme,
  type UserThemePrefs,
} from '../utils/theme';

interface ThemeModalProps {
  open: boolean;
  theme: UserThemePrefs;
  onChangeTheme: (next: UserThemePrefs) => void;
  onClose: () => void;
}

export function ThemeModal({ open, theme, onChangeTheme, onClose }: ThemeModalProps) {
  if (!open) return null;

  const activeHex = resolveAccentHex(theme);

  const handleSurfaceChange = (surface: SurfaceTheme) => {
    onChangeTheme({ ...theme, surface });
  };

  const handleAccentChange = (accent: AccentPreset, customHex?: string) => {
    onChangeTheme({
      ...theme,
      accent,
      customHex: customHex ?? theme.customHex,
    });
  };

  const handleReset = () => {
    onChangeTheme(DEFAULT_USER_THEME);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-blue-600" />
              <h2 id="theme-modal-title" className="text-base font-semibold text-zinc-900">
                Colores de tu interfaz
              </h2>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Solo se guarda en tu navegador. Los demás usuarios conservan sus propios colores.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* Surface Themes */}
          <div>
            <p className="text-xs font-semibold text-zinc-900">Fondo y estilo de tarjetas</p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SURFACE_OPTIONS.map((opt) => {
                const active = theme.surface === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSurfaceChange(opt.id)}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20'
                        : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
                    }`}
                  >
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
                      style={{
                        backgroundColor: opt.bgPreview,
                        borderColor: opt.borderPreview,
                      }}
                    >
                      <span
                        className="h-4 w-4 rounded border"
                        style={{
                          backgroundColor: opt.cardPreview,
                          borderColor: opt.borderPreview,
                        }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-zinc-900">{opt.label}</p>
                      <p className="truncate text-[11px] text-zinc-500">{opt.description}</p>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-blue-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Presets + Custom Picker */}
          <div>
            <p className="text-xs font-semibold text-zinc-900">Color principal y de acentos</p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Se aplica al logo, enlaces activos, iconos de carpetas y selecciones.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map((item) => {
                const active = theme.accent === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAccentChange(item.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/10"
                      style={{ backgroundColor: item.hex }}
                    />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-medium text-zinc-900">Elegir cualquier color</p>
                <p className="font-mono text-[11px] uppercase tabular-nums text-zinc-500">
                  {activeHex}
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50">
                <input
                  type="color"
                  value={activeHex}
                  onChange={(e) => handleAccentChange('custom', e.target.value)}
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  aria-label="Selector de color personalizado"
                />
                Personalizar
              </label>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-2 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restablecer
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
