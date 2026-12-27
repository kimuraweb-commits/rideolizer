export type Theme = 'light';

export const themeService = {
  getStoredTheme: (): Theme => 'light',
  setStoredTheme: (_theme: Theme): void => {
    if (typeof window === 'undefined') return;
    document.documentElement.setAttribute('data-theme', 'light');
  },
  applyTheme: (_theme: Theme): void => {
    document.documentElement.setAttribute('data-theme', 'light');
  },
};
