import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'しずく', description: '日々の体調を、ひとことずつ。' };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="ja"><body>{children}</body></html>; }
