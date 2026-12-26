package dev.queryable.qrest;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
class RestaurantResourceTest {
    @Test
    void availabilityDependsOnDateAndCapacity() {
        String url = "/api/restaurant_tables?mode=check_availability&num=4&date=";
        String day = "2030-01-01";
        String id = given().get(url + day).then().statusCode(200)
                .header("Cache-Control", "no-store")
                .body("name", contains("1", "5", "2")).extract().path("[0].uuid");
        String guest = given().contentType("application/json").body("""
                {"name":"Ada","surname":"Rossi","age":32}
                """).post("/api/guests").then().statusCode(201).extract().path("uuid");
        String body = """
                {"restauranttable_uuid":"%s","date":"%s","guest_uuid":"%s"}
                """.formatted(id, day, guest);
        given().contentType("application/json").body(body).post("/api/reservations")
                .then().statusCode(201).body("uuid", notNullValue());
        given().contentType("application/json").body(body).post("/api/reservations")
                .then().statusCode(409);
        given().get("/api/reservations?obj.date=" + day + "&fields=restauranttable_uuid&pageSize=0")
                .then().statusCode(200).body("restauranttable_uuid", contains(id));
        given().get("/api/reservations?obj.date=2030-01-02&fields=restauranttable_uuid&pageSize=0")
                .then().statusCode(200).body("size()", is(0));
        given().get(url + day).then().header("listSize", "2").body("name", contains("5", "2"));
        given().get(url + day + "&pageSize=1&fields=name").then()
                .statusCode(200).header("listSize", "2").body("name", contains("5"));
        given().get(url + day + "&like.name=1").then().header("listSize", "0").body("size()", is(0));
        given().get(url + "2030-01-02").then().body("name", contains("1", "5", "2"));
    }

    @Test
    void standardTableListDoesNotApplyAvailability() {
        given().get("/api/restaurant_tables").then().statusCode(200).header("listSize", "5");
        given().get("/api/restaurant_tables?num=6&date=2030-01-01").then().statusCode(200).header("listSize", "5");
        given().get("/api/restaurant_tables?gte.seats_number=4").then().statusCode(200).header("listSize", "3");
    }

    @Test
    void validatesGuestsAndRequiresGuestUuid() {
        given().contentType("application/json").body("""
                {"name":"Ada","surname":" ","age":-1}
                """).post("/api/guests").then().statusCode(400);
        given().contentType("application/json").body("""
                {"restauranttable_uuid":"00000000-0000-0000-0000-000000000001","date":"2030-01-02"}
                """).post("/api/reservations").then().statusCode(400);
    }

    @Test
    void protectsGeneratedWrites() {
        given().contentType("application/json").body("{}").post("/api/restaurant_tables")
                .then().statusCode(anyOf(is(401), is(403)));
        given().contentType("application/json").body("{}").post("/api/logs")
                .then().statusCode(anyOf(is(401), is(403)));
    }

    @Test
    void rejectsInvalidAvailabilityParameters() {
        given().get("/api/restaurant_tables?mode=check_availability&num=2&date=2030-02-30").then().statusCode(400);
        given().get("/api/restaurant_tables?mode=check_availability&num=abc&date=2030-02-01").then().statusCode(400);
        given().get("/api/restaurant_tables?mode=check_availability").then().statusCode(400);
        given().get("/api/restaurant_tables?mode=check_availability&num=2").then().statusCode(400);
        given().get("/api/restaurant_tables?mode=check_availability&num=0&date=2030-02-01").then().statusCode(400);
    }
}
