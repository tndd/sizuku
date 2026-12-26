// Keep these launch fallbacks aligned with --bg in app/styles/tokens.css (covered by tests).
export const themeBackground = { light: '#f6f8f5', dark: '#151a17' } as const;

export function syncBrowserTheme(dark: boolean) {
  const theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  const background =
    getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() ||
    themeBackground[theme];
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', background);
}

// Script-owned theme bootstrap running before React hydration to avoid flash of wrong theme.
export const themeBootstrap = `(function(){
 var theme='system';
 try { var saved=localStorage.getItem('sizuku-theme'); if(saved==='dark'||saved==='light') theme=saved; } catch(e) {}
 var dark=theme==='dark'||(theme==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);
 document.documentElement.dataset.theme=dark?'dark':'light';
 var meta=document.querySelector('meta[name="theme-color"]');
 if(!meta){meta=document.createElement('meta');meta.name='theme-color';document.head.appendChild(meta);}
 meta.setAttribute('content',dark?'${themeBackground.dark}':'${themeBackground.light}');
})();`;
