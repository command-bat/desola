import type { Metadata } from 'next';
import { Anton, Archivo_Black, Space_Grotesk } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
});

const archivoBlack = Archivo_Black({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-archivo-black',
});

const anton = Anton({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-anton',
});

export const metadata: Metadata = {
  title: 'Cortes De Sola — Vídeos, Votação & Ranking',
  description:
    'Faça upload de cortes do De Sola, vote nos melhores momentos de Gil, Certezas, Piero, Walace, Capita, VSR e Octavio e acompanhe o ranking.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${spaceGrotesk.variable} ${archivoBlack.variable} ${anton.variable}`}
    >
      <body className="min-h-screen flex flex-col bg-halftone text-[#0D0D0D] antialiased">
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
