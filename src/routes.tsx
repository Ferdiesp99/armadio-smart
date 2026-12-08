import type { RouteObject } from 'react-router-dom';
import { Layout } from './components/Layout';
import { MapPage } from './features/map/MapPage';
import { SearchPage } from './features/search/SearchPage';
import { ScanPage } from './features/scan/ScanPage';
import { BoxesPage } from './features/boxes/BoxesPage';
import { BoxDetailPage } from './features/boxes/BoxDetailPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { NotFoundPage } from './components/NotFoundPage';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <MapPage /> },
      { path: 'cerca', element: <SearchPage /> },
      { path: 'scansiona', element: <ScanPage /> },
      { path: 'box', element: <BoxesPage /> },
      // The QR code encodes `#/box/<boxId>`: this path must stay stable.
      { path: 'box/:boxId', element: <BoxDetailPage /> },
      { path: 'impostazioni', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
