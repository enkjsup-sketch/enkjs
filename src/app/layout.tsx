import type { Metadata } from 'next';
import '../index.css';

export const metadata: Metadata = {
  title: 'E.N.K.J.S. Portal — Engineer Kamla Kant Ji Seva Samiti',
  description:
    'Official membership, donations, notifications, and administration portal for Engineer Kamla Kant Ji Seva Samiti (E.N.K.J.S.), Varanasi.',
  icons: {
    icon: '/enkjs-logo.jpg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
