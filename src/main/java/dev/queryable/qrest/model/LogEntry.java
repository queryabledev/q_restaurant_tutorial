package dev.queryable.qrest.model;

import io.quarkiverse.queryable.runtime.*;
import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.Instant;

import org.hibernate.annotations.UuidGenerator;

@Entity
@QRs("/api/logs")
@Table(name = "logs")
public class LogEntry extends PanacheEntityBase {
    @Id
     @UuidGenerator
    @QList
    public String uuid;

    @Column(nullable = false)
    public Instant creation_date;

    @Column(nullable = false)
    @QList
    public String table_key;

    @Column(nullable = false)
    @QList
    public String table_name;

    @Column(nullable = false)
    @QList
    public String operation;
}
