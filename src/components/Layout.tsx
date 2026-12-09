import { Outlet } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { UndoProvider } from './UndoToast';
import { WardrobeSwitcher } from './WardrobeSwitcher';
import { InstallBanner } from './InstallBanner';
import { PwaUpdater } from './PwaUpdater';
import { BackupReminder } from './BackupReminder';

export function Layout() {
  return (
    <UndoProvider>
      <div className="mx-auto flex min-h-full max-w-3xl flex-col print:block print:max-w-none">
        <main className="flex-1 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))] print:p-0">
          <InstallBanner />
          <BackupReminder />
          <WardrobeSwitcher />
          <Outlet />
        </main>
        <BottomNav />
        <PwaUpdater />
      </div>
    </UndoProvider>
  );
}
