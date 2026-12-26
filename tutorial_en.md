# Q Restaurant · a Queryable lab for Java developers

[Edizione italiana](tutorial_it.md) · [Quick start](README.md) · [Queryable 4.0.8 guide](https://queryable.dev/docs/quarkus-queryable.html#collection-projections)

**Goal.** Build a booking service from scratch in which two concurrent requests cannot claim the same table on the same day. After a cancellation we must be able to sell the slot again, preserve history and keep aggregates accurate. This gives us a practical way to locate the boundary between generated REST operations and domain responsibilities.

This lab assumes familiarity with CDI, JPA, HTTP and SQL. It uses JDK 25, Maven 3.9, Quarkus 4.0.2.1, Queryable 4.0.8, H2 and a modern browser. Shell examples require Bash, curl and jq. Use synthetic data. The default profile allows anonymous access, H2 runs in memory and startup recreates the schema.

## 1. Plan and invariants

1. Define the four entities the application writes and their scalar UUIDs. One guest can own multiple reservations. Each reservation refers to one guest, one table and one calendar date, with no time slots.
2. Expose collections. Separate read filters from rules that must hold even when a client bypasses the UI.
3. Enforce uniqueness in the schema, then handle conflicts, updates and cancellations with callbacks. Exercise both HTTP and direct JDBC access.
4. Add read models, a UI and diagnostics. Verify that projections, pages and aggregates describe the same rows.

```mermaid
erDiagram
    GUESTS ||--o{ RESERVATIONS : guest_uuid
    RESTAURANT_TABLES ||--o{ RESERVATIONS : restauranttable_uuid
    RESERVATIONS {
        string uuid PK
        string guest_uuid
        string restauranttable_uuid
        date date
        boolean active
        timestamp creation_date
    }
    LOGS {
        string uuid PK
        string table_name
        string table_key
        string operation
        timestamp creation_date
    }
```

The edges describe logical cardinality. These properties generate neither JPA associations nor foreign keys. UUIDs are `String` values. Add referential constraints through migrations if external SQL writers exist. A log record identifies a row by the pair `table_name, table_key`.

## 2. Reproducible bootstrap

If you are in the checkout, skip generation and run `./mvnw clean verify`. To start fresh, run the following in a parent directory outside the checkout. Versions are pinned so results can be compared.

```bash
mvn -v
mvn io.quarkus.platform:quarkus-maven-plugin:4.0.2.1:create \
  -DprojectGroupId=dev.queryable.qrest \
  -DprojectArtifactId=qrestauranttutorial \
  -DnoCode
cd qrestauranttutorial
```

Match the BOM and plugin to [pom.xml](pom.xml). Set `maven.compiler.release` to 25. Add the following artifacts to `dependencies`, avoiding duplicates. Queryable brings REST Data with Panache transitively. Let the BOM manage Hibernate and Jakarta versions.

```xml
<dependency>
    <groupId>io.quarkiverse.queryable</groupId>
    <artifactId>quarkus-queryable</artifactId>
    <version>4.0.8</version>
</dependency>
```

| Artifact | Role |
|---|---|
| `io.quarkus:quarkus-rest-jackson` | Entity and projection serialization |
| `io.quarkus:quarkus-jdbc-h2` | Embedded database, locking and constraints |
| `io.quarkus:quarkus-security` | HTTP policies |
| `io.quarkus:quarkus-elytron-security-properties-file` | Local identity provider for the `secure` profile |
| `io.quarkus:quarkus-smallrye-openapi` | OpenAPI contract and Swagger UI in development |
| `io.quarkus:quarkus-junit`, `io.rest-assured:rest-assured` | Test scope, Quarkus bootstrap and HTTP assertions |

```bash
./mvnw dependency:tree -Dincludes=io.quarkus:quarkus-hibernate-orm-rest-data-panache
```

## 3. Classes to create in dependency order

Start at `src/main/java/dev/queryable/qrest`. The links point to complete implementations. In a fresh scaffold, create each file from the linked source, including its package and imports. Do not enable the SQL script before mapping `Reservation.active`.

| File | Design decision to verify |
|---|---|
| [RestaurantTable](src/main/java/dev/queryable/qrest/model/RestaurantTable.java) | `@QRs("/api/restaurant_tables")`, `@Q` on capacity and `@QOrderBy` to prefer smaller tables |
| [Guest](src/main/java/dev/queryable/qrest/model/Guest.java) | `@QLike`, `@QRLike`, `@QLLike`, `@QNil` and `@QNotNil` on searchable fields |
| [Reservation](src/main/java/dev/queryable/qrest/model/Reservation.java) | `LocalDate` for the booking day, `Instant` for creation, scalar UUIDs and soft deletion |
| [LogEntry](src/main/java/dev/queryable/qrest/model/LogEntry.java) | `@QList` for multi-value table and operation filters |
| [AuditService](src/main/java/dev/queryable/qrest/service/AuditService.java), [GuestListener](src/main/java/dev/queryable/qrest/service/listeners/GuestListener.java), [ReservationListener](src/main/java/dev/queryable/qrest/service/listeners/ReservationListener.java) | Validation, callbacks and audit transaction |
| [RestaurantTableFilter](src/main/java/dev/queryable/qrest/service/filters/RestaurantTableFilter.java), [CacheFilter](src/main/java/dev/queryable/qrest/service/filters/CacheFilter.java) | Criteria predicates and HTTP `no-store` header |
| [ReservationReport](src/main/java/dev/queryable/qrest/model/ReservationReport.java), [RestaurantStatistics](src/main/java/dev/queryable/qrest/model/RestaurantStatistics.java), [GuestStatistics](src/main/java/dev/queryable/qrest/model/GuestStatistics.java), [StatisticsResource](src/main/java/dev/queryable/qrest/service/rs/StatisticsResource.java) | Immutable read models and a custom list handler |

Place [application.properties](src/main/resources/application.properties) and [restaurant.sql](src/main/resources/restaurant.sql) under `src/main/resources`. The former configures the datasource and policies. The latter seeds the tables and defines uniqueness. Copy [META-INF/resources](src/main/resources/META-INF/resources) and [src/test/java](src/test/java) for the UI and tests respectively. Quarkus serves ES modules and Handlebars templates directly. The browser downloads Handlebars from the CDN in `index.html`.

```bash
./mvnw clean verify
./mvnw quarkus:dev
```

Open [localhost:8080](http://localhost:8080/) and use a second terminal for the exercises. Run the following blocks in the same shell against a fresh database. A dev reload can recreate the schema and invalidate saved UUIDs.


## 4. From the first POST to the first projection

This model uses two separate application writes. Create a guest, extract its UUID and reuse it even if the booking fails. The date represents the restaurant's calendar day. Do not convert it to UTC.

```bash
base=http://localhost:8080
api="$base/api"
post() {
  curl -fsS -H 'Content-Type: application/json' --data "$2" "$api/$1"
}
guest=$(post guests '{"name":"Ada","surname":"Rossi","telephone":"0123456","age":32}' | jq -er .uuid)
other=$(post guests '{"name":"Ross","surname":"Miller"}' | jq -er .uuid)
table=00000000-0000-0000-0000-000000000003
day=2030-05-10
payload() {
  jq -nc --arg t "$table" --arg g "$guest" --arg d "$1" \
    '{restauranttable_uuid:$t,guest_uuid:$g,date:$d}'
}
booking=$(post reservations "$(payload "$day")" | jq -er .uuid)
curl -fsS "$api/reservations/$booking" | jq
```

Expect `active=true` and a server-assigned `creation_date`. An array of guests cannot replace `guest_uuid` on this POST. The page follows the same sequence. Selecting an existing guest skips the first POST.

```bash
curl -siG "$api/guests" \
  --data-urlencode "obj.uuid=$guest" \
  --data-urlencode 'fields=surname,name' \
  --data-urlencode 'orderBy=surname asc,name asc' \
  --data-urlencode 'pageSize=1'
curl -s -o /dev/null -w '%{http_code}\n' "$api/guests?fields=name,unknown"
```

The first response body is `[{"surname":"Rossi","name":"Ada"}]` with `listSize: 1`. The second request returns 400. Try `fields=name,,surname` too. In Queryable 4.0.8 `fields` applies to collections. It preserves predicates, ordering and total size.

**ORM check.** Start a separate session with `./mvnw quarkus:dev -Dquarkus.hibernate-orm.log.sql=true`. Compare identical GETs with and without `fields`. In this version `QueryableEngine.list` loads entities, invokes list callbacks and then projects the response. A smaller JSON payload does not guarantee fewer SQL columns. Use a dedicated read model to control the SELECT. A client can omit `fields`, so it cannot protect sensitive data.

## 5. Composing predicates

The GUESTS form combines specific conditions with AND and groups the `or.` alternatives. With the fixture above, searching for `ross` finds both Ada Rossi and Ross Miller. Requiring a phone number leaves Ada. Phone matching uses the stored string, including spaces and dialing codes.

```bash
curl -fsSG "$api/guests" \
  --data-urlencode 'or.like.name=ross' \
  --data-urlencode 'or.like.surname=ross' \
  --data-urlencode 'or.like.telephone=ross' \
  --data-urlencode 'nil.telephone=true' | jq
curl -fsS "$api/guests?notNil.telephone=true&obj.uuid=$other" | jq
curl -fsS "$api/guests?rlike.surname=R&llike.telephone=456&gte.age=18" | jq
curl -fsS "$api/guests?in.uuid=$guest,$other&fields=uuid,surname" | jq
```

| Annotation | Observable semantics |
|---|---|
| `@Q` | `obj.` tests equality and `ne.` inequality. `gt/lt` exclude the bound, `gte/lte` include it. |
| `@QList` | `obj.uuid=a,b` and `in.uuid=a,b` express an IN predicate. Use one prefix per field. |
| `@QLike`, `@QRLike`, `@QLLike` | Substring, prefix, suffix. The A–Z control uses `rlike.surname`. |
| `@QLikeList` | `like.surname=Ross,Mill` on the report combines alternative substrings. |
| `@QNil`, `@QNotNil` | Legacy semantics map `nil` to IS NOT NULL and `notNil` to IS NULL. Presence activates the filter. Omit the parameter to disable it. |

In the browser, compare **Find existing guest** with the GUESTS directory. Only the picker requests `fields=uuid,name,surname,telephone`. The directory loads complete records. The service omits empty parameters. This matters particularly for presence-based NULL filters.

## 6. Availability as a correlated predicate

```bash
curl -fsS "$api/restaurant_tables?mode=check_availability&num=2&date=$day" | jq 'map(.name)'
curl -fsS "$api/restaurant_tables?num=2&date=$day" | jq length
```

With only table 3 booked, the first result contains tables 4, 1, 5 and 2, in that order. The second contains five rows. The CDI filter is activated by `mode`. The `num` parameter is the minimum capacity, not a table number.

```sql
select t.*
from restaurant_tables t
where t.seats_number >= :num
  and not exists (
    select 1 from reservations r
    where r.restauranttable_uuid = t.uuid
      and r.active = true and r.date = :day
  )
order by t.seats_number, t.name
```

This is equivalent SQL. Build predicates inside `RestaurantTableFilter.contribute` from the root supplied on each call. The count and result queries have separate roots. Never cache a `Predicate` or `Root` in the `@ApplicationScoped` bean. Queryable 4.0.8 does not expose its outer query through the context. The subquery created via `cb.createQuery().subquery(Integer.class)` and referencing the outer root is tested with this Hibernate version. Re-run projection and count tests before switching providers.

**Negative test.** Use `num=0` or `date=2030-02-30` in availability mode to get 400. Without `mode` the filter returns immediately. The UI loads the table directory once and overlays daily reservations so occupied tables remain visible. A successful availability check does not hold a slot.

## 7. Updates, cancellation and contention

Open the R button in the UI or run the block below. PUT receives a full representation of the mutable fields. The identifier comes from the path. The listener preserves `creation_date` and treats only another active reservation as a conflict.

```bash
next_day=2030-05-11
curl -si -X PUT -H 'Content-Type: application/json' \
  --data "$(payload "$next_day")" "$api/reservations/$booking"
curl -fsS "$api/reservations/$booking" | jq '{date,active,creation_date}'
curl -si -X DELETE "$api/reservations/$booking"
curl -fsS "$api/reservations?obj.active=false&obj.uuid=$booking" | jq
replacement=$(post reservations "$(payload "$next_day")" | jq -er .uuid)
curl -s -o /dev/null -w '%{http_code}\n' -H 'Content-Type: application/json' \
  --data "$(payload "$next_day")" "$api/reservations"
```

Expect DELETE to return 204. The explicit filter finds the cancelled record, the replacement gets a new UUID and the final duplicate attempt returns 409. Separate three responsibilities.

1. `@QLogicalDelete` adds `active=true` to a collection when `obj.active` is absent. It does not rewrite DELETE or automatically hide a record from by-ID reads or the global count.
2. `@SQLDelete` replaces physical removal with an UPDATE. Ordinary updates exclude the `active` attribute. Use `reservation_report` to obtain a single ordered page spanning both categories.
3. H2 computes `active_day` only for active rows. The unique index on `(restauranttable_uuid, active_day)` permits multiple NULLs. A unique constraint on `(table, date, active)` would prevent a second cancellation of the same slot.

```sql
ALTER TABLE reservations ADD COLUMN active_day DATE
  GENERATED ALWAYS AS (CASE WHEN active THEN date ELSE NULL END);
CREATE UNIQUE INDEX uq_active_slot ON reservations (restauranttable_uuid, active_day);
```

The DDL already runs from `restaurant.sql`. Do not apply it twice. Two transactions can both pass the Java check before either commits. The JDBC test in `QueryableLabTest` checks SQLState 23505 directly. The listener returns 409 for a detected conflict. This sample has no dedicated HTTP mapping for a collision caught only by the database. For a public API, map that constraint violation explicitly and add optimistic versioning for concurrent PUTs.


## 8. Queryable lifecycle and transaction boundaries

Callback imports come from `io.quarkiverse.queryable.runtime.*`. These are REST lifecycle hooks. A JDBC insert bypasses them. POST handlers are generated and application code need not invoke `QueryableEngine.createEntity`.

| Phase | Responsibility in this lab |
|---|---|
| `@PrePersist` → `@PostPersist` | Validate data, set the creation timestamp, record INSERT with the generated UUID |
| `@PreUpdate` → `@PostUpdate` | Load current state, reject cancelled rows, check for conflicts and log UPDATE |
| `@PreDelete` → `@PostDelete` | Require an active record and log the REST operation as DELETE even though SQL executes UPDATE |
| `@PreFetch` → `@PostFetch` | Trace by-ID reads at DEBUG level. HTTP policies govern access. |
| `@PreList` → `@PostList` | Trace page dispatch and page size. Both run after the queries. |

In the generated 4.0.8 path tested here, `@PrePersist` can run before the persistence transaction. A pessimistic lock there can throw `TransactionRequiredException`. When a transaction is present, Queryable can defer the post-write callback until commit. `AuditService.record` uses `REQUIRES_NEW`. A failed log insert cannot roll back an already committed change. For atomic audit delivery, consider an outbox in the write transaction.

```bash
curl -fsSG "$api/logs" \
  --data-urlencode "obj.table_key=$booking" \
  --data-urlencode 'in.table_name=guests,reservations' \
  --data-urlencode 'in.operation=INSERT,UPDATE,DELETE' \
  --data-urlencode 'orderBy=creation_date asc,uuid asc' | jq 'map(.operation)'
```

Expect INSERT, UPDATE, DELETE. In **Logs** the checkboxes build the same IN filters. Filters on distinct columns are combined with AND. The UI sorts newest first. UUID breaks ties deterministically without assuming UUIDs encode time.

## 9. Ranges, reporting and pagination

```bash
curl -siG "$api/reservation_report" \
  --data-urlencode "obj.guest_uuid=$guest" \
  --data-urlencode "erange.date=$day,$next_day" \
  --data-urlencode 'orderBy=date desc,uuid asc' \
  --data-urlencode 'startRow=0' --data-urlencode 'pageSize=1'
curl -fsS "$api/reservation_report?range.date=$day,$next_day" | jq length
curl -fsS "$api/reservations?obj.guest_uuid=$guest&gte.date=$next_day" | jq length
curl -fsS "$api/reservations/count"
```

After chapter 7 both rows are dated May 11. `erange` includes the endpoints, so the first GET returns `listSize: 2` with one item. Set `startRow=1` to retrieve the other. `range` excludes both endpoints and returns zero. The ordinary collection contains one active reservation. The global count sees both.

`startRow` is a zero-based offset. The filtered total is in the `listSize` header. The separate `/count` route does not replay list predicates. `orderBy` replaces all of `@QOrderBy`. A total order makes pagination deterministic on static data, without providing snapshot isolation across requests. `pageSize=0` loads all rows and is used here for small demonstration collections.

## 10. Aggregates and custom resources

Each of the three `@Immutable` entities mapped with `@Subselect` has a stable key per row. `@Synchronize` declares the query spaces involved in flushing. The report joins scalar UUIDs without traversing lazy associations. For aggregates, `r.active=true` belongs in the LEFT JOIN's ON clause. Moving it to WHERE would drop tables without bookings. Use `count(r.uuid)` to return zero because `count(*)` would count the outer row.

```bash
curl -si "$api/restaurant_statistics?gte.reservations_count=0&fields=name,reservations_count"
curl -fsS "$api/guest_statistics?obj.uuid=$guest&gte.reservations_count=1" | jq
curl -fsS "$api/reservation_report?like.surname=Ross,Mill&obj.active=false" | jq
```

Expect five tables, one active booking for Ada and one cancelled row in the report. The first response includes `X-Reservation-Scope: active`. `StatisticsResource.list` adds that header while delegating filters, counts, ordering and projections to Queryable.

```java
@Override
public Response list(QueryableContext<RestaurantStatistics, String> context) {
    return Response.fromResponse(context.proceed())
            .header("X-Reservation-Scope", "active").build();
}
```

Here `@QRs` belongs to the `QueryableResource<RestaurantStatistics, String>` resource. Avoid duplicating it on the entity. Call `proceed()` once. A Jakarta REST method that takes over a route owns the corresponding lifecycle. `@Immutable` alone does not reject HTTP writes. The lab denies writes to read models through HTTP policies.

## 11. Using the client as an observation tool

Trace a request from the page to the response in this order.

1. [app.js](src/main/resources/META-INF/resources/js/app.js) wires controllers and callbacks. [const.js](src/main/resources/META-INF/resources/js/const.js) builds URLs. A calendar change refreshes only the bookings. `RestaurantTableService.list` retains the table-list promise and invalidates it on failure.
2. [GuestController](src/main/resources/META-INF/resources/js/components/GuestController.js) waits 250 ms and aborts the preceding request. [GuestService](src/main/resources/META-INF/resources/js/services/GuestService.js) builds the parameters. [HttpService](src/main/resources/META-INF/resources/js/services/HttpService.js) reads the body once and converts JSON into [model](src/main/resources/META-INF/resources/js/model) instances. Unprojected properties may be `undefined`. Never submit a partial projection as a PUT representation.
3. [ReportController](src/main/resources/META-INF/resources/js/components/ReportController.js) shares pagination and error handling. [ReportService](src/main/resources/META-INF/resources/js/services/ReportService.js) chooses between `erange` and single bounds. [TemplateService](src/main/resources/META-INF/resources/js/services/TemplateService.js) compiles [templates](src/main/resources/META-INF/resources/templates). Dynamic values use standard Handlebars escaping.
4. Open **Q** after applying filters. Select a request and inspect parameters, status, duration, headers and JSON. Copy the URL or curl command. Duration includes HTTP transport and reading the body. It does not isolate database time.

The [Inspector](src/main/resources/META-INF/resources/js/services/InspectorService.js) retains the last 30 completed requests in memory, up to 50,000 response characters each. It does not collect authentication headers. URLs and payloads may contain personal data. Use **Clear history** after the exercise. Replaying a POST may create new records.


## 12. OpenAPI and authenticated profile

Setting `quarkus.swagger-ui.always-include=true` in `application.properties` includes Swagger UI in the packaged application as well. Open [Swagger UI](http://localhost:8080/q/swagger-ui/). Compare the generated schema with requests recorded by **Q**. In particular, parameters read through `context.param` in a custom filter are not inferred automatically. The generated operation catalog may include methods denied by HTTP policies.

```bash
curl -fsS -H 'Accept: application/json' "$base/q/openapi" | jq '.paths | keys'
```

Stop the dev server. To exercise authenticated access, build and run with the same profile. Enabling the embedded provider and Basic Auth is a build-time decision. The password comes from a runtime environment variable. The plaintext provider and local HTTP are intended for this lab. Use TLS, an appropriate identity provider and role and ownership policies elsewhere. Do not deploy a `drop-and-create` database with demonstration credentials.

```bash
./mvnw clean package -DskipTests -Dquarkus.profile=secure
read -rs -p 'Lab password: ' RESTAURANT_PASSWORD
export RESTAURANT_PASSWORD
java -Dquarkus.profile=secure -Dquarkus.http.host=127.0.0.1 \
  -jar target/quarkus-app/quarkus-run.jar
```

In another terminal, enter the same password when curl prompts. Also check the home page. The shared policy requires the `manager` role even for paths with more specific rules.

```bash
curl -i http://127.0.0.1:8080/api/logs
curl -i -u manager http://127.0.0.1:8080/api/logs
curl -i -u manager -X POST http://127.0.0.1:8080/api/logs
```

Expect 401, 200 and 403 respectively. After stopping the process run `unset RESTAURANT_PASSWORD` and rebuild the default package with `./mvnw clean verify`.

## 13. Verification and regression tests

```bash
./mvnw -Dtest=QueryableLabTest test
./mvnw clean verify
```

| Test | What it establishes |
|---|---|
| [QueryableLabTest](src/test/java/dev/queryable/qrest/QueryableLabTest.java) | Projections and 400s, NULL and OR, PUT and DELETE, reports, JDBC verification of the H2 index and OpenAPI contract |
| [RestaurantResourceTest](src/test/java/dev/queryable/qrest/RestaurantResourceTest.java) | List/count consistency, capacity, conflicts, validation and write protection |
| [AuditTest](src/test/java/dev/queryable/qrest/AuditTest.java) | Guest identity reuse, phone filtering and audit inserts |
| [StaticPageTest](src/test/java/dev/queryable/qrest/StaticPageTest.java) | HTTP availability of modules and templates without JavaScript execution |

**Final manual check.** Choose a date and table 3, add a new guest, open **R**, change the date, then open **Reservations → Active · View** and cancel. Check that the table is available again. Filter the report by **Cancelled** and compare it with guest history. In **Statistics** the active count should have returned to its original value. In **Logs** filter by DELETE, then open **Q** and replay the GET with curl.

**Further investigation.** Inspect the source of the release used by the POM before assuming the same semantics in another version. Compare [Criteria filters](https://docs.quarkiverse.io/quarkus-queryable/dev/custom-filters.html), [custom resources](https://docs.quarkiverse.io/quarkus-queryable/dev/custom-resources.html) and [projections](https://queryable.dev/docs/quarkus-queryable.html#collection-projections). As an exercise, use EXPLAIN to compare the availability subquery with the report as cancellations accumulate. The unique index enforces the invariant but may not optimize every read.
