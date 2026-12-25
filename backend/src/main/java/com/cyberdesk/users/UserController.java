package com.cyberdesk.users;

import java.util.Map;
import java.util.UUID;
import com.cyberdesk.security.SessionUserFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users")
public class UserController {
    private final UserRepository users;
    private final UserService service;
    public UserController(UserRepository users, UserService service) { this.users = users; this.service = service; }
    public record CreateUser(@NotBlank @Size(min=2, max=100) String name, @NotBlank @Email @Size(max=254) String email,
                             @NotBlank @Size(max=100) String password, @NotBlank String role) {
        @Override public String toString() { return "CreateUser[redactado]"; }
    }
    public record Permissions(@NotBlank String role, @NotNull Boolean active) {}
    public record ResetPassword(@NotBlank @Size(max=100) String password) {
        @Override public String toString() { return "ResetPassword[redactado]"; }
    }
    @GetMapping Map<String, ?> all() { return Map.of("users", users.all()); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    UserView create(@Valid @RequestBody CreateUser body, HttpServletRequest req) {
        return service.create(body.name(), body.email(), body.password(), body.role(), SessionUserFilter.current(req).id());
    }
    @PatchMapping("/{id}") UserView update(@PathVariable UUID id, @Valid @RequestBody Permissions body, HttpServletRequest req) {
        return service.update(id, body.role(), body.active(), SessionUserFilter.current(req).id());
    }
    @PostMapping("/{id}/password") ResponseEntity<Void> password(@PathVariable UUID id, @Valid @RequestBody ResetPassword body, HttpServletRequest req) {
        if (id.equals(SessionUserFilter.current(req).id())) throw com.cyberdesk.api.ApiException.invalid("Cambia tu propia contraseña desde Configuración.");
        service.changePassword(id, body.password(), SessionUserFilter.current(req).id());
        return ResponseEntity.noContent().build();
    }
}
