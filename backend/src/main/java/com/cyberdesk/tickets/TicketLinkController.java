package com.cyberdesk.tickets;

import com.cyberdesk.security.SessionUserFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class TicketLinkController {
    private final TicketLinkService service;
    public TicketLinkController(TicketLinkService service) { this.service=service; }
    @GetMapping("/tickets/{id}/links")
    Object links(@PathVariable String id,@RequestParam(defaultValue="false") boolean retired,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="10") int limit) {
        return service.links(id,retired,page,limit);
    }
    @PatchMapping("/tickets/{id}/links")
    Object change(@PathVariable String id,@Valid @RequestBody TicketLinkService.Change change,HttpServletRequest request) {
        return service.change(id,change,SessionUserFilter.current(request));
    }
    @GetMapping("/operations/link-options")
    Object options(@RequestParam String kind,@RequestParam(defaultValue="") String q,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="12") int limit) {
        return service.options(kind,q,page,limit);
    }
    @GetMapping("/operations/records/{kind}/{id}/tickets")
    Object related(@PathVariable String kind,@PathVariable String id,@RequestParam(defaultValue="false") boolean retired,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="10") int limit) {
        return service.related(kind,id,retired,page,limit);
    }
}
