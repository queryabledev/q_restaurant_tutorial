import { routes } from '../const.js';
import { create as post, query } from './HttpService.js';
import { Guest } from '../model/Guest.js';

export function list({ initial, surname, telephone, term, presence, fields } = {}, signal) {
  const filters = { orderBy: 'surname asc,name asc' };
  if (fields) filters.fields = fields;
  if (presence) filters[`${presence}.telephone`] = true;
  if (term) {
    for (const field of ['name', 'surname', 'telephone']) filters[`or.like.${field}`] = term;
  }
  if (initial) filters['rlike.surname'] = initial;
  if (surname) filters['like.surname'] = surname;
  if (telephone) filters['like.telephone'] = telephone;
  return query(routes.guests, Guest, filters, signal);
}

export function byId(uuid, signal) {
  return query(routes.guests, Guest, { 'obj.uuid': uuid }, signal);
}

export function create({ name, surname, telephone }) {
  return post(routes.guests, new Guest({
    name: name.trim(),
    surname: surname.trim(),
    telephone: telephone.trim()
  }));
}
