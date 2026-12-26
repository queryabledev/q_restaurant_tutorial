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
@Synchronize({"restaurant_tables", "reservations"})
@Subselect("""
        select t.uuid, t.name, t.seats_number, count(r.uuid) as reservations_count
        from restaurant_tables t
        left join reservations r on r.restauranttable_uuid = t.uuid and r.active = true
        group by t.uuid, t.name, t.seats_number
        """)
@QOrderBy("reservations_count desc, name asc, uuid asc")
public class RestaurantStatistics extends PanacheEntityBase {
    @Id @QList public String uuid;
    @QLike public String name;
    @Q public int seats_number;
    @Q public Long reservations_count;
}
