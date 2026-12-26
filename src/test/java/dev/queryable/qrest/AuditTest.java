package dev.queryable.qrest;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
class AuditTest {
    @Test
    void logsBookingAndGuest() {
        String guest = given().contentType("application/json").body("""
                {"name":"Ada","surname":"Rossi","telephone":"+39 0123456789"}
                """).post("/api/guests").then().statusCode(201).extract().path("uuid");
        String body = """
                {"restauranttable_uuid":"00000000-0000-0000-0000-000000000003","date":"2031-02-01",
                 "guest_uuid":"%s"}
                """.formatted(guest);
        String id = given().contentType("application/json").body(body).post("/api/reservations")
                .then().statusCode(201).body("guest_uuid", is(guest)).body("creation_date", notNullValue())
                .extract().path("uuid");
        given().queryParam("obj.uuid", guest).queryParam("like.surname", "oss")
                .get("/api/guests").then().statusCode(200).body("uuid", contains(guest));
        String reuse = """
                {"restauranttable_uuid":"00000000-0000-0000-0000-000000000003",
                 "date":"2031-02-02","guest_uuid":"%s"}
                """;
        given().contentType("application/json").body(reuse.formatted("missing"))
                .post("/api/reservations").then().statusCode(404);
        String second = given().contentType("application/json").body(reuse.formatted(guest))
                .post("/api/reservations").then().statusCode(201).extract().path("uuid");
        given().queryParam("obj.guest_uuid", guest).get("/api/reservations")
                .then().body("uuid", containsInAnyOrder(id, second));
        given().queryParam("like.telephone", "3456").get("/api/guests").then().statusCode(200)
                .body("uuid", contains(guest)).body("[0].telephone", is("+39 0123456789"));
        given().queryParam("like.telephone", "9999").get("/api/guests").then().statusCode(200)
                .body("size()", is(0));
        given().queryParam("rlike.surname", "r").queryParam("orderBy", "surname asc,name asc")
                .queryParam("pageSize", 0).get("/api/guests").then().statusCode(200).body("uuid", hasItem(guest));
        given().queryParam("rlike.surname", "O").get("/api/guests").then().statusCode(200)
                .body("uuid", not(hasItem(guest)));
        given().queryParam("in.table_key", id + "," + guest).queryParam("fields", "table_name")
                .get("/api/logs").then().statusCode(200)
                .body("table_name", containsInAnyOrder("reservations", "guests"));
    }
}
