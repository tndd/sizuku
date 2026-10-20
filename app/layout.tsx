import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'しずく', description: '日々の体調を、ひとことずつ。', icons: {icon:[{url:'/icons/favicon-32.png',sizes:'32x32',type:'image/png'},{url:'/icons/shizuku.svg',type:'image/svg+xml'}],apple:[{url:'/icons/apple-touch-icon.png',sizes:'180x180',type:'image/png'}]} };
export const viewport: Viewport = {width:'device-width',initialScale:1,interactiveWidget:'resizes-content'};
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="ja"><body>{children}</body></html>; }
