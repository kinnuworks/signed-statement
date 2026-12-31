import type { Metadata, Viewport } from 'next';
import { Courier_Prime, Libre_Caslon_Condensed } from 'next/font/google';
import Link from 'next/link';
import './globals.css';

const display = Libre_Caslon_Condensed({ subsets: ['latin'], variable: '--f-display' });
const typed = Courier_Prime({ subsets: ['latin'], weight: ['400', '700'], variable: '--f-typed' });

export const metadata: Metadata = {
  metadataBase: new URL('https://signed-statement.vercel.app'),
  title: 'Signed Statement',
  description: 'Answer a written warning at work in ASL. Each answer is signed back to you, and only what you say yes to goes on the page.',
  twitter: { card: 'summary_large_image' },
  robots: { index: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${typed.variable}`}>
      <body>
        <header className="bar">
          <Link href="/">Signed Statement</Link>
          <p>For Deaf workers written up at work</p>
        </header>
        {children}
      </body>
    </html>
  );
}
