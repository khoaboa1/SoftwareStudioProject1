package com.Handoff.backend.dto;

/** Body of {@code PATCH /api/listings/{id}/status}: ACTIVE, PENDING or SOLD. */
public record UpdateListingStatusRequest(String status) {
}
