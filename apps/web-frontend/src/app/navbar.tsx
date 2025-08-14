"use client";
import { usePathname } from 'next/navigation';

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <a className={`nav-link ${active ? 'active' : ''}`} href={href}>{children}</a>
  );
}

export default function Navbar() {
  return (
    <nav className="container" aria-label="Primary">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="row" style={{ gap: 10 }}>
          <a className="brand" href="/">Smart Courier Box</a>
        </div>
        <div className="nav-links">
          <Link href="/">Home</Link>
          <Link href="/auth">Auth</Link>
          <Link href="/profile">Profile</Link>
          <Link href="/history">History</Link>
          <Link href="/qr">QR</Link>
          <Link href="/p">P</Link>
        </div>
      </div>
    </nav>
  );
}
