package dev.queryable.qrest.service;

import dev.queryable.qrest.model.LogEntry;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.time.Instant;

@ApplicationScoped
public class AuditService {
    @Transactional(Transactional.TxType.REQUIRES_NEW)
    public void record(String table, String key, String operation) {
        LogEntry log = new LogEntry();
        log.creation_date = Instant.now();
        log.table_name = table;
        log.table_key = key;
        log.operation = operation;
        log.persist();
    }
}
