# q_restaurant_tutorial
[Laboratorio Java in italiano](tutorial_it.md) · [Java lab in English](tutorial_en.md)

La **Home** contiene calendario e form di prenotazione. **Reservations**, **Guests**, **Statistics** e **Logs** aprono le rispettive pagine. Il pulsante **Q** apre Queryable Inspector da ogni pagina.
Per una prova usare solo dati fittizi. Il profilo predefinito espone le API senza login.

| Home | Reservations |
| --- | --- |
| ![Calendario, form di prenotazione e disponibilità dei cinque tavoli](docs/images/homepage.png) | ![Prenotazioni con filtri per data, tavolo e stato](docs/images/reservations.png) |
| **Guests** | **Queryable Inspector** |
| ![Rubrica con ricerca per iniziale, cognome e telefono](docs/images/guests.png) | ![Queryable Inspector con i parametri e la risposta JSON di GET /api/logs](docs/images/inspector.png) |

## Avvio con JDK 25 e Quarkus 4.0.2.1

```bash
mvn test
mvn quarkus:dev
```

[Swagger UI](http://localhost:8080/q/swagger-ui/) permette di provare le API descritte dal [documento OpenAPI](http://localhost:8080/q/openapi) sia in sviluppo sia con il JAR.

H2 ricrea lo schema a ogni avvio. I tavoli da 1 a 5 hanno rispettivamente 4, 6, 2, 2 e 4 posti.

## Disponibilità e prenotazione

La ricerca restituisce i tavoli liberi per l'intera giornata con almeno `num` posti, ordinati per capienza e nome.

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

L'esempio usa `jq` per estrarre l'UUID. Per un ospite esistente usare direttamente il suo UUID e inviare solo la seconda richiesta.
I due POST sono indipendenti. Se la prenotazione fallisce, l'ospite rimane disponibile per un nuovo tentativo.

[Guida Quarkus al packaging e alla compilazione nativa](QUARKUS.md)

## Queryable 4.0.8

Il progetto segue la [guida Quarkus Queryable](https://queryable.dev/quarkus-extension.html).
Tutte le entità estendono `PanacheEntityBase` e dichiarano `@QRs` con il percorso `/api/{table_name}`.
Il parametro `mode=check_availability` attiva il filtro di disponibilità su `GET /api/restaurant_tables`.
[`RestaurantTableFilter`](src/main/java/dev/queryable/qrest/service/filters/RestaurantTableFilter.java)
usa la [Criteria API con Queryable](https://docs.quarkiverse.io/quarkus-queryable/dev/custom-filters.html).
Il filtro richiede almeno `num` posti ed esclude con `NOT EXISTS` i tavoli già prenotati per `date`.
`@QOrderBy` imposta l'ordinamento.

| Richiesta GET | Risultato |
| --- | --- |
| `/api/restaurant_tables?mode=check_availability&num=2&date=2030-05-10&fields=name,seats_number` | Nome e capienza dei tavoli disponibili |
| `/api/reservations?gte.date=2030-05-10` | Prenotazioni dalla data indicata |
| `/api/guests?like.surname=oss&gte.age=18` | Ospiti maggiorenni con cognome contenente oss |
| `/api/logs?obj.table_name=reservations` | Log delle prenotazioni |

Per il totale filtrato usare l'header `listSize` della collezione. Il percorso generato `/count` conta tutte le righe.

Queryable genera i POST di `Guest` e `Reservation`. I listener `@PrePersist` validano i dati.
La prenotazione richiede un solo `guest_uuid`, un tavolo esistente e la data. Il vincolo univoco
sul tavolo e sulla data impedisce due prenotazioni simultanee. Per lo storico usare
`GET /api/reservations?obj.guest_uuid=<uuid>`.
I listener `@PostPersist` registrano gli inserimenti in `logs` in transazioni separate.
La modifica della data usa PUT. DELETE annulla la prenotazione tramite `@SQLDelete` e libera il tavolo.
Le viste `/api/reservation_report`, `/api/restaurant_statistics` e `/api/guest_statistics` sono di sola lettura.
Per compilare ed eseguire il profilo autenticato consultare il tutorial.
