package com.Handoff.backend.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.Handoff.backend.dto.LoginRequest;
import com.Handoff.backend.dto.SendMessageRequest;
import com.Handoff.backend.dto.SignupRequest;
import com.Handoff.backend.dto.VerificationRequest;
import com.Handoff.backend.model.Category;
import com.Handoff.backend.model.Condition;
import com.Handoff.backend.model.Conversation;
import com.Handoff.backend.model.Listing;
import com.Handoff.backend.model.Profile;
import com.Handoff.backend.model.Student;
import com.Handoff.backend.repository.ConversationRepository;
import com.Handoff.backend.repository.ListingRepository;
import com.Handoff.backend.repository.MessageRepository;
import com.Handoff.backend.repository.ProfileRepository;
import com.Handoff.backend.repository.StudentRepository;
import com.Handoff.backend.support.FakeSupabaseAuthClient;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class NotificationControllerTest {
    private static final String VIEW_LOGIN = "You must be logged in to view messages";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private StudentRepository studentRepository;
    @Autowired
    private ProfileRepository profileRepository;
    @Autowired
    private ListingRepository listingRepository;
    @Autowired
    private ConversationRepository conversationRepository;
    @Autowired
    private MessageRepository messageRepository;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private FakeSupabaseAuthClient supabase;

    private final Map<String, Cookie> sessions = new HashMap<>();

    @BeforeEach
    @AfterEach
    void cleanDatabase() {
        sessions.clear();
        messageRepository.deleteAll();
        conversationRepository.deleteAll();
        listingRepository.deleteAll();
        profileRepository.deleteAll();
        studentRepository.deleteAll();
        supabase.reset();
    }

    private Student student(String name, String email) throws Exception {
        String signupBody = objectMapper.writeValueAsString(new SignupRequest("Jane Doe", email, "Password123!"));
        mockMvc.perform(post("/auth/signup").contentType("application/json").content(signupBody))
                .andExpect(status().isCreated());
        String pin = studentRepository.findByEmail(email).orElseThrow().getVerificationPin();
        VerificationRequest verifyBody = new VerificationRequest(email, pin, "test-device");
        mockMvc.perform(post("/auth/verify-pin").contentType("application/json")
                .content(objectMapper.writeValueAsString(verifyBody))).andExpect(status().isOk());
        MvcResult loginResult = mockMvc
                .perform(post("/auth/login").contentType("application/json").content(
                        objectMapper.writeValueAsString(new LoginRequest(email, "Password123!", "test-device"))))
                .andExpect(status().isOk()).andReturn();
        sessions.put(email, loginResult.getResponse().getCookie(AuthCookies.ACCESS));
        Student student = studentRepository.findByEmail(email).orElseThrow();
        student.setStudentName(name);
        studentRepository.save(student);
        profileRepository.save(new Profile(student, name, "CS", null, "tulane.edu"));
        return student;
    }

    private Conversation conversation(Student seller, Student buyer) {
        Listing listing = listingRepository.save(
                new Listing("Desk Lamp", "Works great", BigDecimal.TEN, Condition.GOOD, Category.FURNITURE, seller));
        return conversationRepository.save(new Conversation(listing, buyer));
    }

    private String body(String content) {
        return objectMapper.writeValueAsString(new SendMessageRequest(content));
    }

    private void send(Conversation conversation, String email, String content) throws Exception {
        mockMvc.perform(post("/api/conversations/{id}/messages", conversation.getId()).cookie(sessions.get(email))
                .contentType("application/json").content(body(content))).andExpect(status().isCreated());
    }

    @Test
    void stream_notLoggedIn_returns401() throws Exception {
        mockMvc.perform(get("/api/notifications/stream")).andExpect(status().isUnauthorized());
    }

    @Test
    void stream_loggedIn_startsEventStream() throws Exception {
        student("Sam Seller", "seller@tulane.edu");

        MvcResult result = mockMvc.perform(get("/api/notifications/stream").cookie(sessions.get("seller@tulane.edu")))
                .andExpect(status().isOk()).andExpect(request().asyncStarted()).andReturn();

        assertThat(result.getResponse().getContentType()).startsWith("text/event-stream");
        assertThat(result.getResponse().getContentAsString()).contains(":connected");
    }

    @Test
    void stream_deliversNewMessageToRecipientOnly() throws Exception {
        Student seller = student("Sam Seller", "seller@tulane.edu");
        Student buyer = student("Bea Buyer", "buyer@tulane.edu");
        Conversation conversation = conversation(seller, buyer);

        MvcResult sellerStream = mockMvc
                .perform(get("/api/notifications/stream").cookie(sessions.get("seller@tulane.edu")))
                .andExpect(request().asyncStarted()).andReturn();
        MvcResult buyerStream = mockMvc
                .perform(get("/api/notifications/stream").cookie(sessions.get("buyer@tulane.edu")))
                .andExpect(request().asyncStarted()).andReturn();

        send(conversation, "buyer@tulane.edu", "Is it still available?");

        String sellerContent = sellerStream.getResponse().getContentAsString();
        assertThat(sellerContent).contains("event:new-message");
        assertThat(sellerContent).contains("\"conversationId\":" + conversation.getId());
        assertThat(sellerContent).contains("\"senderName\":\"Bea Buyer\"");
        assertThat(sellerContent).contains("\"itemName\":\"Desk Lamp\"");
        assertThat(sellerContent).contains("\"preview\":\"Is it still available?\"");

        assertThat(buyerStream.getResponse().getContentAsString()).doesNotContain("new-message");
    }

    @Test
    void stream_doesNotDeliverToOutsider() throws Exception {
        Student seller = student("Sam Seller", "seller@tulane.edu");
        Student buyer = student("Bea Buyer", "buyer@tulane.edu");
        student("Other", "other@tulane.edu");
        Conversation conversation = conversation(seller, buyer);

        MvcResult outsiderStream = mockMvc
                .perform(get("/api/notifications/stream").cookie(sessions.get("other@tulane.edu")))
                .andExpect(request().asyncStarted()).andReturn();

        send(conversation, "buyer@tulane.edu", "Is it still available?");

        assertThat(outsiderStream.getResponse().getContentAsString()).doesNotContain("new-message");
    }

    @Test
    void unreadCount_notLoggedIn_returns401WithMessage() throws Exception {
        mockMvc.perform(get("/api/conversations/unread-count")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value(VIEW_LOGIN));
    }

    @Test
    void unreadCount_countsOtherPartysMessagesUntilRead() throws Exception {
        Student seller = student("Sam Seller", "seller@tulane.edu");
        Student buyer = student("Bea Buyer", "buyer@tulane.edu");
        Conversation conversation = conversation(seller, buyer);

        send(conversation, "buyer@tulane.edu", "First");
        send(conversation, "buyer@tulane.edu", "Second");

        mockMvc.perform(get("/api/conversations/unread-count").cookie(sessions.get("seller@tulane.edu")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.count").value(2));
        mockMvc.perform(get("/api/conversations/unread-count").cookie(sessions.get("buyer@tulane.edu")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.count").value(0));

        mockMvc.perform(
                post("/api/conversations/{id}/read", conversation.getId()).cookie(sessions.get("seller@tulane.edu")))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/conversations/unread-count").cookie(sessions.get("seller@tulane.edu")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.count").value(0));

        send(conversation, "buyer@tulane.edu", "Third");

        mockMvc.perform(get("/api/conversations/unread-count").cookie(sessions.get("seller@tulane.edu")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.count").value(1));
    }

    @Test
    void markRead_asOutsider_returns403() throws Exception {
        Student seller = student("Sam Seller", "seller@tulane.edu");
        Student buyer = student("Bea Buyer", "buyer@tulane.edu");
        student("Other", "other@tulane.edu");
        Conversation conversation = conversation(seller, buyer);

        mockMvc.perform(
                post("/api/conversations/{id}/read", conversation.getId()).cookie(sessions.get("other@tulane.edu")))
                .andExpect(status().isForbidden());
    }

    @Test
    void markRead_unknownConversation_returns404() throws Exception {
        student("Bea Buyer", "buyer@tulane.edu");

        mockMvc.perform(post("/api/conversations/999999/read").cookie(sessions.get("buyer@tulane.edu")))
                .andExpect(status().isNotFound());
    }

    @Test
    void markRead_notLoggedIn_returns401() throws Exception {
        mockMvc.perform(post("/api/conversations/1/read")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value(VIEW_LOGIN));
    }

    @Test
    void markRead_emptyConversation_returns204() throws Exception {
        Student seller = student("Sam Seller", "seller@tulane.edu");
        Student buyer = student("Bea Buyer", "buyer@tulane.edu");
        Conversation conversation = conversation(seller, buyer);

        mockMvc.perform(
                post("/api/conversations/{id}/read", conversation.getId()).cookie(sessions.get("seller@tulane.edu")))
                .andExpect(status().isNoContent());
    }
}
