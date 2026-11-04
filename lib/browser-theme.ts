// Keep these launch fallbacks aligned with --bg in globals.css (covered by tests).
export const themeBackground = {light:'#f8faf7',dark:'#171c19'} as const;

export function syncBrowserTheme(dark:boolean) {
 const theme=dark?'dark':'light';
 document.documentElement.dataset.theme=theme;
 const background=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()||themeBackground[theme];
 let meta=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
 if(!meta){meta=document.createElement('meta');meta.name='theme-color';document.head.appendChild(meta);}
 meta.setAttribute('content',background);
}

// This meta is exclusively script-owned. React 19 matches hoisted meta by content;
// mutating a React-owned light meta before hydration would create a second meta.
// Runs in the head, before React starts. A manual choice takes precedence over the OS.
// Storage may be unavailable; that must not prevent the OS fallback or app startup.
export const themeBootstrap = `(function(){
 var theme='system';
 try { var saved=localStorage.getItem('sizuku-theme'); if(saved==='dark'||saved==='light') theme=saved; } catch(e) {}
 var dark=theme==='dark'||(theme==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);
 document.documentElement.dataset.theme=dark?'dark':'light';
 var meta=document.querySelector('meta[name="theme-color"]');
 if(!meta){meta=document.createElement('meta');meta.name='theme-color';document.head.appendChild(meta);}
 meta.setAttribute('content',dark?'${themeBackground.dark}':'${themeBackground.light}');
 var tagStyle='pill';
 try { var savedTagStyle=localStorage.getItem('sizuku-tag-style'); if(savedTagStyle==='underline'||savedTagStyle==='dot') tagStyle=savedTagStyle; } catch(e) {}
 document.documentElement.dataset.tagStyle=tagStyle;
 var tagDotFill='60';
 try { var savedTagDotFill=localStorage.getItem('sizuku-tag-dot-fill'); if(savedTagDotFill==='100'||savedTagDotFill==='80'||savedTagDotFill==='40'||savedTagDotFill==='25') tagDotFill=savedTagDotFill; } catch(e) {}
 document.documentElement.dataset.tagDotFill=tagDotFill;
 var sizeDefaults={bubbleFont:16,bubblePadY:8,bubblePadX:8,chipPadY:3};
 var sizeRanges={bubbleFont:[13,19],bubblePadY:[0,16],bubblePadX:[0,16],chipPadY:[1,5]};
 var savedSizes=null;
 try { var rawSizes=localStorage.getItem('sizuku-sizes'); if(rawSizes) savedSizes=JSON.parse(rawSizes); } catch(e) {}
 var pickSize=function(key,legacyKey){ var v=savedSizes?Number(savedSizes[key]):NaN; if(!isFinite(v)&&legacyKey&&savedSizes) v=Number(savedSizes[legacyKey]); var r=sizeRanges[key]; return isFinite(v)?Math.min(r[1],Math.max(r[0],v)):sizeDefaults[key]; };
 try { var rootStyle=document.documentElement.style; if(rootStyle&&rootStyle.setProperty){ rootStyle.setProperty('--bubble-font-size',pickSize('bubbleFont')+'px'); rootStyle.setProperty('--bubble-pad-y',pickSize('bubblePadY')+'px'); rootStyle.setProperty('--bubble-pad-x',pickSize('bubblePadX','bubblePadRight')+'px'); rootStyle.setProperty('--chip-pad-y',pickSize('chipPadY')+'px'); } } catch(e) {}
})();`;
