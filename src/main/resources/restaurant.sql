INSERT INTO restaurant_tables (uuid, name, seats_number) VALUES ('00000000-0000-0000-0000-000000000001', '1', 4);
INSERT INTO restaurant_tables (uuid, name, seats_number) VALUES ('00000000-0000-0000-0000-000000000002', '2', 6);
INSERT INTO restaurant_tables (uuid, name, seats_number) VALUES ('00000000-0000-0000-0000-000000000003', '3', 2);
INSERT INTO restaurant_tables (uuid, name, seats_number) VALUES ('00000000-0000-0000-0000-000000000004', '4', 2);
INSERT INTO restaurant_tables (uuid, name, seats_number) VALUES ('00000000-0000-0000-0000-000000000005', '5', 4);

-- H2 permits multiple NULLs in a unique key. Cancelled bookings release their slot.
ALTER TABLE reservations ADD COLUMN active_day DATE GENERATED ALWAYS AS (CASE WHEN active THEN date ELSE NULL END);
CREATE UNIQUE INDEX uq_active_slot ON reservations (restauranttable_uuid, active_day);
