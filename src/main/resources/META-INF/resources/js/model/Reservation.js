export class Reservation {
  constructor({ uuid, restauranttable_uuid, guest_uuid, date, creation_date, active }) {
    this.active = active;
    this.uuid = uuid;
    this.guest_uuid = guest_uuid;
    this.restauranttable_uuid = restauranttable_uuid;
    this.date = date;
    this.creation_date = creation_date;
  }
}
