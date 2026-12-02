export default function Header({ title, children }) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <img src="/bdo-logo.svg" alt="BDO" className="logo" />
        {title && <span className="topbar-title">{title}</span>}
      </div>
      <div className="topbar-right">{children}</div>
    </header>
  );
}

export async function logout() {
  await fetch('/api/logout', { method: 'POST' }).catch(() => {});
  window.location.replace('/');
}
