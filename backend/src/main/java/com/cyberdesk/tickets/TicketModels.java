package com.cyberdesk.tickets;

import java.time.Instant;
import java.util.List;
import jakarta.validation.constraints.*;

public final class TicketModels {
    private TicketModels() {}
    public record Event(String id, Instant at, String actorId, String actor, String action, String detail) {}
    public record Ticket(String id, String title, String description, String kind, String category,
                         String priority, String status, String assigneeId, String requester,
                         String requesterEmail, String asset, String evidence, Instant createdAt,
                         Instant updatedAt, Instant dueAt, Instant resolvedAt, String channel, Instant receivedAt,
                         String officialTicket, String nextAction, Instant firstActionAt, long version, List<Event> events) {
        public Ticket withEvents(List<Event> events) {
            return new Ticket(id, title, description, kind, category, priority, status, assigneeId, requester,
                    requesterEmail, asset, evidence, createdAt, updatedAt, dueAt, resolvedAt,
                    channel, receivedAt, officialTicket, nextAction, firstActionAt, version, events);
        }
    }
    public record Draft(@NotBlank @Size(min=6, max=140) String title, @NotBlank @Size(min=12, max=5000) String description,
                        @NotBlank String kind, @NotBlank String category, @NotBlank String priority,
                        @NotNull @Size(max=36) String assigneeId, @NotBlank @Size(min=2, max=100) String requester,
                        @NotNull @Email @Size(max=254) String requesterEmail,
                        @NotNull @Size(max=200) String asset, @NotNull @Size(max=2000) String evidence,
                        @NotBlank String channel, @NotNull Instant receivedAt,
                        @NotNull @Size(max=40) String officialTicket, @NotNull @Size(max=300) String nextAction) {}
    public record Update(@NotBlank String status, @NotBlank String priority, @NotNull @Size(max=36) String assigneeId,
                         @NotNull @Size(max=40) String officialTicket, @NotNull @Size(max=300) String nextAction,
                         @NotNull @Size(max=40) String firstActionAt, @NotNull @Size(max=3000) String note, @NotNull @Min(1) Long version) {}
}
