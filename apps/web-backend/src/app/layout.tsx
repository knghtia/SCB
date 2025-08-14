import './globals.css';
import React from 'react';
import Logo from './logo';

export const metadata = {
  title: 'SCB Backend',
  description: 'Smart Courier Box backend utilities',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <header className="navbar">
          <div className="container navbar-inner">
            <div className="row" style={{ gap: 10, alignItems: 'center' }}>
              <Logo />
              <span className="brand" style={{ fontSize: 14, color: 'var(--color-muted)' }}>SCB Backend</span>
            </div>
            <div className="nav-links">
              <a className="nav-link" href="/">Home</a>
              <a className="nav-link" href="/health">Health</a>
              <a className="nav-link" href="/docs">Docs</a>
            </div>
          </div>
        </header>
        <main className="container page">{children}</main>
        <footer className="footer">
          <div className="container">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div>© {new Date().getFullYear()} Smart Courier Box</div>
              <div className="muted">Built with Next.js</div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
