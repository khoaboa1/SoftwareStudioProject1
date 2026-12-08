package com.Handoff.backend.controller;

import com.Handoff.backend.dto.ErrorResponse;
import com.Handoff.backend.dto.UnreadCountResponse;
import com.Handoff.backend.model.Student;
import com.Handoff.backend.service.ConversationAccessDeniedException;
import com.Handoff.backend.service.ConversationNotFoundException;
import com.Handoff.backend.service.MessageNotificationHub;
import com.Handoff.backend.service.MessageService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
public class NotificationController {
    private final MessageNotificationHub hub;
    private final MessageService messageService;
    private final CurrentStudentResolver currentStudentResolver;

    public NotificationController(MessageNotificationHub hub, MessageService messageService,
            CurrentStudentResolver currentStudentResolver) {
        this.hub = hub;
        this.messageService = messageService;
        this.currentStudentResolver = currentStudentResolver;
    }

    @GetMapping(path = "/api/notifications/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> stream(HttpServletRequest request) {
        Optional<Student> student = currentStudentResolver.find(request);
        if (student.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(hub.subscribe(student.get().getId()));
    }

    @GetMapping("/api/conversations/unread-count")
    public UnreadCountResponse unreadCount(HttpServletRequest request) {
        Student student = currentStudentResolver.require(request, "You must be logged in to view messages");
        return new UnreadCountResponse(messageService.unreadCount(student));
    }

    @PostMapping("/api/conversations/{conversationId}/read")
    public ResponseEntity<Void> markRead(@PathVariable Long conversationId, HttpServletRequest request) {
        Student student = currentStudentResolver.require(request, "You must be logged in to view messages");
        messageService.markRead(conversationId, student);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(ConversationNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleConversationNotFound(ConversationNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ErrorResponse(ex.getMessage()));
    }

    @ExceptionHandler(ConversationAccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleConversationAccessDenied(ConversationAccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new ErrorResponse(ex.getMessage()));
    }
}
