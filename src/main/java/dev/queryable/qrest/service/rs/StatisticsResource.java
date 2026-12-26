package dev.queryable.qrest.service.rs;

import dev.queryable.qrest.model.RestaurantStatistics;
import io.quarkiverse.queryable.runtime.QRs;
import io.quarkiverse.queryable.runtime.QueryableContext;
import io.quarkiverse.queryable.runtime.QueryableResource;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.ws.rs.core.Response;

@ApplicationScoped
@QRs("/api/restaurant_statistics")
public class StatisticsResource implements QueryableResource<RestaurantStatistics, String> {
    @Override
    public Response list(QueryableContext<RestaurantStatistics, String> context) {
        return Response.fromResponse(context.proceed()).header("X-Reservation-Scope", "active").build();
    }
}
