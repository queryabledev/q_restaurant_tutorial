package dev.queryable.qrest.model;

import org.hibernate.annotations.UuidGenerator;

import io.quarkiverse.queryable.runtime.*;
import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;

@Entity
@QRs("/api/guests")
@Table(name = "guests")
public class Guest extends PanacheEntityBase {
    @Id
    @UuidGenerator
    @QList
    public String uuid;

    @Column(nullable = false)
    @QLike
    public String name;

    @Column(nullable = false)
    @QLike
    @QRLike
    public String surname;

    @QLike
    @QNil
    @QNotNil
    @QLLike
    public String telephone;

    @Q
    public Integer age;
}
