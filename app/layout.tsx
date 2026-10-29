import type { Metadata, Viewport } from 'next';
import './globals.css';
import {faviconDataUrl} from '../lib/brand-variants';
import {themeBootstrap} from '../lib/browser-theme';

// タブアイコンはデータURLで配信し、認証付きリソースの追加要求をなくす。
export const metadata: Metadata = {
 title:'しずく',
 description:'日々の体調を、ひとことずつ。',
 icons:{
  icon:[{url:faviconDataUrl,sizes:'32x32',type:'image/svg+xml'}],
  apple:[{url:'/icons/apple-touch-icon-v10.png',sizes:'180x180',type:'image/png'}],
 }
};
export const viewport:Viewport={width:'device-width',initialScale:1,interactiveWidget:'resizes-content',viewportFit:'cover'};
export default function RootLayout({children}:{children:React.ReactNode}) {
 return <html lang="ja" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeBootstrap}}/><link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials"/></head><body>{children}</body></html>;
}
