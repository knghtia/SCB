export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>© {new Date().getFullYear()} Smart Courier Box</div>
          <div className="muted">Built with Next.js</div>
        </div>
      </div>
    </footer>
  );
}
