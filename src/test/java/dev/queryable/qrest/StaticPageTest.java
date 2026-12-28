package dev.queryable.qrest;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;

@QuarkusTest
class StaticPageTest {
    @Test
    void servesRuntimeFrontendConfig() {
        given().get("/frontend-config").then().statusCode(200).contentType("application/json")
                .header("Cache-Control", "no-store")
                .body("apiHost", equalTo(""));
    }

    @Test
    void listsAllTablesWithoutDate() {
        given().queryParam("orderBy", "name asc").get("/api/restaurant_tables").then().statusCode(200)
                .body("name", org.hamcrest.Matchers.contains("1", "2", "3", "4", "5"))
                .body("seats_number", org.hamcrest.Matchers.contains(4, 6, 2, 2, 4));
    }

    @Test
    void servesPageAndAssets() {
        given().get("/templates/calendar.hbs").then().statusCode(200).body(containsString("{{#each days}}"));
        given().get("/templates/tables.hbs").then().statusCode(200).body(containsString("{{#each tables}}"));
        given().get("/").then().statusCode(200).contentType("text/html")
                .body(containsString("Q Restaurant"))
                .body(containsString("href=\"#reservations\""))
                .body(containsString("href=\"#guests\""))
                .body(containsString("href=\"#statistics\""))
                .body(containsString("href=\"#logs\""))
                .body(containsString("Queryable Inspector"));
        given().get("/images/logo.svg").then().statusCode(200).contentType("image/svg+xml");
        given().get("/app.css").then().statusCode(200).contentType("text/css");
        given().get("/js/app.js").then().statusCode(200).body(containsString("CalendarController"));
        for (String controller : new String[]{"Booking", "Calendar", "Guest", "GuestPicker", "GuestHistory", "Reservation", "RestaurantTable", "Inspector", "LogEntry", "Report"}) {
            given().get("/js/components/" + controller + "Controller.js").then().statusCode(200);
        }
        for (String service : new String[]{"Guest", "Http", "Inspector", "LogEntry", "Report", "Reservation", "RestaurantTable", "Template"}) {
            given().get("/js/services/" + service + "Service.js").then().statusCode(200);
        }
    }
}
