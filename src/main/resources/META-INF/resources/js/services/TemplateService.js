import { templateUrl } from '../const.js';

export async function loadTemplate(name) {
  const response = await fetch(templateUrl(name));
  if (!response.ok) throw new Error(`${name}.hbs: HTTP ${response.status}`);
  return Handlebars.compile(await response.text());
}
