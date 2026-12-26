package dev.queryable.qrest.model;

import io.quarkiverse.queryable.runtime.*;
import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.Subselect;
import org.hibernate.annotations.Synchronize;

@Entity
@Immutable
@QRs("/api/guest_statistics")
@Synchronize({"guests", "reservations"})
@Subselect("""
        select g.uuid, g.name, g.surname, count(r.uuid) as reservations_count
        from guests g
        left join reservations r on r.guest_uuid = g.uuid and r.active = true
        group by g.uuid, g.name, g.surname
        """)
@QOrderBy("reservations_count desc, name asc, uuid asc")
public class GuestStatistics extends PanacheEntityBase {
    @Id @QList public String uuid;
    @QLike public String name;
    @QLike public String surname;
    @Q public Long reservations_count;
}
