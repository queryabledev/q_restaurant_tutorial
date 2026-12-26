package dev.queryable.qrest.model;

import io.quarkiverse.queryable.runtime.*;
import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

import org.hibernate.annotations.UuidGenerator;
import org.hibernate.annotations.SQLDelete;

@Entity
@QRs("/api/reservations")
@Table(name = "reservations")
@SQLDelete(sql = "update reservations set active = false where uuid = ? and active = true")
public class Reservation extends PanacheEntityBase {
    @Id
    @UuidGenerator
    @QList
    public String uuid;

    @QList
    @Column(nullable = false)
    public String restauranttable_uuid;

    @QList
    @Column(nullable = false)
    public String guest_uuid;

    @Column(nullable = false)
    @Q
    public LocalDate date;

    @QLogicalDelete
    @Column(nullable = false, updatable = false)
    public boolean active = true;

    @Column(nullable = false, updatable = false)
    public Instant creation_date;
}
