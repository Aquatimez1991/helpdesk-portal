package com.cyberdesk.ai;

import com.cyberdesk.security.SessionUserFilter;
import com.cyberdesk.tickets.TicketSearch;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import static com.cyberdesk.ai.TicketAiService.*;

@RestController
@RequestMapping("/api")
public class AiController {
    private final TicketAiService service;
    public AiController(TicketAiService service) { this.service = service; }
    @GetMapping("/ai/status") Status status() { return service.status(); }
    @PostMapping("/ai/suggestion") Suggestion suggest(@Valid @RequestBody SuggestionRequest body) { return service.suggest(body); }
    @PostMapping("/ai/critical-check") CriticalCheck criticalCheck(@Valid @RequestBody SuggestionRequest body) { return service.criticalCheck(body); }
    @PostMapping("/ai/match") Match match(@Valid @RequestBody TicketSearch.Question body, HttpServletRequest request) { return service.match(body, SessionUserFilter.current(request)); }
    @GetMapping("/tickets/{id}/summary") Summary summary(@PathVariable String id) { return service.summary(id); }
    @PostMapping("/tickets/{id}/summary") Summary summarize(@PathVariable String id, HttpServletRequest request) {
        return service.summarize(id, SessionUserFilter.current(request));
    }
    @PostMapping("/tickets/{id}/note-draft") NoteDraft draft(@PathVariable String id, @Valid @RequestBody DraftRequest body) { return service.draft(id, body); }
}
