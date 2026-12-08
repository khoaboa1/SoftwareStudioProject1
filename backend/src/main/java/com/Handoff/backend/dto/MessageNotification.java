package com.Handoff.backend.dto;

import com.Handoff.backend.model.Conversation;
import com.Handoff.backend.model.Message;
import com.Handoff.backend.model.Student;

/**
 * SSE payload pushed to a recipient when a new message is saved.
 */
public record MessageNotification(Long conversationId, Long messageId, Long senderId, String senderName,
        String itemName, String preview) {

    static final int PREVIEW_LENGTH = 120;

    public static MessageNotification from(Message message) {
        Conversation conversation = message.getConversation();
        Student sender = message.getSender();
        return new MessageNotification(conversation.getId(), message.getId(), sender.getId(), sender.getStudentName(),
                conversation.getListing().getItemName(), truncatePreview(message.getContent()));
    }

    private static String truncatePreview(String content) {
        if (content == null || content.length() <= PREVIEW_LENGTH) {
            return content;
        }
        return content.substring(0, PREVIEW_LENGTH - 1) + "…";
    }
}
