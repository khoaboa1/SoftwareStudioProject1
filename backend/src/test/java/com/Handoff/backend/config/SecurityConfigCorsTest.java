package com.Handoff.backend.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.cors.CorsConfiguration;

class SecurityConfigCorsTest {

    private CorsConfiguration corsFor(List<String> origins) {
        return SecurityConfig.corsConfigurationSource(origins).getCorsConfiguration(new MockHttpServletRequest());
    }

    @Test
    void allowsConfiguredOriginsWithCredentials() {
        CorsConfiguration cors = corsFor(List.of("http://localhost:5173", "https://handoff.onrender.com"));
        assertThat(cors.checkOrigin("https://handoff.onrender.com")).isEqualTo("https://handoff.onrender.com");
        assertThat(cors.checkOrigin("http://localhost:5173")).isEqualTo("http://localhost:5173");
        assertThat(cors.checkOrigin("https://evil.example.com")).isNull();
        assertThat(cors.getAllowCredentials()).isTrue();
    }

    @Test
    void ignoresBlankAndPaddedOrigins() {
        CorsConfiguration cors = corsFor(List.of(" https://handoff.onrender.com ", ""));
        assertThat(cors.getAllowedOrigins()).containsExactly("https://handoff.onrender.com");
    }

    @Test
    void allowsPatchForListingStatusUpdates() {
        assertThat(corsFor(List.of("http://localhost:5173")).getAllowedMethods()).contains("PATCH");
    }
}
