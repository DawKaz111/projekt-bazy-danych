// app/layout.tsx
import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import { Suspense } from 'react';

export const metadata: Metadata = {
  title: 'System Turniejowy',
  description: 'Aplikacja do zarządzania turniejami e-sportowymi',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pl" suppressHydrationWarning>
      <body className="bg-slate-950 text-white min-h-screen" suppressHydrationWarning>
        <AuthProvider>
          <Suspense>
            <Navbar />
            {children}
          </Suspense>
        </AuthProvider>
      </body>
    </html>
  );
}