package com.Handoff.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.Handoff.backend.model.Category;
import com.Handoff.backend.model.Condition;
import com.Handoff.backend.model.Conversation;
import com.Handoff.backend.model.Listing;
import com.Handoff.backend.model.Student;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;

@DataJpaTest
class ConversationRepositoryTest {
    @Autowired
    private ConversationRepository conversationRepository;
    @Autowired
    private ListingRepository listingRepository;
    @Autowired
    private StudentRepository studentRepository;

    @Test
    void findByListingAndBuyer_returnsSavedConversation() {
        Student seller = studentRepository.save(new Student("Seller", "seller@tulane.edu", "hash", null, null));
        Student buyer = studentRepository.save(new Student("Buyer", "buyer@tulane.edu", "hash", null, null));
        Listing listing = listingRepository
                .save(new Listing("Lamp", "Works", BigDecimal.TEN, Condition.GOOD, Category.FURNITURE, seller));
        Conversation saved = conversationRepository.saveAndFlush(new Conversation(listing, buyer));

        assertThat(conversationRepository.findByListing_IdAndBuyer_Id(listing.getId(), buyer.getId())).contains(saved);
        assertThat(saved.getCreatedAt()).isNotNull();
    }

    @Test
    void secondConversationForSameListingAndBuyer_isRejected() {
        Student seller = studentRepository.save(new Student("Seller", "seller2@tulane.edu", "hash", null, null));
        Student buyer = studentRepository.save(new Student("Buyer", "buyer2@tulane.edu", "hash", null, null));
        Listing listing = listingRepository
                .save(new Listing("Lamp", "Works", BigDecimal.TEN, Condition.GOOD, Category.FURNITURE, seller));
        conversationRepository.saveAndFlush(new Conversation(listing, buyer));

        assertThatThrownBy(() -> conversationRepository.saveAndFlush(new Conversation(listing, buyer)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private Student student(String name, String email) {
        return studentRepository.save(new Student(name, email, "hash", null, null));
    }

    private Listing listing(String itemName, Student seller) {
        return listingRepository
                .save(new Listing(itemName, "Works", BigDecimal.TEN, Condition.GOOD, Category.FURNITURE, seller));
    }

    @Test
    void findAllForStudent_returnsBuyerAndSellerSides_only() {
        Student seller = student("Seller", "seller3@tulane.edu");
        Student buyer = student("Buyer", "buyer3@tulane.edu");
        Student other = student("Other", "other3@tulane.edu");
        Student nobody = student("Nobody", "nobody3@tulane.edu");
        Listing sellersLamp = listing("Lamp", seller);
        Listing buyersDesk = listing("Desk", buyer);
        Conversation buyerAsks = conversationRepository.saveAndFlush(new Conversation(sellersLamp, buyer));
        Conversation otherAsks = conversationRepository.saveAndFlush(new Conversation(buyersDesk, other));

        assertThat(conversationRepository.findAllForStudent(buyer.getId())).containsExactlyInAnyOrder(buyerAsks,
                otherAsks);
        assertThat(conversationRepository.findAllForStudent(seller.getId())).containsExactly(buyerAsks);
        assertThat(conversationRepository.findAllForStudent(other.getId())).containsExactly(otherAsks);
        assertThat(conversationRepository.findAllForStudent(nobody.getId())).isEmpty();
    }

    @Test
    void findWithParticipantsById_returnsConversationWithListingAndBuyer() {
        Student seller = student("Seller", "seller4@tulane.edu");
        Student buyer = student("Buyer", "buyer4@tulane.edu");
        Conversation saved = conversationRepository.saveAndFlush(new Conversation(listing("Lamp", seller), buyer));

        var found = conversationRepository.findWithParticipantsById(saved.getId());
        assertThat(found).isPresent();
        assertThat(found.get().getListing().getSeller().getId()).isEqualTo(seller.getId());
        assertThat(found.get().getBuyer().getId()).isEqualTo(buyer.getId());
        assertThat(conversationRepository.findWithParticipantsById(999999L)).isEmpty();
    }

    @Test
    void advanceBuyerReadMarker_setsNullMarker() {
        Student seller = student("Seller", "seller5@tulane.edu");
        Student buyer = student("Buyer", "buyer5@tulane.edu");
        Conversation conversation = conversationRepository
                .saveAndFlush(new Conversation(listing("Lamp", seller), buyer));

        assertThat(conversationRepository.advanceBuyerReadMarker(conversation.getId(), 10L)).isEqualTo(1);

        Conversation reloaded = conversationRepository.findById(conversation.getId()).orElseThrow();
        assertThat(reloaded.getBuyerLastReadMessageId()).isEqualTo(10L);
        assertThat(reloaded.getSellerLastReadMessageId()).isNull();
    }

    @Test
    void advanceBuyerReadMarker_neverMovesBackwards() {
        Student seller = student("Seller", "seller6@tulane.edu");
        Student buyer = student("Buyer", "buyer6@tulane.edu");
        Conversation conversation = conversationRepository
                .saveAndFlush(new Conversation(listing("Lamp", seller), buyer));

        assertThat(conversationRepository.advanceBuyerReadMarker(conversation.getId(), 10L)).isEqualTo(1);
        assertThat(conversationRepository.advanceBuyerReadMarker(conversation.getId(), 4L)).isZero();
        assertThat(conversationRepository.findById(conversation.getId()).orElseThrow().getBuyerLastReadMessageId())
                .isEqualTo(10L);

        assertThat(conversationRepository.advanceBuyerReadMarker(conversation.getId(), 12L)).isEqualTo(1);
        assertThat(conversationRepository.findById(conversation.getId()).orElseThrow().getBuyerLastReadMessageId())
                .isEqualTo(12L);
    }

    @Test
    void advanceSellerReadMarker_setsOnlyTheSellerColumn() {
        Student seller = student("Seller", "seller7@tulane.edu");
        Student buyer = student("Buyer", "buyer7@tulane.edu");
        Conversation conversation = conversationRepository
                .saveAndFlush(new Conversation(listing("Lamp", seller), buyer));

        assertThat(conversationRepository.advanceSellerReadMarker(conversation.getId(), 7L)).isEqualTo(1);

        Conversation reloaded = conversationRepository.findById(conversation.getId()).orElseThrow();
        assertThat(reloaded.getSellerLastReadMessageId()).isEqualTo(7L);
        assertThat(reloaded.getBuyerLastReadMessageId()).isNull();
    }

    @Test
    void advanceMarkers_doNotOverwriteEachOther() {
        Student seller = student("Seller", "seller8@tulane.edu");
        Student buyer = student("Buyer", "buyer8@tulane.edu");
        Conversation saved = conversationRepository.saveAndFlush(new Conversation(listing("Lamp", seller), buyer));
        Conversation loaded = conversationRepository.findById(saved.getId()).orElseThrow();

        conversationRepository.advanceSellerReadMarker(loaded.getId(), 5L);
        conversationRepository.advanceBuyerReadMarker(loaded.getId(), 6L);

        Conversation reloaded = conversationRepository.findById(loaded.getId()).orElseThrow();
        assertThat(reloaded.getSellerLastReadMessageId()).isEqualTo(5L);
        assertThat(reloaded.getBuyerLastReadMessageId()).isEqualTo(6L);
    }

    @Test
    void advanceBuyerReadMarker_onlyTouchesThatConversation() {
        Student seller = student("Seller", "seller9@tulane.edu");
        Student buyer = student("Buyer", "buyer9@tulane.edu");
        Conversation first = conversationRepository.saveAndFlush(new Conversation(listing("Lamp", seller), buyer));
        Conversation second = conversationRepository.saveAndFlush(new Conversation(listing("Desk", seller), buyer));

        conversationRepository.advanceBuyerReadMarker(first.getId(), 10L);

        Conversation reloadedSecond = conversationRepository.findById(second.getId()).orElseThrow();
        assertThat(reloadedSecond.getBuyerLastReadMessageId()).isNull();
        assertThat(reloadedSecond.getSellerLastReadMessageId()).isNull();
    }
}
