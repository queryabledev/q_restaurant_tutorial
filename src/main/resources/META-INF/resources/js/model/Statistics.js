export class RestaurantStatistics {
  constructor({ uuid, name, seats_number, reservations_count }) {
    this.uuid = uuid;
    this.name = name;
    this.seats_number = seats_number;
    this.reservations_count = reservations_count;
  }
}

export class GuestStatistics {
  constructor({ uuid, name, surname, reservations_count }) {
    this.uuid = uuid;
    this.name = name;
    this.surname = surname;
    this.reservations_count = reservations_count;
  }
}
