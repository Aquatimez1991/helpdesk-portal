package com.cyberdesk.api;

import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class SystemController {
    private final JdbcTemplate db;
    public SystemController(JdbcTemplate db) { this.db = db; }
    @GetMapping("/health") ResponseEntity<?> health() {
        try { db.queryForObject("SELECT 1", Integer.class); return ResponseEntity.ok(Map.of("status", "UP")); }
        catch (Exception e) { return ResponseEntity.status(503).body(Map.of("status", "DOWN")); }
    }
    @GetMapping("/audit") Object audit(@RequestParam(defaultValue="1") int page, @RequestParam(defaultValue="50") int limit) {
        if (page < 1 || page > 1_000_000 || limit < 1 || limit > 100) throw ApiException.invalid("Paginación inválida.");
        return Map.of("events", db.queryForList("SELECT sequence, at, actor_id AS \"actorId\", action, target FROM audit_event ORDER BY sequence DESC LIMIT ? OFFSET ?", limit, (long)(page - 1)*limit),
                "total", db.queryForObject("SELECT count(*) FROM audit_event", Long.class), "page", page, "limit", limit);
    }
}
