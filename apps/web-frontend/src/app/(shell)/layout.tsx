import '../globals.css';
import Navbar from '../../components/navbar';

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
  <html suppressHydrationWarning>
  <body suppressHydrationWarning>
        <header className="navbar">
          <div className="container navbar-inner">
            <Navbar />
          </div>
        </header>
        <main className="container page">
          {children}
        </main>
      </body>
    </html>
  );
}
