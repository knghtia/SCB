"use client";
import { usePathname } from 'next/navigation';
import Logo from './logo';

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <a className={`nav-link ${active ? 'active' : ''}`} href={href}>{children}</a>
  );
}

export default function Navbar() {
  return (
    <>
      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
        <Logo />
        <span className="brand" style={{ fontSize: 14, color: 'var(--color-muted)' }}>SCB Frontend</span>
      </div>
      <div className="nav-links">
        <Link href="/">Home</Link>
        <Link href="/health">Health</Link>
        <Link href="/docs">Docs</Link>
      </div>
    </>
  );
}
