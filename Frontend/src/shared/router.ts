import { useCallback, useEffect, useState } from 'react';

export interface RouteState {
  pathname: string;
  search: string;
}

function getInitialRoute(): RouteState {
  if (typeof window === 'undefined') {
    return { pathname: '/', search: '' };
  }
  const searchParams = new URLSearchParams(window.location.search);
  const roleParam = searchParams.get('role');
  let pathname = window.location.pathname || '/';
  if (pathname === '/' && roleParam === 'restaurant') {
    pathname = '/restaurant';
  } else if (pathname === '/' && (roleParam === 'delivery' || roleParam === 'captain')) {
    pathname = '/delivery';
  } else if (pathname === '/' && roleParam === 'admin') {
    pathname = '/admin';
  }
  return {
    pathname: pathname.replace(/\/+$/, '') || '/',
    search: window.location.search || '',
  };
}

export function navigateApp(path: string, replace = false) {
  if (typeof window === 'undefined') return;
  const [rawPath, rawSearch] = path.split('?');
  const normalizedPath = rawPath.replace(/\/+$/, '') || '/';
  const nextUrl = rawSearch ? `${normalizedPath}?${rawSearch}` : normalizedPath;
  if (replace) {
    window.history.replaceState({}, '', nextUrl);
  } else {
    window.history.pushState({}, '', nextUrl);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function useAppRouter() {
  const [route, setRoute] = useState<RouteState>(() => getInitialRoute());

  useEffect(() => {
    const sync = () => {
      setRoute({
        pathname: (window.location.pathname || '/').replace(/\/+$/, '') || '/',
        search: window.location.search || '',
      });
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const navigate = useCallback((path: string, replace = false) => {
    navigateApp(path, replace);
  }, []);

  return {
    pathname: route.pathname,
    search: route.search,
    navigate,
  };
}
