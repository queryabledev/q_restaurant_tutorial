import { Reservation } from './Reservation.js';

export class ReservationReport extends Reservation {
  constructor(row) {
    super(row);
    this.table_name = row.table_name;
    this.name = row.name;
    this.surname = row.surname;
  }
}
