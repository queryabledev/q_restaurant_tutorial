import { byId } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';
import * as inspector from '../services/InspectorService.js';

function pretty(text) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text || '—';
  }
}

export async function init() {
  const render = await loadTemplate('inspector');
  const dialog = byId('inspector');
  const content = byId('inspector-content');
  let entries = [];
  let current;

  function show(index = 0) {
    current = entries[index];
    const url = current && new URL(current.url);
    content.innerHTML = render({
      entries: entries.map((entry, i) => ({
        ...entry, path: new URL(entry.url).pathname, selected: i === index
      })),
      current,
      params: url && Array.from(url.searchParams, ([key, value]) => ({ key, value })),
      body: pretty(current?.body),
      response: pretty(current?.response)
    });
  }

  byId('open-inspector').onclick = () => {
    entries = inspector.recent();
    show();
    dialog.showModal();
  };
  content.onchange = event => show(Number(event.target.value));
  content.onclick = async event => {
    const action = event.target.dataset.action;
    if (!action) return;
    if (action === 'clear') {
      inspector.clear();
      entries = [];
      show();
      return;
    }
    const value = action === 'url' ? current.url : inspector.curl(current);
    try {
      await navigator.clipboard.writeText(value);
      byId('copy-status').textContent = 'Copied';
    } catch {
      byId('copy-status').textContent = value;
    }
  };
  dialog.onclose = () => {
    entries = [];
    current = null;
    content.replaceChildren();
  };
}
