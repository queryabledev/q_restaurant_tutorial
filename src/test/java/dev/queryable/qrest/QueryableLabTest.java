package dev.queryable.qrest;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;
import jakarta.inject.Inject;
import javax.sql.DataSource;
import java.sql.SQLException;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import java.util.Map;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
class QueryableLabTest {
    private static final String TABLE = "00000000-0000-0000-0000-000000000005";
    private static final String BOOKINGS = "/api/reservations";

    @Inject DataSource dataSource;

    private String guest(String name) {
        return given().contentType("application/json").body(Map.of("name", name, "surname", "Quercia"))
                .post("/api/guests").then().statusCode(201).extract().path("uuid");
    }

    private Map<String, String> booking(String guest, String date) {
        return Map.of("restauranttable_uuid", TABLE, "guest_uuid", guest, "date", date);
    }

    @Test
    void projectionsOrAndNullFilters() {
        String id = guest("Iris");
        given().queryParam("or.like.name", "iris").queryParam("or.like.telephone", "iris")
                .queryParam("or.like.surname", "iris").queryParam("notNil.telephone", true)
                .queryParam("fields", "uuid,surname").get("/api/guests").then()
                .statusCode(200).header("listSize", "1").body("uuid", contains(id))
                .body("[0]", not(hasKey("telephone"))).body("[0]", not(hasKey("name")));
        given().queryParam("obj.uuid", id).queryParam("nil.telephone", true)
                .get("/api/guests").then().body("size()", is(0));
        given().get("/api/guests?fields=uuid,,name").then().statusCode(400);
        given().get("/api/guests?fields=uuid,unknown").then().statusCode(400);
    }

    @Test
    void cancellationReleasesSlotAndPreservesHistory() {
        String guest = guest("Vera");
        String id = given().contentType("application/json").body(booking(guest, "2035-04-04"))
                .post(BOOKINGS).then().statusCode(201).extract().path("uuid");
        String path = BOOKINGS + "/" + id;
        var moved = booking(guest, "2035-04-05");
        given().contentType("application/json").body(moved).put(path).then().statusCode(anyOf(is(200), is(204)));
        given().get(path).then().statusCode(200).body("date", is("2035-04-05")).body("active", is(true));
        given().delete(path).then().statusCode(204);
        given().get(BOOKINGS + "?obj.uuid=" + id).then().header("listSize", "0");
        given().get(BOOKINGS + "?obj.uuid=" + id + "&obj.active=false").then().body("uuid", contains(id));
        given().get("/api/restaurant_tables?mode=check_availability&date=2035-04-05&num=4")
                .then().body("uuid", hasItem(TABLE));
        given().contentType("application/json").body(moved).put(path).then().statusCode(409);
        given().contentType("application/json").body(moved).post(BOOKINGS).then().statusCode(201);
        given().queryParam("erange.date", "2035-04-05,2035-04-05").queryParam("obj.guest_uuid", guest)
                .queryParam("pageSize", 1).get("/api/reservation_report").then()
                .statusCode(200).header("listSize", "2").body("size()", is(1));
        given().queryParam("obj.guest_uuid", guest).queryParam("like.surname", "Quer,Smith")
                .queryParam("gte.date", "2035-04-05").queryParam("lte.date", "2035-04-05")
                .get("/api/reservation_report").then().statusCode(200).header("listSize", "2");
        given().get("/api/reservation_report?obj.active=false&obj.uuid=" + id).then().body("uuid", contains(id));
        given().get("/api/guest_statistics?obj.uuid=" + guest).then().body("reservations_count", contains(1));
        given().queryParam("in.operation", "INSERT,UPDATE,DELETE").queryParam("in.table_name", "reservations")
                .queryParam("obj.table_key", id).get("/api/logs").then()
                .body("operation", containsInAnyOrder("INSERT", "UPDATE", "DELETE"));
    }

    @Test
    void databaseEnforcesActiveSlotEvenWithoutListeners() throws SQLException {
        try (var connection = dataSource.getConnection()) {
            connection.setAutoCommit(false);
            try (var insert = connection.prepareStatement("""
                    insert into reservations (uuid, restauranttable_uuid, guest_uuid, date, creation_date, active)
                    values (?, ?, 'test-guest', date '2040-01-02', current_timestamp, ?)
                    """)) {
                insert.setString(2, TABLE);
                for (int i = 0; i < 3; i++) {
                    insert.setString(1, "slot-" + i);
                    insert.setBoolean(3, i == 2);
                    insert.executeUpdate();
                }
                insert.setString(1, "slot-duplicate");
                var conflict = assertThrows(SQLException.class, insert::executeUpdate);
                assertEquals("23505", conflict.getSQLState());
            } finally {
                connection.rollback();
            }
        }
    }

    @Test
    void reportsAreReadOnlyAndDocumented() {
        given().get("/api/restaurant_statistics?gte.reservations_count=0").then()
                .statusCode(200).header("X-Reservation-Scope", "active").header("listSize", "5");
        for (String endpoint : new String[]{"guest_statistics", "restaurant_statistics", "reservation_report"}) {
            given().contentType("application/json").body("{}").post("/api/" + endpoint)
                    .then().statusCode(anyOf(is(401), is(403)));
        }
        given().get("/q/openapi").then().statusCode(200).body(containsString("/api/reservations"));
    }
}
