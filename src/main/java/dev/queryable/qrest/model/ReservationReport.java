package dev.queryable.qrest.model;

import io.quarkiverse.queryable.runtime.*;
import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.time.LocalDate;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.Subselect;
import org.hibernate.annotations.Synchronize;

@Entity
@Immutable
@QRs("/api/reservation_report")
@Synchronize({"reservations", "guests", "restaurant_tables"})
@Subselect("""
        select r.uuid, r.date, r.active, r.restauranttable_uuid, r.guest_uuid,
               t.name as table_name, g.surname, g.name
        from reservations r
        join guests g on g.uuid = r.guest_uuid
        join restaurant_tables t on t.uuid = r.restauranttable_uuid
        """)
@QOrderBy("date desc, uuid asc")
public class ReservationReport extends PanacheEntityBase {
    @Id @QList public String uuid;
    @Q public LocalDate date;
    @QList public boolean active;
    @QList public String restauranttable_uuid;
    @QList public String guest_uuid;
    @QLike public String table_name;
    @QLikeList public String surname;
    @QLike public String name;
}
