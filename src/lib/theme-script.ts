export const THEME_STORAGE_KEY = 'theme'

/**
 * Runs before hydration (next/script `beforeInteractive` in the root layout) so the page never
 * flashes the wrong theme. Kept as a string because it must execute before React loads.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='light'&&t!=='dark')t='system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light'}catch(_){}})()`
