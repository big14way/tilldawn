import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Tilldawn: will this solar package last the night?',
  description:
    'Paste a Nigerian solar installer’s ad or quote. Tilldawn flags missing or conflicting specs and shows, hour by hour, when the power will go off at night.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
