package dev.queryable.qrest.service.listeners;

import dev.queryable.qrest.model.Guest;
import dev.queryable.qrest.model.Reservation;
import dev.queryable.qrest.model.RestaurantTable;
import dev.queryable.qrest.service.AuditService;
import io.quarkiverse.queryable.runtime.*;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import java.time.Instant;
import java.util.List;
import org.jboss.logging.Logger;

@ApplicationScoped
public class ReservationListener implements QueryableRsListener<Reservation> {
    private static final Logger LOG = Logger.getLogger(ReservationListener.class);
    @Inject AuditService audit;

    @PrePersist
    void beforeCreate(Reservation booking) {
        if (booking == null || booking.uuid != null) throw new BadRequestException();
        validate(booking);
        booking.creation_date = Instant.now();
    }

    private void validate(Reservation booking) {
        if (!booking.active || booking.date == null || booking.guest_uuid == null || booking.guest_uuid.isBlank()
                || booking.restauranttable_uuid == null || booking.restauranttable_uuid.isBlank()) {
            throw new BadRequestException();
        }
        if (Guest.findById(booking.guest_uuid) == null) throw new NotFoundException("Guest not found");
        if (RestaurantTable.findById(booking.restauranttable_uuid) == null) throw new NotFoundException("Table not found");
        Reservation conflict = Reservation.find("restauranttable_uuid = ?1 and date = ?2 and active = true",
                booking.restauranttable_uuid, booking.date).firstResult();
        if (conflict != null && !conflict.uuid.equals(booking.uuid)) throw new WebApplicationException(409);
    }

    private Reservation requireActive(String uuid) {
        Reservation current = Reservation.findById(uuid);
        if (current == null) throw new NotFoundException();
        if (!current.active) throw new WebApplicationException(409);
        return current;
    }

    @PreUpdate
    void beforeUpdate(Reservation booking) {
        Reservation current = requireActive(booking.uuid);
        validate(booking);
        booking.creation_date = current.creation_date;
    }

    @PreDelete
    void beforeDelete(String uuid) {
        requireActive(uuid);
    }

    @PostPersist
    void afterCreate(Reservation booking) {
        audit.record("reservations", booking.uuid, "INSERT");
    }

    @PostUpdate
    void afterUpdate(Reservation booking) {
        audit.record("reservations", booking.uuid, "UPDATE");
    }

    @PostDelete
    void afterDelete(String uuid) {
        audit.record("reservations", uuid, "DELETE");
    }

    @PreFetch
    void beforeFetch(String uuid) {
        LOG.debugf("Fetching reservation %s", uuid);
    }

    @PostFetch
    void afterFetch(Reservation booking) {
        LOG.debugf("Fetched reservation, active=%s", booking.active);
    }

    @PreList
    void beforeList() {
        LOG.debug("Dispatching reservation list");
    }

    @PostList
    void afterList(List<?> rows) {
        LOG.debugf("Reservation page contains %d rows", rows.size());
    }
}
