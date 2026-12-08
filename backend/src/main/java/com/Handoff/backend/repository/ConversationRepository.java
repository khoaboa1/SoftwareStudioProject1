package com.Handoff.backend.repository;

import com.Handoff.backend.model.Conversation;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface ConversationRepository extends JpaRepository<Conversation, Long> {
    Optional<Conversation> findByListing_IdAndBuyer_Id(Long listingId, Long buyerId);

    @Query("select c from Conversation c join fetch c.listing l join fetch l.seller join fetch c.buyer "
            + "where c.buyer.id = :studentId or l.seller.id = :studentId order by c.createdAt desc, c.id desc")
    List<Conversation> findAllForStudent(@Param("studentId") Long studentId);

    @Query("select c from Conversation c join fetch c.listing l join fetch l.seller join fetch c.buyer where c.id = :id")
    Optional<Conversation> findWithParticipantsById(@Param("id") Long id);

    /** Moves the buyer's last-read marker forward in one statement, so it never overwrites the seller's marker. */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Conversation c set c.buyerLastReadMessageId = :messageId where c.id = :id "
            + "and (c.buyerLastReadMessageId is null or c.buyerLastReadMessageId < :messageId)")
    int advanceBuyerReadMarker(@Param("id") Long id, @Param("messageId") Long messageId);

    /** Moves the seller's last-read marker forward in one statement, so it never overwrites the buyer's marker. */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Conversation c set c.sellerLastReadMessageId = :messageId where c.id = :id "
            + "and (c.sellerLastReadMessageId is null or c.sellerLastReadMessageId < :messageId)")
    int advanceSellerReadMarker(@Param("id") Long id, @Param("messageId") Long messageId);
}
