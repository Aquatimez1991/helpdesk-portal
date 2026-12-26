package com.cyberdesk.tickets;

import com.cyberdesk.security.SessionUserFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import static com.cyberdesk.tickets.TicketModels.*;

@RestController
@RequestMapping("/api")
public class TicketController {
    private final TicketService service;
    private final TicketSearch search;
    public TicketController(TicketService service, TicketSearch search) { this.service = service; this.search = search; }
    @GetMapping("/workspace") Object workspace() { return service.workspace(); }
    @GetMapping("/tickets/{id}") Ticket get(@PathVariable String id) { return service.get(id); }
    @PostMapping("/tickets") @ResponseStatus(HttpStatus.CREATED)
    Ticket create(@Valid @RequestBody Draft body, HttpServletRequest req) { return service.create(body, SessionUserFilter.current(req)); }
    @PatchMapping("/tickets/{id}") Ticket update(@PathVariable String id, @Valid @RequestBody Update body, HttpServletRequest req) {
        return service.update(id, body, SessionUserFilter.current(req));
    }
    @GetMapping("/tickets") Object list(@RequestParam(defaultValue="") String q, @RequestParam(defaultValue="") String kind,
            @RequestParam(defaultValue="") String priority, @RequestParam(defaultValue="") String status,
            @RequestParam(defaultValue="") String scope, @RequestParam(defaultValue="false") boolean mine,
            @RequestParam(defaultValue="recent") String sort, @RequestParam(defaultValue="1") int page,
            @RequestParam(defaultValue="25") int limit, HttpServletRequest req) {
        return service.list(q, kind, priority, status, scope, mine, sort, page, limit, SessionUserFilter.current(req).id());
    }
    /** POST para que la pregunta no quede en direcciones, historiales ni registros de acceso. No modifica nada. */
    @PostMapping("/search") TicketSearch.Result search(@Valid @RequestBody TicketSearch.Question body, HttpServletRequest req) { return search.search(body, SessionUserFilter.current(req).id()); }
}
