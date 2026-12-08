package com.Handoff.backend.service;

import com.Handoff.backend.dto.MessageNotification;
import com.Handoff.backend.model.Conversation;
import com.Handoff.backend.model.Message;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Manages live SSE subscriptions per student and pushes new-message notifications and keep-alive heartbeats.
 */
@Component
public class MessageNotificationHub {
    static final long EMITTER_TIMEOUT_MS = 30 * 60 * 1000L;
    static final String EVENT_NAME = "new-message";

    private final Map<Long, Set<SseEmitter>> emitters = new ConcurrentHashMap<>();

    public SseEmitter subscribe(Long studentId) {
        SseEmitter emitter = newEmitter();
        emitters.compute(studentId, (id, existing) -> {
            Set<SseEmitter> target = existing != null ? existing : ConcurrentHashMap.newKeySet();
            target.add(emitter);
            return target;
        });
        emitter.onCompletion(() -> remove(studentId, emitter));
        emitter.onTimeout(() -> remove(studentId, emitter));
        emitter.onError(error -> remove(studentId, emitter));
        send(studentId, emitter, SseEmitter.event().comment("connected"));
        return emitter;
    }

    SseEmitter newEmitter() {
        return new SseEmitter(EMITTER_TIMEOUT_MS);
    }

    public void messageSent(Message message) {
        Conversation conversation = message.getConversation();
        Long senderId = message.getSender().getId();
        Long buyerId = conversation.getBuyer().getId();
        Long sellerId = conversation.getListing().getSeller().getId();
        Long recipientId = Objects.equals(senderId, buyerId) ? sellerId : buyerId;

        Set<SseEmitter> recipientEmitters = emitters.get(recipientId);
        if (recipientEmitters == null || recipientEmitters.isEmpty()) {
            return;
        }
        MessageNotification payload = MessageNotification.from(message);
        for (SseEmitter emitter : List.copyOf(recipientEmitters)) {
            send(recipientId, emitter, SseEmitter.event().name(EVENT_NAME).data(payload, MediaType.APPLICATION_JSON));
        }
    }

    @Scheduled(fixedRate = 25000)
    public void heartbeat() {
        for (Map.Entry<Long, Set<SseEmitter>> entry : emitters.entrySet()) {
            for (SseEmitter emitter : List.copyOf(entry.getValue())) {
                send(entry.getKey(), emitter, SseEmitter.event().comment("ping"));
            }
        }
    }

    int subscriberCount(Long studentId) {
        Set<SseEmitter> studentEmitters = emitters.get(studentId);
        return studentEmitters == null ? 0 : studentEmitters.size();
    }

    private void send(Long studentId, SseEmitter emitter, SseEmitter.SseEventBuilder event) {
        try {
            emitter.send(event);
        } catch (IOException | IllegalStateException ex) {
            remove(studentId, emitter);
        }
    }

    private void remove(Long studentId, SseEmitter emitter) {
        emitters.computeIfPresent(studentId, (id, set) -> {
            set.remove(emitter);
            return set.isEmpty() ? null : set;
        });
    }
}
