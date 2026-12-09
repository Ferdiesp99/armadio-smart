import { NavLink } from 'react-router-dom';
import type { ComponentType, SVGProps } from 'react';
import { useKeyboardOpen } from './useKeyboardOpen';
import { BoxIcon, MapIcon, ScanIcon, SearchIcon, SettingsIcon } from './icons';

interface NavItem {
  to: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Mappa', Icon: MapIcon, end: true },
  { to: '/cerca', label: 'Cerca', Icon: SearchIcon },
  { to: '/scansiona', label: 'Scansiona', Icon: ScanIcon },
  { to: '/box', label: 'Box', Icon: BoxIcon },
  { to: '/impostazioni', label: 'Impostazioni', Icon: SettingsIcon },
];

export function BottomNav() {
  // Hidden while typing: the content (e.g. search results) stays visible above the keyboard.
  const keyboardOpen = useKeyboardOpen();
  return (
    <nav
      aria-label="Navigazione principale"
      hidden={keyboardOpen}
      data-testid="bottom-nav"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden"
    >
      <ul className="mx-auto flex max-w-3xl">
        {NAV_ITEMS.map(({ to, label, Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end ?? false}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  isActive ? 'text-link' : 'text-slate-600'
                }`
              }
            >
              <Icon />
              <span>{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
