import type { Metadata } from 'next';
import { Geist_Mono } from 'next/font/google';
import './globals.css';

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Hex Sticker Holder',
  description: 'Design a 3D-printable holder for your hex sticker collection, with optional lid artwork, and download the STL.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* Optional host theme. Wherever the tool is served, that origin's
            /brand/brand.css can override the --tool-* variables in
            globals.css. With no such file the neutral defaults stay. */}
        {/* oxlint-disable-next-line next/no-css-tags -- the host theme is a runtime, same-origin sheet that is not part of the build. */}
        <link rel="stylesheet" href="/brand/brand.css" precedence="brand" />
      </head>
      <body
        className={`${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
