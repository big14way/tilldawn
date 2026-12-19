import type { Metadata } from 'next';
import { Anton, Hanken_Grotesk } from 'next/font/google';
import './globals.css';

const display = Anton({ weight: '400', subsets: ['latin'], variable: '--font-display', display: 'swap' });
const text = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-text', display: 'swap' });

export const metadata: Metadata = {
  title: 'Tilldawn: will this solar package last the night?',
  description:
    'Paste a Nigerian solar installer’s ad or quote. Tilldawn flags missing or conflicting specs and shows, hour by hour, when the power will go off at night.',
  metadataBase: new URL('https://tilldawn.vercel.app'),
  openGraph: { title: 'Tilldawn: will this solar package last the night?', description: 'Paste a solar installer’s ad. See what time the power goes off.', url: '/', siteName: 'Tilldawn', type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
