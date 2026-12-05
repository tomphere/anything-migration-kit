import React from 'react';

export const metadata = {
  title: 'ClientPulse AI — Exported from Anything',
  description: 'Client reporting and AI briefing portal exported before shutdown.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
