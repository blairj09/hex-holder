import type { Metadata } from 'next';
import { Archivo, Geist_Mono } from 'next/font/google';
import './globals.css';

const archivo = Archivo({
  variable: '--font-archivo',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Hex Sticker Holder | James Blair',
  description: 'Design a 3D-printable holder for your hex sticker collection, with optional lid artwork, and download the STL.',
};

// The tool is served at jamesblair.me/tools/sticker-holder/, so it shares the
// site's localStorage. Apply the visitor's stored theme (or the system one)
// before paint, the same way the site's theme.js does.
const themeScript = `(() => {
  let saved;
  try { saved = localStorage.getItem('theme'); } catch {}
  const theme = saved === 'light' || saved === 'dark'
    ? saved : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        className={`${archivo.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
