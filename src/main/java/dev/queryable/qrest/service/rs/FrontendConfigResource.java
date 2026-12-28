package dev.queryable.qrest.service.rs;

import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.util.Optional;

@Path("/frontend-config")
public class FrontendConfigResource {
    @ConfigProperty(name = "restaurant.api.host")
    Optional<String> apiHost;

    @ConfigProperty(name = "restaurant.frontend.config.file")
    String configFile;

    @Inject
    ObjectMapper objectMapper;

    @GET
    @Produces(MediaType.APPLICATION_JSON)
    public Response getConfig() throws IOException {
        FrontendConfig config = apiHost.isPresent() ? new FrontendConfig(apiHost.get()) : readConfigFile();
        return Response.ok(config)
                .header("Cache-Control", "no-store")
                .build();
    }

    private FrontendConfig readConfigFile() throws IOException {
        try (var input = Files.newInputStream(java.nio.file.Path.of(configFile))) {
            return objectMapper.readValue(input, FrontendConfig.class);
        } catch (NoSuchFileException ignored) {
            return new FrontendConfig("");
        }
    }

    public record FrontendConfig(String apiHost) {
        public FrontendConfig {
            apiHost = apiHost == null ? "" : apiHost.strip();
        }
    }
}
