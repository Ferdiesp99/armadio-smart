import { Link, useLocation } from 'react-router-dom';
import type { ComponentType, SVGProps } from 'react';
import { IconShirt } from '@tabler/icons-react';
import { useKeyboardOpen } from './useKeyboardOpen';
import { MapIcon, ScanIcon, SearchIcon, SettingsIcon } from './icons';

const ShirtIcon = () => <IconShirt size={24} stroke={2} aria-hidden="true" />;

interface NavItem {
  to: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Other paths where the tab counts as the current one. */
  also?: readonly string[];
}

/** "Armadio" holds the map and the box list (switch at the top of both pages). */
const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Armadio', Icon: MapIcon, also: ['/box'] },
  { to: '/capi', label: 'Capi', Icon: ShirtIcon },
  { to: '/cerca', label: 'Cerca', Icon: SearchIcon },
  { to: '/scansiona', label: 'Scansiona', Icon: ScanIcon },
  { to: '/impostazioni', label: 'Impostazioni', Icon: SettingsIcon },
];

function isCurrent(item: NavItem, pathname: string): boolean {
  if (item.to === '/') {
    return pathname === '/' || (item.also ?? []).some((p) => pathname.startsWith(p));
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function BottomNav() {
  // Hidden while typing: the content (e.g. search results) stays visible above the keyboard.
  const keyboardOpen = useKeyboardOpen();
  const { pathname } = useLocation();
  return (
    <nav
      aria-label="Navigazione principale"
      hidden={keyboardOpen}
      data-testid="bottom-nav"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden"
    >
      <ul className="mx-auto flex max-w-3xl">
        {NAV_ITEMS.map((item) => {
          const { to, label, Icon } = item;
          const current = isCurrent(item, pathname);
          return (
            <li key={to} className="flex-1">
              <Link
                to={to}
                aria-current={current ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  current ? 'text-link' : 'text-slate-600'
                }`}
              >
                <Icon />
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
