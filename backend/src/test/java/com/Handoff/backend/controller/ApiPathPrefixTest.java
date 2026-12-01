package com.Handoff.backend.controller;

import com.Handoff.backend.model.Profile;
import com.Handoff.backend.model.Student;
import com.Handoff.backend.repository.ProfileRepository;
import com.Handoff.backend.repository.StudentRepository;
import com.Handoff.backend.support.FakeSupabaseAuthClient;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * SSP1-160 regression guard: the deployed frontend only forwards {@code /api/*} and {@code /auth/*} to the API, so
 * every endpoint must live under one of those prefixes (the legacy {@code /students} routes are a documented gap).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ApiPathPrefixTest {

    // Exact legacy StudentController patterns that still live outside /api (documented gap). Anything new,
    // such as /students/search, is not exempt and fails this guard.
    private static final Set<String> LEGACY_OUTSIDE_API = Set.of("/students", "/students/{id}");

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;
    @Autowired
    private StudentRepository studentRepository;
    @Autowired
    private ProfileRepository profileRepository;

    @Test
    void everyEndpoint_isUnderApiOrAuth_exceptLegacyStudentRoutes() {
        List<String> offenders = handlerMapping.getHandlerMethods().keySet().stream()
                .flatMap(info -> paths(info).stream())
                .filter(path -> !path.startsWith("/api/") && !path.startsWith("/auth/"))
                .filter(path -> !path.equals("/error")) // Spring Boot's built-in error page
                .filter(path -> !LEGACY_OUTSIDE_API.contains(path))
                .sorted().toList();

        assertThat(offenders).as("endpoints outside /api, /auth and legacy /students").isEmpty();
    }

    @Test
    void oldListingPaths_areGone() throws Exception {
        Cookie session = session();

        mockMvc.perform(get("/listings").cookie(session)).andExpect(status().isNotFound());
        mockMvc.perform(get("/listings/1").cookie(session)).andExpect(status().isNotFound());
    }

    private static List<String> paths(RequestMappingInfo info) {
        if (info.getPathPatternsCondition() == null) {
            return List.of();
        }
        return info.getPathPatternsCondition().getPatternValues().stream().toList();
    }

    private Cookie session() {
        Student student = studentRepository
                .save(new Student("pathuser", "pathuser@example.edu", "hashed", null, null));
        profileRepository.save(new Profile(student, "pathuser", "Computer Science", null, "tulane.edu"));
        student.setSupabaseUserId(UUID.randomUUID());
        studentRepository.save(student);
        return new Cookie(AuthCookies.ACCESS, FakeSupabaseAuthClient.accessTokenFor(student.getSupabaseUserId()));
    }
}
