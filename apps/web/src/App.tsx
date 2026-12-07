import type { ReactElement } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router';
import { BoardPage } from './features/board/index.ts';
import { CANCELLATIONS_PATH, CancellationsPage } from './features/cancellations/index.ts';
import { ROUTE_PATH, RoutePage } from './features/route/index.ts';
import { STOP_PATH, STOPS_PATH, StopPage, StopsPage } from './features/stops/index.ts';
import { TimetableNotice } from './features/timetable/index.ts';
import { ThemeSelect } from './theme/index.ts';

function NotFoundPage(): ReactElement {
  return (
    <section>
      <h2>Page not found</h2>
      <p>
        <Link to="/">Back to the board</Link>
      </p>
    </section>
  );
}

export function App(): ReactElement {
  return (
    <>
      <header className="page-header">
        <div className="page-header-inner">
          <div className="page-title">
            <h1>Auckland delays</h1>
            <p>How late Auckland's buses, trains and ferries are running now.</p>
          </div>
          <nav aria-label="Main">
            <NavLink to="/" end>
              Live board
            </NavLink>
            <NavLink to={STOPS_PATH}>Stop departures</NavLink>
            <NavLink to={CANCELLATIONS_PATH}>Cancellations</NavLink>
          </nav>
          <ThemeSelect />
        </div>
      </header>
      <main className="page">
        <TimetableNotice />
        <Routes>
          <Route index element={<BoardPage />} />
          <Route path={ROUTE_PATH} element={<RoutePage />} />
          <Route path={STOPS_PATH} element={<StopsPage />} />
          <Route path={STOP_PATH} element={<StopPage />} />
          <Route path={CANCELLATIONS_PATH} element={<CancellationsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </>
  );
}
