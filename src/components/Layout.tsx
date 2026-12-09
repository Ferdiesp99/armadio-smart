import { Outlet } from 'react-router-dom';
import { BottomNav } from './BottomNav';

export function Layout() {
  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col print:block print:max-w-none">
      <main className="flex-1 px-4 pt-4 pb-24 print:p-0">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
