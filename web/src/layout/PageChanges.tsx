import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { closeWindowsOfOtherPages } from './windowSteps';

/** Around every page: no window outlives the page it was opened on. */
export function PageChanges() {
  const { pathname } = useLocation();
  useEffect(closeWindowsOfOtherPages, [pathname]);
  return <Outlet />;
}
