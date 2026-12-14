import { Navigate, type RouteObject } from 'react-router-dom';
import { Layout } from './components/Layout';
import { MapPage } from './features/map/MapPage';
import { SearchPage } from './features/search/SearchPage';
import { InventoryPage } from './features/inventory/InventoryPage';
import { GarmentPage } from './features/inventory/GarmentPage';
import { AddGarmentPage } from './features/inventory/AddGarmentPage';
import { CompletePage } from './features/inventory/CompletePage';
import { ImportCsvPage } from './features/inventory/ImportCsvPage';
import { WithdrawPage } from './features/moves/WithdrawPage';
import { DepositPage } from './features/moves/DepositPage';
import { ScanPage } from './features/scan/ScanPage';
import { BoxesPage } from './features/boxes/BoxesPage';
import { BoxDetailPage } from './features/boxes/BoxDetailPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { NotFoundPage } from './components/NotFoundPage';
import { PrintPage } from './features/print/PrintPage';
import { CompartmentsPage } from './features/compartments/CompartmentsPage';
import { StatsPage } from './features/stats/StatsPage';
import { BagPage } from './features/bag/BagPage';
import { WardrobesPage } from './features/wardrobes/WardrobesPage';
import { TransferPage } from './features/settings/TransferPage';
import { LayoutUpdatePage } from './features/update/LayoutUpdatePage';
import { LayoutUpdateGate } from './features/update/LayoutUpdateGate';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      {
        index: true,
        element: (
          <LayoutUpdateGate>
            <MapPage />
          </LayoutUpdateGate>
        ),
      },
      { path: 'aggiornamento', element: <LayoutUpdatePage /> },
      { path: 'capi', element: <InventoryPage /> },
      { path: 'capi/nuovo', element: <AddGarmentPage /> },
      { path: 'capi/completa', element: <CompletePage /> },
      { path: 'capi/importa', element: <ImportCsvPage /> },
      { path: 'capi/:garmentId', element: <GarmentPage /> },
      { path: 'cerca', element: <SearchPage /> },
      // English aliases used by the home-screen shortcuts and old links.
      { path: 'search', element: <Navigate to="/cerca" replace /> },
      { path: 'scan', element: <Navigate to="/scansiona" replace /> },
      { path: 'scansiona', element: <ScanPage /> },
      { path: 'box', element: <BoxesPage /> },
      // The QR code encodes `#/box/<boxId>`: this path must stay stable.
      { path: 'box/:boxId', element: <BoxDetailPage /> },
      { path: 'box/:boxId/preleva', element: <WithdrawPage /> },
      { path: 'box/:boxId/deposita', element: <DepositPage /> },
      { path: 'impostazioni', element: <SettingsPage /> },
      { path: 'stampa', element: <PrintPage /> },
      { path: 'vani', element: <CompartmentsPage /> },
      { path: 'statistiche', element: <StatsPage /> },
      { path: 'armadi', element: <WardrobesPage /> },
      { path: 'trasferisci', element: <TransferPage /> },
      { path: 'borsa', element: <BagPage /> },
      // three.js is large: the 3D view is loaded only when opened.
      {
        path: '3d',
        lazy: async () => ({
          Component: (await import('./features/view3d/View3DPage')).View3DPage,
        }),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
