package com.Handoff.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

class ReadMarkersMigrationContractTest {
    @Test
    void v13AddsReadMarkers() throws Exception {
        ClassPathResource migration = new ClassPathResource("db/migration/V13__add_conversation_read_markers.sql");
        assertThat(migration.exists()).isTrue();
        String sql = migration.getContentAsString(StandardCharsets.UTF_8).toLowerCase(Locale.ROOT).replaceAll("\\s+",
                " ");
        assertThat(sql).contains("alter table conversations", "add column buyer_last_read_message_id bigint",
                "add column seller_last_read_message_id bigint", "update conversations", "max(", "from messages");
    }
}
