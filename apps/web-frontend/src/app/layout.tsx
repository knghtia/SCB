import './globals.css';
import { AuthProvider } from '../lib/auth-context';
import Navbar from '../components/navbar';
import Footer from '../components/footer';

export const metadata = {
  title: 'SCB Frontend',
  description: 'Smart Courier Box · Web Frontend',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
  <html lang="en" suppressHydrationWarning>
  <body suppressHydrationWarning>
        <AuthProvider>
          <header className="navbar">
            <div className="container navbar-inner">
              <Navbar />
            </div>
          </header>
          <main className="container page">{children}</main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}
