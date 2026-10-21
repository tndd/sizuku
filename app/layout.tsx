import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'しずく', description: '日々の体調を、ひとことずつ。', icons: {icon:[{url:'/icons/icon-192.png?v=5',sizes:'192x192',type:'image/png'},{url:'/icons/icon-512.png?v=5',sizes:'512x512',type:'image/png'},{url:'/icons/favicon-32.png?v=5',sizes:'32x32',type:'image/png'},{url:'/icons/shizuku.svg?v=5',type:'image/svg+xml'}],apple:[{url:'/icons/apple-touch-icon.png?v=5',sizes:'180x180',type:'image/png'}]} };
export const viewport: Viewport = {width:'device-width',initialScale:1,interactiveWidget:'resizes-content'};
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="ja"><head><link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials"/></head><body>{children}</body></html>; }
