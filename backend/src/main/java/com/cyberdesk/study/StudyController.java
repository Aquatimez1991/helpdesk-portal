package com.cyberdesk.study;

import java.util.Map;
import com.cyberdesk.security.SessionUserFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

/** POST y no GET: asigna códigos y deja constancia de cada exportación en la auditoría. */
@RestController
@RequestMapping("/api/study")
public class StudyController {
    private final StudyService service;
    public StudyController(StudyService service) { this.service = service; }
    @PostMapping("/export") Object export(@Valid @RequestBody StudyService.Request body, HttpServletRequest req) { return service.export(body, SessionUserFilter.current(req)); }
    @PostMapping("/equivalences") Object equivalences(@Valid @RequestBody StudyService.Period body, HttpServletRequest req) { return Map.of("items", service.equivalences(body, SessionUserFilter.current(req))); }
}
