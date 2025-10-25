export const metadata = {
  title: 'UGC Mode AI — Agentic',
  description: 'Amélioration d’images et vidéo UGC (mode) — sans modification des visages ou vêtements.'
};

import './globals.css';
import React from 'react';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <div className="container">
          <header className="header">
            <h1>UGC Mode AI</h1>
            <p className="tagline">Améliorez vos visuels mode et générez une courte vidéo UGC</p>
          </header>
          <main>{children}</main>
          <footer className="footer">Conçu pour Vercel · Aucune altération de l’identité ou des vêtements</footer>
        </div>
      </body>
    </html>
  );
}
