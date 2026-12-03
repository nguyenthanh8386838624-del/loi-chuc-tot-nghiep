import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  inviteToken?: string | null;
}

export function Navbar({ inviteToken }: NavbarProps) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const inviteHome = inviteToken ? `/invite/${inviteToken}` : '/';
  const wishHref = inviteToken ? `/wishes/new?token=${encodeURIComponent(inviteToken)}` : '/wishes/new';

  const navItems = [
    { label: 'Thiệp mời', to: inviteHome, active: location.pathname === '/' || location.pathname.startsWith('/invite/') },
    { label: 'Gửi lời chúc', to: wishHref, active: location.pathname === '/wishes/new' },
    { label: 'Sổ lưu niệm', to: '/memories', active: location.pathname === '/memories' },
    { label: 'Quản trị', to: '/admin', active: location.pathname === '/admin' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#D4B478]/20 bg-[#081726]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3 sm:px-6">
        {/* Zone 1: Single-line Editorial Brand Title */}
        <Link
          to={inviteHome}
          className="font-editorial text-xl font-semibold tracking-tight text-[#FFF8ED] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D4B478]"
        >
          Nguyễn Văn Thạnh
        </Link>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b ${
                item.active
                  ? 'text-[#D4B478] border-[#D4B478]'
                  : 'text-[#FFF8ED]/75 border-transparent hover:text-[#FFF8ED] hover:border-[#D4B478]/40'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to={wishHref}
            className="hidden sm:inline-flex items-center justify-center rounded-md bg-[#D4B478] px-4 py-2 text-xs font-semibold text-[#081726] transition-colors hover:bg-[#e4c890] whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Gửi kỷ niệm
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileOpen}
            className="inline-flex md:hidden items-center justify-center rounded-md border border-[#D4B478]/30 p-2 text-[#FFF8ED] min-h-[44px] min-w-[44px]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Điều hướng di động"
          className="border-t border-[#D4B478]/15 bg-[#081726] px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium ${
                  item.active
                    ? 'bg-[#122A40] text-[#D4B478]'
                    : 'text-[#FFF8ED]/85 hover:bg-[#122A40]/60'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
