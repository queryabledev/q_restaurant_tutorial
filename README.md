# q_restaurant_tutorial

[Java lab in Italian](tutorial_it.md) · [Java lab in English](tutorial_en.md)

Use the calendar and booking form on **Home** to reserve a table. Open **Reservations**, **Guests**, **Statistics**, or **Logs** to explore the corresponding records. Select **Q** on any page to open Queryable Inspector.

Use only sample data. The default profile allows unauthenticated access to the API.

| Home | Reservations |
| --- | --- |
| ![Calendar, booking form, and availability for all five tables](docs/images/homepage.png) | ![Reservations with filters for date, table, and status](docs/images/reservations.png) |
| **Guests** | **Queryable Inspector** |
| ![Guest directory with filters for initial, surname, and phone number](docs/images/guests.png) | ![Queryable Inspector showing the request parameters and JSON response for GET /api/logs](docs/images/inspector.png) |

## Getting started with JDK 25 and Quarkus 4.0.2.1

```bash
mvn test
mvn quarkus:dev
```

Use [Swagger UI](http://localhost:8080/q/swagger-ui/) to try the endpoints described in the [OpenAPI document](http://localhost:8080/q/openapi). Swagger UI is available both in development mode and when running the packaged JAR.

H2 recreates the schema on every startup. Tables 1 through 5 seat 4, 6, 2, 2, and 4 guests, respectively.

## Docker image and runtime configuration

The [Docker workflow](.github/workflows/docker.yml) tests and packages the application on pushes to `main` and on manual runs from `main`. It publishes to `ghcr.io/queryabledev/q_restaurant_tutorial` with a `1.0.N` tag, where `N` is the GitHub Actions run number. Reruns reuse the numbered tag. The workflow updates `latest` when the commit being published is still the tip of `main`.

```bash
docker run --rm -p 8080:8080 ghcr.io/queryabledev/q_restaurant_tutorial:latest
```

By default, the browser sends API requests to the same origin that serves the page. To use a different API host, set `RESTAURANT_API_HOST` when starting the container:

```bash
docker run --rm -p 8080:8080 \
  -e RESTAURANT_API_HOST=https://api.example.com \
  ghcr.io/queryabledev/q_restaurant_tutorial:latest
```

Alternatively, edit a copy of [frontend-config.json](frontend-config.json), set `"apiHost": "https://api.example.com"`, and mount it over the image's default file:

```bash
docker run --rm -p 8080:8080 \
  --mount "type=bind,source=$PWD/frontend-config.json,target=/deployments/frontend-config.json,readonly" \
  ghcr.io/queryabledev/q_restaurant_tutorial:latest
```

Quarkus serves the effective value at `/frontend-config`. A nonempty `RESTAURANT_API_HOST` takes precedence over the JSON file. With an empty or missing file value, the browser uses the page's origin. Quarkus reads the mounted file on each request, so changes to the file are picked up when the browser reloads the page. Use a URL reachable from the browser, without the trailing `/api` path. A host with an optional port inherits the page's protocol. For a different origin, the API server must allow the page's origin via CORS.

## Checking availability and booking a table

The search returns tables with at least `num` seats that are available for the entire day, sorted by capacity and then by name.

```bash
curl 'http://localhost:8080/api/restaurant_tables?mode=check_availability&num=2&date=2030-05-10'

guest_uuid=$(curl -fsS http://localhost:8080/api/guests -H 'Content-Type: application/json' \
  -d '{"name":"Ada","surname":"Rossi","telephone":"0123456789"}' | jq -r '.uuid')

curl -i http://localhost:8080/api/reservations -H 'Content-Type: application/json' -d "{
  \"restauranttable_uuid\":\"00000000-0000-0000-0000-000000000003\",
  \"date\":\"2030-05-10\",
  \"guest_uuid\":\"$guest_uuid\"
}"
```

This example uses `jq` to extract the guest’s UUID. For an existing guest, set `guest_uuid` to their UUID and send only the reservation POST.

The two POST requests run in separate transactions. If the reservation fails, you can reuse the guest’s UUID when you retry.

[Quarkus guide to packaging and native compilation](QUARKUS.md)

## Queryable 4.0.8

This project follows the [Quarkus Queryable guide](https://queryable.dev/quarkus-extension.html).
All entities extend `PanacheEntityBase` and use `@QRs` to expose a resource at `/api/{table_name}`.

On `GET /api/restaurant_tables`, the `mode=check_availability` parameter activates the availability filter.
[`RestaurantTableFilter`](src/main/java/dev/queryable/qrest/service/filters/RestaurantTableFilter.java) uses the [Criteria API with Queryable](https://docs.quarkiverse.io/quarkus-queryable/dev/custom-filters.html) to select tables with at least `num` seats. A `NOT EXISTS` subquery excludes tables already booked for `date`. The `@QOrderBy` annotation sets the default sort order.

| GET request | Result |
| --- | --- |
| `/api/restaurant_tables?mode=check_availability&num=2&date=2030-05-10&fields=name,seats_number` | Name and capacity of each available table |
| `/api/reservations?gte.date=2030-05-10` | Reservations on or after the specified date |
| `/api/guests?like.surname=oss&gte.age=18` | Guests aged 18 or older whose surname contains `oss` |
| `/api/logs?obj.table_name=reservations` | Reservation log entries |

Read the `listSize` response header to get the total number of records matching the collection filters. The generated `/count` endpoint counts all rows.

Queryable generates POST endpoints for `Guest` and `Reservation`. The `@PrePersist` listeners validate incoming data.
Each reservation requires a single `guest_uuid`, an existing table, and a date. A unique constraint prevents concurrent requests from booking the same table twice for the same day. To retrieve a guest’s reservation history, use `GET /api/reservations?obj.guest_uuid=<uuid>`.

The `@PostPersist` listeners record inserts in `logs` in separate transactions.
Use PUT to change the reservation date. DELETE cancels the reservation through `@SQLDelete` and frees the table.

The `/api/reservation_report`, `/api/restaurant_statistics`, and `/api/guest_statistics` endpoints are read-only.
See the [English tutorial](tutorial_en.md) for instructions on building and running the application with the authenticated profile.
