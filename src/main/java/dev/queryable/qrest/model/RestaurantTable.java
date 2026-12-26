package dev.queryable.qrest.model;

import org.hibernate.annotations.UuidGenerator;

import io.quarkiverse.queryable.runtime.*;
import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;

@Entity
@QRs("/api/restaurant_tables")
@QOrderBy("seats_number asc, name asc")
@Table(name = "restaurant_tables")
public class RestaurantTable extends PanacheEntityBase {
    @Id
    @UuidGenerator
    @QList
    public String uuid;

    @QLike
    public String name;

    @Column(nullable = false)
    @Q
    public int seats_number;
}
