import './globals.css';

export const metadata = {
  title: 'Workshop | BDO Advokater',
  description: 'Workshop for ledergruppen i BDO Advokater',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
};

export default function RootLayout({ children }) {
  return (
    <html lang="no">
      <body>{children}</body>
    </html>
  );
}
