package dev.queryable.qrest.service.listeners;

import dev.queryable.qrest.model.Guest;
import dev.queryable.qrest.service.AuditService;
import io.quarkiverse.queryable.runtime.PostPersist;
import io.quarkiverse.queryable.runtime.PrePersist;
import io.quarkiverse.queryable.runtime.QueryableRsListener;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;

@ApplicationScoped
public class GuestListener implements QueryableRsListener<Guest> {
    @Inject AuditService audit;

    @PrePersist
    void beforeCreate(Guest guest) {
        if (guest != null && guest.telephone != null && guest.telephone.isBlank()) guest.telephone = null;
        if (guest == null || guest.uuid != null || guest.name == null || guest.name.isBlank()
                || guest.surname == null || guest.surname.isBlank() || (guest.age != null && guest.age < 0)) {
            throw new BadRequestException();
        }
    }

    @PostPersist
    void afterCreate(Guest guest) {
        audit.record("guests", guest.uuid, "INSERT");
    }
}
