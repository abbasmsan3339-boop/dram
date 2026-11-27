import { LogIn } from 'lucide-react';
import { UserProfileData } from '../types/drama';

export type NavSection = 'home' | 'trending' | 'romance' | 'mylist' | 'admin';

interface HeaderProps {
  activeNav: NavSection;
  userProfile: UserProfileData | null;
  isAdmin: boolean;
  onSelectNav: (nav: NavSection) => void;
  onOpenAuth: () => void;
  onOpenProfile: () => void;
}

export function Header({
  activeNav,
  userProfile,
  isAdmin,
  onSelectNav,
  onOpenAuth,
  onOpenProfile,
}: HeaderProps) {
  const navLinks: Array<{ id: NavSection; label: string }> = [
    { id: 'home', label: 'الرئيسية' },
    { id: 'trending', label: 'الأكثر مشاهدة' },
    { id: 'romance', label: 'رومانسي' },
    { id: 'mylist', label: 'قائمتي' },
    ...(isAdmin ? [{ id: 'admin' as NavSection, label: 'لوحة الإدارة' }] : []),
  ];

  const initials = (userProfile?.displayName || userProfile?.email || 'م')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectNav('home')}
          className="font-display shrink-0 whitespace-nowrap text-xl font-extrabold tracking-tight text-white transition-colors hover:text-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-md px-1"
        >
          ومضة دراما
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {navLinks.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`shrink-0 whitespace-nowrap py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-sm ${
                  isActive
                    ? 'text-white underline decoration-rose-500 decoration-2 underline-offset-8'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Account / Sign-In Action */}
        <div className="shrink-0">
          {userProfile ? (
            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex min-h-[40px] max-w-[180px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              {userProfile.photoURL ? (
                <img
                  src={userProfile.photoURL}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="h-6 w-6 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                  {initials}
                </span>
              )}
              <span className="truncate">{userProfile.displayName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تسجيل الدخول</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
