# Q Restaurant · laboratorio Queryable per sviluppatori Java

[English edition](tutorial_en.md) · [Avvio rapido](README.md) · [Guida Queryable 4.0.8](https://queryable.dev/docs/quarkus-queryable.html#collection-projections)

**Obiettivo.** Costruire da zero un servizio di prenotazione in cui due richieste concorrenti non possano occupare lo stesso tavolo nella stessa giornata. Dopo aver annullato una prenotazione dobbiamo poter rivendere il posto, conservare lo storico e ottenere aggregati corretti. È un modo concreto per verificare dove finisce la generazione REST e dove iniziano le responsabilità del dominio.

Il lettore conosce CDI, JPA, HTTP e SQL. Il laboratorio usa JDK 25, Maven 3.9, Quarkus 4.0.2.1, Queryable 4.0.8, H2 e un browser moderno. Gli esempi shell richiedono Bash, curl e jq. Usare dati fittizi. Il profilo standard non richiede autenticazione, H2 è in memoria e lo schema viene ricreato all'avvio.

## 1. Piano e invarianti

1. Definire le quattro entità scrivibili dall'applicazione e gli UUID scalari. Un ospite è il referente di più prenotazioni. Ogni prenotazione indica un solo ospite, un tavolo e una data civile, senza turni.
2. Esporre le collezioni. Separare i filtri di lettura dalle regole che devono valere anche in assenza del frontend.
3. Garantire l'unicità nello schema, poi gestire conflitti, modifica e cancellazione mediante callback. Eseguire i test HTTP e una prova diretta JDBC.
4. Aggiungere viste di lettura, frontend e strumenti diagnostici. Verificare che proiezioni, pagine e statistiche descrivano lo stesso insieme di righe.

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

Le linee descrivono cardinalità logiche. Non ci sono associazioni JPA né foreign key generate da queste proprietà. Gli UUID sono `String`. Per scritture SQL esterne aggiungere vincoli referenziali tramite migrazioni. Il log identifica la riga mediante la coppia `table_name, table_key`.

## 2. Bootstrap riproducibile

Chi lavora nel checkout può saltare la generazione e passare a `./mvnw clean verify`. Per un progetto nuovo eseguire il comando nella directory padre, fuori dal checkout. Le versioni sono fissate per rendere confrontabili i risultati.

```bash
mvn -v
mvn io.quarkus.platform:quarkus-maven-plugin:4.0.2.1:create \
  -DprojectGroupId=dev.queryable.qrest \
  -DprojectArtifactId=qrestauranttutorial \
  -DnoCode
cd qrestauranttutorial
```

Allineare il BOM e il plugin al [pom.xml](pom.xml). Impostare `maven.compiler.release` a 25. Aggiungere al blocco `dependencies` gli artefatti seguenti, evitando duplicati. Queryable porta REST Data con Panache transitivamente. Non fissare versioni Hibernate o Jakarta indipendenti dal BOM.

```xml
<dependency>
    <groupId>io.quarkiverse.queryable</groupId>
    <artifactId>quarkus-queryable</artifactId>
    <version>4.0.8</version>
</dependency>
```

| Artefatto | Ruolo |
|---|---|
| `io.quarkus:quarkus-rest-jackson` | Serializzazione delle entità e dei risultati proiettati |
| `io.quarkus:quarkus-jdbc-h2` | Database embedded, lock e vincoli |
| `io.quarkus:quarkus-security` | Policy HTTP |
| `io.quarkus:quarkus-elytron-security-properties-file` | Identity provider locale del profilo `secure` |
| `io.quarkus:quarkus-smallrye-openapi` | Contratto OpenAPI e Swagger UI in sviluppo |
| `io.quarkus:quarkus-junit`, `io.rest-assured:rest-assured` | Scope `test`, bootstrap Quarkus e asserzioni HTTP |

```bash
./mvnw dependency:tree -Dincludes=io.quarkus:quarkus-hibernate-orm-rest-data-panache
```

## 3. Classi da creare, in ordine di dipendenza

Partire da `src/main/java/dev/queryable/qrest`. I link puntano alle implementazioni complete. In un progetto vuoto creare i file indicati riportando il codice dei link, inclusi package e import. Evitare di avviare lo script SQL prima che esista la mappatura di `Reservation.active`.

| File | Decisione da verificare |
|---|---|
| [RestaurantTable](src/main/java/dev/queryable/qrest/model/RestaurantTable.java) | `@QRs("/api/restaurant_tables")`, `@Q` sulla capienza, `@QOrderBy` per la scelta del tavolo più piccolo |
| [Guest](src/main/java/dev/queryable/qrest/model/Guest.java) | `@QLike`, `@QRLike`, `@QLLike`, `@QNil` e `@QNotNil` sui campi consultabili |
| [Reservation](src/main/java/dev/queryable/qrest/model/Reservation.java) | `LocalDate` per la giornata, `Instant` per la creazione, UUID scalari e cancellazione logica |
| [LogEntry](src/main/java/dev/queryable/qrest/model/LogEntry.java) | `@QList` per filtrare più operazioni o tabelle |
| [AuditService](src/main/java/dev/queryable/qrest/service/AuditService.java), [GuestListener](src/main/java/dev/queryable/qrest/service/listeners/GuestListener.java), [ReservationListener](src/main/java/dev/queryable/qrest/service/listeners/ReservationListener.java) | Validazione, callback e transazione di audit |
| [RestaurantTableFilter](src/main/java/dev/queryable/qrest/service/filters/RestaurantTableFilter.java), [CacheFilter](src/main/java/dev/queryable/qrest/service/filters/CacheFilter.java) | Predicati Criteria e header HTTP `no-store` |
| [ReservationReport](src/main/java/dev/queryable/qrest/model/ReservationReport.java), [RestaurantStatistics](src/main/java/dev/queryable/qrest/model/RestaurantStatistics.java), [GuestStatistics](src/main/java/dev/queryable/qrest/model/GuestStatistics.java), [StatisticsResource](src/main/java/dev/queryable/qrest/service/rs/StatisticsResource.java) | Viste immutabili e personalizzazione di una lista |

Trasferire [application.properties](src/main/resources/application.properties) e [restaurant.sql](src/main/resources/restaurant.sql) in `src/main/resources`. Il primo configura il datasource e le policy. Il secondo inizializza i tavoli e il vincolo di unicità. Per UI e test trasferire rispettivamente [META-INF/resources](src/main/resources/META-INF/resources) e [src/test/java](src/test/java). Quarkus serve direttamente i moduli ES e i template Handlebars. Il browser scarica Handlebars dal CDN indicato in `index.html`.

```bash
./mvnw clean verify
./mvnw quarkus:dev
```

Aprire [localhost:8080](http://localhost:8080/) e tenere un secondo terminale per gli esercizi. Eseguire i blocchi della guida nella stessa shell su database appena inizializzato. Il reload in dev può ricreare lo schema, invalidando gli UUID copiati.


## 4. Dal primo POST alla prima proiezione

In questo modello una creazione ha due confini transazionali applicativi. Creare un ospite, estrarne lo UUID e riutilizzarlo anche se l'inserimento della prenotazione fallisce. La data rappresenta il giorno del ristorante. Non convertirla in UTC.

![Calendario, form di prenotazione e disponibilità dei cinque tavoli](docs/images/homepage.png)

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

Ogni prenotazione fa riferimento a un solo ospite, la persona che prenota il tavolo. Se l’ospite è già registrato, il frontend riutilizza il suo UUID nel campo `guest_uuid`. Se è un nuovo ospite, il frontend lo registra prima con `POST /api/guests` e usa l’UUID restituito per creare la prenotazione.

Alla creazione della prenotazione, il server imposta `active=true` e assegna a `creation_date` la data e l’ora correnti.

### Proiezione dei campi

In Queryable 4.0.8, `fields` seleziona le proprietà da includere in ogni oggetto JSON di una collezione. Il filtro `obj.uuid=$guest` individua Ada Rossi. Con `fields=surname,name` la risposta contiene solo il cognome e il nome.

```bash
curl -siG "$api/guests" \
  --data-urlencode "obj.uuid=$guest" \
  --data-urlencode 'fields=surname,name' \
  --data-urlencode 'orderBy=surname asc,name asc' \
  --data-urlencode 'pageSize=1'
```

```json
[{"surname":"Rossi","name":"Ada"}]
```

L’header `listSize: 1` indica che un solo ospite soddisfa il filtro. `pageSize=1` limita la pagina a un risultato. La proiezione lascia invariati i filtri, l’ordinamento e il totale dei risultati prima della paginazione.

### Validazione dei campi richiesti

```bash
curl -s -o /dev/null -w '%{http_code}\n' "$api/guests?fields=name,unknown"
curl -s -o /dev/null -w '%{http_code}\n' "$api/guests?fields=name,,surname"
```

Entrambi i comandi stampano `400` (Bad Request). Il primo richiede `unknown`, una proprietà inesistente di `Guest`. Nel secondo, le due virgole consecutive indicano un nome di campo vuoto. In entrambi i casi Queryable rifiuta l’intera richiesta, anche se gli altri campi sono validi.

**Verifica lato ORM.** Avviare una sessione separata con `./mvnw quarkus:dev -Dquarkus.hibernate-orm.log.sql=true`. Confrontare due GET identiche con e senza `fields`. In questa versione `QueryableEngine.list` carica le entità, invoca i callback di lista e infine proietta la risposta. Ridurre il JSON non garantisce di leggere meno colonne SQL. Usare un modello di lettura dedicato per controllare la SELECT. Non usare `fields` per nascondere dati sensibili a un client che può ometterlo.

## 5. Comporre i predicati

Il form GUESTS invia le condizioni specifiche in AND e raggruppa le alternative `or.`. Con i dati del laboratorio, la ricerca `ross` trova sia Ada Rossi sia Ross Miller. Limitando il risultato a chi ha un telefono resta Ada. La corrispondenza sul telefono segue la stringa memorizzata, compresi spazi e prefissi.

![Rubrica con ricerca per iniziale, cognome e telefono](docs/images/guests.png)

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

| Annotazione | Semantica verificabile |
|---|---|
| `@Q` | `obj.` confronta per uguaglianza, `ne.` per disuguaglianza. `gt/lt` escludono il limite, `gte/lte` lo includono. |
| `@QList` | `obj.uuid=a,b` e `in.uuid=a,b` descrivono un IN. Usare un solo prefisso sul campo. |
| `@QLike`, `@QRLike`, `@QLLike` | Sottostringa, prefisso, suffisso. La lettera A–Z usa `rlike.surname`. |
| `@QLikeList` | `like.surname=Ross,Mill` sul report combina sottostringhe alternative. |
| `@QNil`, `@QNotNil` | Per compatibilità `nil` significa IS NOT NULL e `notNil` significa IS NULL. Conta la presenza del parametro. Per disattivarlo, ometterlo. |

Nel browser confrontare **Find existing guest** con la lista GUESTS. Solo il primo chiede `fields=uuid,name,surname,telephone`. La lista principale carica gli oggetti completi. Il servizio omette i parametri vuoti. Saltare questo passaggio è particolarmente insidioso per i filtri NULL.

## 6. Query personalizzate con la Criteria API

Queryable permette di estendere la query di una risorsa REST e di attivare i filtri personalizzati tramite i parametri della richiesta. Per definire questi filtri si può scegliere tra due approcci.

- **Jakarta Persistence Criteria API**. Si implementa `QueryableFilter<T>` in un bean CDI e si costruiscono i predicati in Java nel metodo `contribute`.
- **Hibernate Filters**. Si definisce la condizione con `@FilterDef` e `@Filter` e si collegano i parametri REST a quelli del filtro tramite `@QFilter`.

### Attivare la ricerca dei tavoli disponibili

Per questa ricerca usiamo la Criteria API. La stessa rotta `GET /api/restaurant_tables` permette di consultare il catalogo dei tavoli o di cercare quelli disponibili. In `RestaurantTableFilter.contribute` scegliamo di attivare la ricerca solo quando il client invia `mode=check_availability`.

```java
if (!"check_availability".equals(context.param("mode"))) return;
```

Confrontiamo due richieste che differiscono solo per la presenza di `mode`.

```bash
curl -fsS "$api/restaurant_tables?mode=check_availability&num=2&date=$day" | jq 'map(.name)'
curl -fsS "$api/restaurant_tables?num=2&date=$day" | jq length
```

La prima richiesta cerca tavoli con almeno due posti (`num=2`) disponibili per la data indicata da `date`. Se il tavolo 3 è l’unico prenotato quel giorno, il risultato contiene i tavoli 4, 1, 5 e 2, in quest’ordine.

Nella seconda richiesta `mode` è assente. Il metodo `contribute` termina prima di leggere `num` e `date`. Queryable esegue quindi la query standard e restituisce tutti e cinque i tavoli.

### Convalidare i parametri REST

Quando la ricerca è attiva, `contribute` convalida i parametri prima di costruire i predicati. Entrambi sono obbligatori. `num` deve essere un intero positivo e `date` una data valida in formato ISO (`yyyy-MM-dd`). Se un valore manca o è errato, il filtro solleva `BadRequestException` e il client riceve **HTTP 400 Bad Request**. Si può verificare il comportamento sostituendo nella prima richiesta `num=2` con `num=0` oppure `date=$day` con `date=2030-02-30`.

### Comporre una query complessa

La Criteria API permette di combinare un confronto sulla capienza con una sottoquery correlata. Per ogni tavolo, `NOT EXISTS` verifica che nessuna prenotazione attiva associata al suo UUID coincida con la data richiesta. La query risultante equivale al seguente SQL.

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

## 7. Modifica, cancellazione e contesa

Aprire la R nella pagina oppure eseguire il blocco seguente. PUT riceve una rappresentazione completa dei campi modificabili. L'identificatore proviene dal percorso. Il listener ripristina `creation_date` e considera un conflitto solo una prenotazione attiva diversa da quella corrente.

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

Atteso: DELETE restituisce 204, il filtro esplicito ritrova il record cancellato, la nuova prenotazione riceve un altro UUID e l'ultimo tentativo restituisce 409. Separare tre responsabilità.

1. `@QLogicalDelete` aggiunge `active=true` alla collezione se manca `obj.active`. Non trasforma DELETE e non nasconde automaticamente il GET per ID o il conteggio globale.
2. `@SQLDelete` sostituisce la cancellazione fisica con un UPDATE. L'attributo `active` è escluso dai normali UPDATE. Per vedere entrambe le categorie con una sola pagina ordinata usare `reservation_report`.
3. H2 calcola `active_day` solo per le righe attive. L'indice univoco su `(restauranttable_uuid, active_day)` ammette più valori NULL. Un vincolo su `(tavolo, data, active)` impedirebbe invece una seconda cancellazione dello stesso slot.

```sql
ALTER TABLE reservations ADD COLUMN active_day DATE
  GENERATED ALWAYS AS (CASE WHEN active THEN date ELSE NULL END);
CREATE UNIQUE INDEX uq_active_slot ON reservations (restauranttable_uuid, active_day);
```

Il DDL è già in `restaurant.sql`. Non rieseguirlo. Il controllo Java può essere superato da due transazioni prima del primo commit. La prova JDBC in `QueryableLabTest` verifica direttamente lo SQLState 23505. Un conflitto rilevato dal listener produce 409. Una violazione rilevata soltanto dal database non ha una traduzione HTTP dedicata in questo esempio. Per una API pubblica gestire esplicitamente quella violazione e aggiungere versionamento ottimistico per PUT concorrenti.


## 8. Lifecycle di Queryable e confini transazionali

Gli import dei callback sono `io.quarkiverse.queryable.runtime.*`. I callback REST non sono callback JPA. Un inserimento eseguito da JDBC non invoca questi listener. Il progetto usa la generazione standard per i POST e non deve invocare manualmente `QueryableEngine.createEntity`.

| Fase | Responsabilità nel laboratorio |
|---|---|
| `@PrePersist` → `@PostPersist` | Validare i dati, impostare l'istante di creazione, registrare INSERT con l'UUID generato |
| `@PreUpdate` → `@PostUpdate` | Caricare lo stato corrente, rifiutare record cancellati, verificare conflitti e registrare UPDATE |
| `@PreDelete` → `@PostDelete` | Verificare che il record sia attivo e registrare DELETE come operazione REST anche se il comando SQL è UPDATE |
| `@PreFetch` → `@PostFetch` | Tracciare il caricamento per ID in DEBUG. L'accesso è controllato dalle policy HTTP. |
| `@PreList` → `@PostList` | Tracciare la consegna della pagina e la sua dimensione. Entrambi avvengono dopo le query. |

Nel percorso generato verificato con la 4.0.8, `@PrePersist` può essere invocato prima della transazione di persistenza. Un lock pessimista in quel punto può produrre `TransactionRequiredException`. Quando esiste una transazione, Queryable può differire il callback post-scrittura fino al commit. `AuditService.record` usa `REQUIRES_NEW`. Se il log fallisce, la modifica già confermata non viene annullata. Per audit atomico considerare una outbox nella stessa transazione della scrittura.

```bash
curl -fsSG "$api/logs" \
  --data-urlencode "obj.table_key=$booking" \
  --data-urlencode 'in.table_name=guests,reservations' \
  --data-urlencode 'in.operation=INSERT,UPDATE,DELETE' \
  --data-urlencode 'orderBy=creation_date asc,uuid asc' | jq 'map(.operation)'
```

La sequenza attesa è INSERT, UPDATE, DELETE. In **Logs** i checkbox costruiscono gli stessi filtri IN. I filtri su colonne diverse sono in AND. Nell'interfaccia l'ordine è decrescente. L'UUID risolve eventuali parità, senza attribuire un ordine temporale agli UUID.

## 9. Intervalli, report e paginazione

![Prenotazioni con filtri per data, tavolo e stato](docs/images/reservations.png)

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

Dopo il capitolo 7 entrambe le righe hanno data 11 maggio. `erange` include gli estremi, quindi il primo GET ha `listSize: 2` e un solo elemento. Con `startRow=1` arriva l'altro. `range` esclude gli estremi e restituisce zero. La lista ordinaria contiene una sola prenotazione attiva. Il conteggio globale vede entrambe.

`startRow` è un offset a base zero. Il totale filtrato è nell'header `listSize`, mentre `/count` non riproduce i predicati della lista. `orderBy` sostituisce l'intero `@QOrderBy`. Un ordinamento totale evita pagine instabili a dati fermi, ma non offre uno snapshot tra richieste. `pageSize=0` carica tutto ed è limitato qui a collezioni dimostrative di piccole dimensioni.

## 10. Aggregati e risorse personalizzate

Le tre entità `@Immutable` con `@Subselect` hanno una chiave stabile per riga. `@Synchronize` elenca gli spazi di query da considerare per il flush. Il report unisce gli UUID senza navigare relazioni lazy. Per gli aggregati il predicato `r.active=true` sta nella clausola ON del LEFT JOIN. Spostarlo in WHERE perderebbe i tavoli senza prenotazioni. Usare `count(r.uuid)` per ottenere zero, perché `count(*)` conterebbe anche la riga esterna.

```bash
curl -si "$api/restaurant_statistics?gte.reservations_count=0&fields=name,reservations_count"
curl -fsS "$api/guest_statistics?obj.uuid=$guest&gte.reservations_count=1" | jq
curl -fsS "$api/reservation_report?like.surname=Ross,Mill&obj.active=false" | jq
```

Risultato: cinque tavoli, una prenotazione attiva per Ada e una prenotazione cancellata nel report. La prima risposta espone `X-Reservation-Scope: active`. È aggiunto da `StatisticsResource.list` lasciando a Queryable l'esecuzione di filtri, conteggio, ordinamento e proiezioni.

```java
@Override
public Response list(QueryableContext<RestaurantStatistics, String> context) {
    return Response.fromResponse(context.proceed())
            .header("X-Reservation-Scope", "active").build();
}
```

`@QRs` appartiene qui alla risorsa `QueryableResource<RestaurantStatistics, String>`. Non duplicarla sull'entità. Chiamare `proceed()` una sola volta. Un metodo Jakarta REST esplicito che gestisce autonomamente una rotta deve gestire anche l'eventuale lifecycle. `@Immutable` non blocca le richieste HTTP. Il laboratorio nega le scritture sulle viste mediante policy.

## 11. Il client come strumento di osservazione

Seguire una richiesta dalla pagina alla risposta in questo ordine.

1. [app.js](src/main/resources/META-INF/resources/js/app.js) collega controller e callback. [const.js](src/main/resources/META-INF/resources/js/const.js) compone gli URL. Un cambio di giorno rilegge solo le prenotazioni. `RestaurantTableService.list` conserva la Promise della lista dei tavoli e la invalida se fallisce.
2. [GuestController](src/main/resources/META-INF/resources/js/components/GuestController.js) attende 250 ms e annulla la richiesta precedente. [GuestService](src/main/resources/META-INF/resources/js/services/GuestService.js) costruisce i parametri. [HttpService](src/main/resources/META-INF/resources/js/services/HttpService.js) legge il corpo una volta e converte JSON in istanze dei [modelli](src/main/resources/META-INF/resources/js/model). I campi non proiettati possono essere `undefined`. Non inviare una proiezione come rappresentazione PUT.
3. [ReportController](src/main/resources/META-INF/resources/js/components/ReportController.js) condivide paginazione e gestione degli errori. [ReportService](src/main/resources/META-INF/resources/js/services/ReportService.js) sceglie fra `erange` e limiti singoli. [TemplateService](src/main/resources/META-INF/resources/js/services/TemplateService.js) compila i [template](src/main/resources/META-INF/resources/templates). I valori dinamici usano l'escaping standard di Handlebars.
4. Aprire **Q** dopo aver applicato i filtri. Selezionare la richiesta, confrontare parametri, status, durata, header e JSON. Copiare l'URL o il comando curl. La durata include il trasporto HTTP e la lettura del corpo. Non misura soltanto il tempo SQL.

L'[Inspector](src/main/resources/META-INF/resources/js/services/InspectorService.js) mantiene in memoria le ultime 30 richieste completate, fino a 50.000 caratteri di risposta ciascuna. Non memorizza gli header di autenticazione. URL e corpi possono contenere dati personali. Usare **Clear history** dopo la prova. Ripetere un POST può generare nuovi dati.


![Queryable Inspector con i parametri e la risposta JSON di GET /api/logs](docs/images/inspector.png)

## 12. OpenAPI e profilo autenticato

Con `quarkus.swagger-ui.always-include=true` in `application.properties`, anche il JAR include Swagger UI. Aprire [Swagger UI](http://localhost:8080/q/swagger-ui/). Confrontare lo schema generato con le richieste osservate in **Q**. In particolare i parametri letti da `context.param` in un filtro custom non sono dedotti automaticamente. Il catalogo delle operazioni generate può includere metodi che le policy negano.

```bash
curl -fsS -H 'Accept: application/json' "$base/q/openapi" | jq '.paths | keys'
```

Arrestare il dev server. Per provare l'accesso autenticato, compilare e avviare con lo stesso profilo. L'abilitazione del provider embedded e di Basic Auth viene fissata alla build. La password è una variabile di ambiente letta all'avvio. Il provider in chiaro e HTTP locale sono destinati a questo laboratorio. Per altri ambienti adottare TLS, un identity provider appropriato e policy per ruolo e proprietà dei dati. Non pubblicare un database `drop-and-create` con credenziali dimostrative.

```bash
./mvnw clean package -DskipTests -Dquarkus.profile=secure
read -rs -p 'Lab password: ' RESTAURANT_PASSWORD
export RESTAURANT_PASSWORD
java -Dquarkus.profile=secure -Dquarkus.http.host=127.0.0.1 \
  -jar target/quarkus-app/quarkus-run.jar
```

In un altro terminale, usare la stessa password quando curl la richiede. Verificare anche la pagina iniziale. La policy condivisa richiede il ruolo `manager` anche sui percorsi con regole più specifiche.

```bash
curl -i http://127.0.0.1:8080/api/logs
curl -i -u manager http://127.0.0.1:8080/api/logs
curl -i -u manager -X POST http://127.0.0.1:8080/api/logs
```

Attesi nell'ordine 401, 200 e 403. Dopo aver arrestato il processo eseguire `unset RESTAURANT_PASSWORD` e ricreare il pacchetto standard con `./mvnw clean verify`.

## 13. Verifiche e regressioni

```bash
./mvnw -Dtest=QueryableLabTest test
./mvnw clean verify
```

| Test | Cosa dimostra |
|---|---|
| [QueryableLabTest](src/test/java/dev/queryable/qrest/QueryableLabTest.java) | Proiezioni e 400, NULL e OR, PUT e DELETE, report, indice H2 verificato via JDBC e contratto OpenAPI |
| [RestaurantResourceTest](src/test/java/dev/queryable/qrest/RestaurantResourceTest.java) | Parità tra lista e conteggio, soglia posti, conflitti, validazione e protezione delle scritture |
| [AuditTest](src/test/java/dev/queryable/qrest/AuditTest.java) | Identità dell'ospite riutilizzato, filtri sul telefono e inserimenti nel log |
| [StaticPageTest](src/test/java/dev/queryable/qrest/StaticPageTest.java) | Disponibilità HTTP di moduli e template, senza esecuzione JavaScript |

**Verifica manuale conclusiva.** Scegliere una data e il tavolo 3, inserire un nuovo ospite, aprire **R**, spostare la data, aprire **Reservations → Active · View**, cancellare e verificare che il tavolo sia tornato disponibile. Filtrare il report su **Cancelled** e confrontarlo con lo storico dell'ospite. In **Statistics** il conteggio attivo deve essere tornato al valore iniziale. In **Logs** filtrare per DELETE, poi aprire **Q** e riprodurre la GET con curl.

**Per approfondire.** Ispezionare il sorgente della release usata nel POM prima di attribuire a un'altra versione la stessa semantica. Confrontare [filtri Criteria](https://docs.quarkiverse.io/quarkus-queryable/dev/custom-filters.html), [risorse personalizzate](https://docs.quarkiverse.io/quarkus-queryable/dev/custom-resources.html) e [proiezioni](https://queryable.dev/docs/quarkus-queryable.html#collection-projections). Come esercizio, confrontare con EXPLAIN la sottoquery di disponibilità e il report quando il numero delle cancellazioni cresce. L'indice di unicità tutela l'invariante, ma non necessariamente ottimizza ogni ricerca.
