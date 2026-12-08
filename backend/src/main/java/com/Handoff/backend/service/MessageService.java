package com.Handoff.backend.service;

import com.Handoff.backend.model.Conversation;
import com.Handoff.backend.model.Message;
import com.Handoff.backend.model.Student;
import com.Handoff.backend.repository.ConversationRepository;
import com.Handoff.backend.repository.MessageRepository;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class MessageService {
    static final int MAX_CONTENT_LENGTH = 2000;

    private final ConversationService conversationService;
    private final MessageRepository messageRepository;
    private final ConversationRepository conversationRepository;
    private final MessageNotificationHub notificationHub;

    public MessageService(ConversationService conversationService, MessageRepository messageRepository,
            ConversationRepository conversationRepository, MessageNotificationHub notificationHub) {
        this.conversationService = conversationService;
        this.messageRepository = messageRepository;
        this.conversationRepository = conversationRepository;
        this.notificationHub = notificationHub;
    }

    public Message send(Long conversationId, Student sender, String content) {
        Conversation conversation = conversationService.getForParticipant(conversationId, sender);
        String trimmed = content == null ? "" : content.strip();
        if (trimmed.isEmpty()) {
            throw new InvalidMessageException("Message content is required");
        }
        if (trimmed.length() > MAX_CONTENT_LENGTH) {
            throw new InvalidMessageException("Message content must be at most " + MAX_CONTENT_LENGTH + " characters");
        }
        Message saved = messageRepository.save(new Message(conversation, sender, trimmed));
        notificationHub.messageSent(saved);
        return saved;
    }

    /** Newest message per conversation id, for the inbox's last-message preview. */
    public Map<Long, Message> latestByConversation(Collection<Conversation> conversations) {
        if (conversations.isEmpty()) {
            return Map.of();
        }
        List<Long> ids = conversations.stream().map(Conversation::getId).toList();
        return messageRepository.findLatestForConversations(ids).stream()
                .collect(Collectors.toMap(message -> message.getConversation().getId(), Function.identity()));
    }

    /** Messages oldest first; when {@code afterId} is given, only those with a larger id (the polling cursor). */
    public List<Message> history(Long conversationId, Student student, Long afterId) {
        conversationService.getForParticipant(conversationId, student);
        if (afterId != null) {
            return messageRepository.findByConversation_IdAfterOrdered(conversationId, afterId);
        }
        return messageRepository.findByConversation_IdOrderByCreatedAtAscIdAsc(conversationId);
    }

    /** Returns the number of unread messages sent by other participants across all conversations. */
    public long unreadCount(Student student) {
        return messageRepository.countUnreadFor(student.getId());
    }

    /** Advances the participant's read marker to the conversation's newest message, if any. */
    public void markRead(Long conversationId, Student student) {
        Conversation conversation = conversationService.getForParticipant(conversationId, student);
        Long latest = messageRepository.findLatestIdInConversation(conversation.getId());
        if (latest == null) {
            return;
        }
        if (Objects.equals(student.getId(), conversation.getBuyer().getId())) {
            conversationRepository.advanceBuyerReadMarker(conversation.getId(), latest);
        } else {
            conversationRepository.advanceSellerReadMarker(conversation.getId(), latest);
        }
    }
}
