export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>
        <nav style={{ padding: 12, borderBottom: '1px solid #eee' }}>
          <a href="/" style={{ marginRight: 12 }}>Home</a>
          <a href="/auth" style={{ marginRight: 12 }}>Auth</a>
          <a href="/profile" style={{ marginRight: 12 }}>Profile</a>
          <a href="/history" style={{ marginRight: 12 }}>History</a>
          <a href="/qr" style={{ marginRight: 12 }}>QR</a>
          <a href="/p" style={{ marginRight: 12 }}>P</a>
        </nav>
        <div>{children}</div>
      </body>
    </html>
  );
}
