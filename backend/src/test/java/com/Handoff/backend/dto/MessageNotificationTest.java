package com.Handoff.backend.dto;

import static org.assertj.core.api.Assertions.assertThat;

import com.Handoff.backend.model.Category;
import com.Handoff.backend.model.Condition;
import com.Handoff.backend.model.Conversation;
import com.Handoff.backend.model.Listing;
import com.Handoff.backend.model.Message;
import com.Handoff.backend.model.Student;
import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class MessageNotificationTest {
    private Student buyer;
    private Conversation conversation;

    @BeforeEach
    void setUp() {
        Student seller = new Student("Sam Seller", "seller@tulane.edu", "hash", null, null);
        seller.setId(1L);
        buyer = new Student("Bea Buyer", "buyer@tulane.edu", "hash", null, null);
        buyer.setId(2L);
        Listing listing = new Listing("Desk Lamp", "Works", BigDecimal.TEN, Condition.GOOD, Category.FURNITURE, seller);
        conversation = new Conversation(listing, buyer);
        conversation.setId(5L);
    }

    private Message buyerMessage(String content) {
        Message message = new Message(conversation, buyer, content);
        message.setId(9L);
        return message;
    }

    @Test
    void from_copiesIdsNamesAndItem() {
        MessageNotification notification = MessageNotification.from(buyerMessage("Still available?"));

        assertThat(notification.conversationId()).isEqualTo(5L);
        assertThat(notification.messageId()).isEqualTo(9L);
        assertThat(notification.senderId()).isEqualTo(2L);
        assertThat(notification.senderName()).isEqualTo("Bea Buyer");
        assertThat(notification.itemName()).isEqualTo("Desk Lamp");
    }

    @Test
    void from_shortContent_isKeptWhole() {
        String content = "a".repeat(120);

        MessageNotification notification = MessageNotification.from(buyerMessage(content));

        assertThat(notification.preview()).isEqualTo(content);
    }

    @Test
    void from_longContent_isCutTo120WithEllipsis() {
        MessageNotification notification = MessageNotification.from(buyerMessage("a".repeat(121)));

        assertThat(notification.preview()).isEqualTo("a".repeat(119) + "…").hasSize(120);
    }
}
