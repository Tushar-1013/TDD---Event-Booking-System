import { Outlet } from 'react-router-dom';
import { Header } from './Header';

/** The frame around every page: header on top, page content in <main>. */
export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <Outlet />
      </main>
    </div>
  );
}
