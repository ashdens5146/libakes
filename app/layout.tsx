import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'LiBakes — Homemade by Linet', template: '%s | LiBakes' },
  description: 'Rum plum cakes and chocolate brownies, homemade by Linet. Choose your bake, weight, and requested delivery date.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-scroll-behavior="smooth"><body>{children}</body></html>;
}
