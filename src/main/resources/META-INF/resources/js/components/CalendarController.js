import { byId, formatDate } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';

export async function init(onSelect) {
  const renderCalendar = await loadTemplate('calendar');
  let selected = new Date();
  let month = new Date(selected.getFullYear(), selected.getMonth(), 1);

  function calendar() {
    const days = [];
    const today = new Date().toDateString();
    for (const date = new Date(month); date.getMonth() === month.getMonth(); date.setDate(date.getDate() + 1)) {
      days.push({
        number: date.getDate(),
        label: formatDate(date, { dateStyle: 'full' }),
        selected: date.toDateString() === selected.toDateString(),
        today: date.toDateString() === today
      });
    }
    byId('calendar').innerHTML = renderCalendar({
      month: formatDate(month, { month: 'long', year: 'numeric' }),
      selectedDate: formatDate(selected, { dateStyle: 'full' }),
      firstColumn: (month.getDay() + 6) % 7 + 1,
      days
    });
  }

  byId('calendar').onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.day) {
      selected = new Date(month);
      selected.setDate(Number(button.dataset.day));
    } else if (button.id === 'today') {
      selected = new Date();
      month = new Date(selected.getFullYear(), selected.getMonth(), 1);
    } else {
      month.setMonth(month.getMonth() + (button.id === 'prev' ? -1 : 1));
    }
    calendar();
    if (button.dataset.day || button.id === 'today') onSelect(selected);
    const focus = button.id ? byId(button.id) : byId('days').querySelector('[aria-pressed=true]');
    focus.focus({ preventScroll: true });
  };

  calendar();
  onSelect(selected);
}
