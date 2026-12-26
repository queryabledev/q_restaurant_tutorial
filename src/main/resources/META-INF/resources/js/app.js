import { byId } from './utils.js';
import * as BookingController from './components/BookingController.js';
import * as CalendarController from './components/CalendarController.js';
import * as GuestController from './components/GuestController.js';
import * as GuestHistoryController from './components/GuestHistoryController.js';
import * as InspectorController from './components/InspectorController.js';
import * as LogEntryController from './components/LogEntryController.js';
import * as ReportController from './components/ReportController.js';
import * as ReservationController from './components/ReservationController.js';
import * as RestaurantTableController from './components/RestaurantTableController.js';

async function initHome(showDetails, refresh) {
  let selected;
  const updateBooking = await BookingController.init(refresh);
  const showTables = await RestaurantTableController.init(updateBooking, showDetails);
  await CalendarController.init(date => {
    selected = date;
    showTables(date);
  });
  return () => showTables(selected);
}

async function start() {
  const links = [...document.querySelectorAll('nav a')];
  const views = document.querySelectorAll('[data-page-view]');
  const pages = new Map();
  let active;
  function refresh() {
    pages.get(active)?.then(reload => reload());
  }

  await InspectorController.init();
  const showDetails = await ReservationController.init(refresh);
  const init = {
    home: () => initHome(showDetails, refresh),
    reservations: () => ReportController.initReservations(showDetails),
    guests: async () => GuestController.init(await GuestHistoryController.init()),
    statistics: ReportController.initStatistics,
    logs: LogEntryController.init
  };

  async function navigate() {
    const link = links.find(item => item.hash === location.hash) ?? links[0];
    const page = link.hash.slice(1);
    active = page;
    document.title = link.textContent + ' · Q Restaurant';
    for (const item of links) item.removeAttribute('aria-current');
    link.setAttribute('aria-current', 'page');
    for (const view of views) view.hidden = view.dataset.pageView !== page;
    window.scrollTo(0, 0);

    const firstVisit = !pages.has(page);
    if (firstVisit) pages.set(page, init[page]());
    const reload = await pages.get(page);
    // The calendar already selects and loads today on first render.
    if (active === page && !(firstVisit && page === 'home')) reload();
  }

  window.addEventListener('hashchange', () => navigate().catch(showError));
  await navigate();
}

function showError(error) {
  byId('app').textContent = 'Unable to start the application. Reload the page to try again.';
  console.error(error);
}

start().catch(showError);
