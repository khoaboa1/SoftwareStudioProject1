package com.Handoff.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import com.Handoff.backend.model.Category;
import com.Handoff.backend.model.Condition;
import com.Handoff.backend.model.Conversation;
import com.Handoff.backend.model.Listing;
import com.Handoff.backend.model.Message;
import com.Handoff.backend.model.Student;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

class MessageNotificationHubTest {
    static class RecordingEmitter extends SseEmitter {
        List<String> sent = new ArrayList<>();
        boolean fail;
        Runnable completion;
        Runnable timeout;
        Consumer<Throwable> error;

        @Override
        public void send(SseEventBuilder builder) throws IOException {
            if (fail) {
                throw new IOException("closed");
            }
            sent.add(builder.build().stream().map(d -> String.valueOf(d.getData())).collect(Collectors.joining()));
        }

        @Override
        public void onCompletion(Runnable callback) {
            this.completion = callback;
            super.onCompletion(callback);
        }

        @Override
        public void onTimeout(Runnable callback) {
            this.timeout = callback;
            super.onTimeout(callback);
        }

        @Override
        public void onError(Consumer<Throwable> callback) {
            this.error = callback;
            super.onError(callback);
        }
    }

    private Student seller;
    private Student buyer;
    private Conversation conversation;
    private Message buyerMessage;
    private List<RecordingEmitter> created;
    private MessageNotificationHub hub;

    @BeforeEach
    void setUp() {
        seller = new Student("Sam Seller", "seller@tulane.edu", "hash", null, null);
        seller.setId(1L);
        buyer = new Student("Bea Buyer", "buyer@tulane.edu", "hash", null, null);
        buyer.setId(2L);
        Listing listing = new Listing("Desk Lamp", "Works", BigDecimal.TEN, Condition.GOOD, Category.FURNITURE, seller);
        conversation = new Conversation(listing, buyer);
        conversation.setId(5L);
        buyerMessage = new Message(conversation, buyer, "Still available?");
        buyerMessage.setId(9L);

        created = new ArrayList<>();
        hub = new MessageNotificationHub() {
            @Override
            SseEmitter newEmitter() {
                RecordingEmitter e = new RecordingEmitter();
                created.add(e);
                return e;
            }
        };
    }

    @Test
    void subscribe_sendsConnectedComment() {
        hub.subscribe(2L);

        assertThat(created).hasSize(1);
        assertThat(created.get(0).sent).hasSize(1);
        assertThat(created.get(0).sent.get(0)).contains("connected");
        assertThat(hub.subscriberCount(2L)).isEqualTo(1);
    }

    @Test
    void messageSent_fromBuyer_reachesSellerOnly() {
        hub.subscribe(1L);
        hub.subscribe(2L);

        hub.messageSent(buyerMessage);

        assertThat(created.get(0).sent).hasSize(2);
        assertThat(created.get(0).sent.get(1)).contains("event:new-message").contains("conversationId=5");
        assertThat(created.get(1).sent).hasSize(1);
        assertThat(created.get(1).sent.get(0)).contains("connected");
    }

    @Test
    void messageSent_fromSeller_reachesBuyer() {
        hub.subscribe(1L);
        hub.subscribe(2L);
        Message sellerMessage = new Message(conversation, seller, "Yes it is!");
        sellerMessage.setId(10L);

        hub.messageSent(sellerMessage);

        assertThat(created.get(1).sent).hasSize(2);
        assertThat(created.get(1).sent.get(1)).contains("event:new-message").contains("conversationId=5");
        assertThat(created.get(0).sent).hasSize(1);
        assertThat(created.get(0).sent.get(0)).contains("connected");
    }

    @Test
    void messageSent_reachesEveryTabOfTheRecipient() {
        hub.subscribe(1L);
        hub.subscribe(1L);

        hub.messageSent(buyerMessage);

        assertThat(created.get(0).sent).hasSize(2);
        assertThat(created.get(0).sent.get(1)).contains("event:new-message").contains("conversationId=5");
        assertThat(created.get(1).sent).hasSize(2);
        assertThat(created.get(1).sent.get(1)).contains("event:new-message").contains("conversationId=5");
    }

    @Test
    void messageSent_noSubscribers_doesNothing() {
        assertThatCode(() -> hub.messageSent(buyerMessage)).doesNotThrowAnyException();
    }

    @Test
    void heartbeat_pingsEverySubscriber() {
        hub.subscribe(1L);
        hub.subscribe(2L);

        hub.heartbeat();

        assertThat(created.get(0).sent).hasSize(2);
        assertThat(created.get(0).sent.get(created.get(0).sent.size() - 1)).contains("ping");
        assertThat(created.get(1).sent).hasSize(2);
        assertThat(created.get(1).sent.get(created.get(1).sent.size() - 1)).contains("ping");
    }

    @Test
    void failedSend_removesEmitter() {
        hub.subscribe(1L);
        created.get(0).fail = true;

        hub.messageSent(buyerMessage);

        assertThat(hub.subscriberCount(1L)).isEqualTo(0);
        assertThatCode(() -> hub.heartbeat()).doesNotThrowAnyException();
    }

    @Test
    void completionTimeoutAndErrorCallbacks_removeEmitter() {
        hub.subscribe(1L);
        hub.subscribe(1L);
        hub.subscribe(1L);
        assertThat(hub.subscriberCount(1L)).isEqualTo(3);

        created.get(0).completion.run();
        created.get(1).timeout.run();
        created.get(2).error.accept(new IOException());

        assertThat(hub.subscriberCount(1L)).isEqualTo(0);
    }

    @Test
    void newEmitter_hasThirtyMinuteTimeout() {
        assertThat(new MessageNotificationHub().newEmitter().getTimeout()).isEqualTo(30 * 60 * 1000L);
    }
}
