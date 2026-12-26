package dev.queryable.qrest.service.filters;

import dev.queryable.qrest.model.Reservation;
import dev.queryable.qrest.model.RestaurantTable;
import io.quarkiverse.queryable.runtime.QueryableFilter;
import io.quarkiverse.queryable.runtime.QueryableFilterContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import jakarta.ws.rs.BadRequestException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

@ApplicationScoped
public class RestaurantTableFilter implements QueryableFilter<RestaurantTable> {
    @Override
    public void contribute(QueryableFilterContext<RestaurantTable> context) {
        if (!"check_availability".equals(context.param("mode"))) return;

        int seats;
        LocalDate date;
        try {
            seats = Integer.parseInt(context.param("num"));
            if (seats < 1 || context.param("date") == null) throw new BadRequestException();
            date = LocalDate.parse(context.param("date"));
        } catch (NumberFormatException | DateTimeParseException e) {
            throw new BadRequestException(e);
        }

        CriteriaBuilder cb = context.criteriaBuilder();
        Root<RestaurantTable> table = context.root();
        context.add(cb.ge(table.get("seats_number"), seats));

        // Queryable 4.0.8 exposes the outer root but not the enclosing CriteriaQuery.
        Subquery<Integer> booked = cb.createQuery().subquery(Integer.class);
        Root<Reservation> reservation = booked.from(Reservation.class);
        booked.select(cb.literal(1)).where(
                cb.equal(reservation.get("restauranttable_uuid"), table.get("uuid")),
                cb.isTrue(reservation.get("active")),
                cb.equal(reservation.get("date"), date)
        );
        context.add(cb.not(cb.exists(booked)));
    }
}
