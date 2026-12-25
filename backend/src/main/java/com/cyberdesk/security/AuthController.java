package com.cyberdesk.security;

import java.util.Locale;
import java.util.Map;
import com.cyberdesk.api.ApiException;
import com.cyberdesk.users.*;
import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AuthController {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final LoginRateLimiter limiter;
    private final UserService service;
    private final JdbcTemplate db;
    private final String dummyHash;
    public AuthController(UserRepository users, PasswordEncoder encoder, LoginRateLimiter limiter, UserService service, JdbcTemplate db) {
        this.users = users; this.encoder = encoder; this.limiter = limiter; this.service = service; this.db = db;
        this.dummyHash = encoder.encode(java.util.UUID.randomUUID().toString());
    }
    public record Login(@NotBlank @Email @Size(max=254) String email, @NotBlank @Size(max=100) String password) {
        @Override public String toString() { return "Login[redactado]"; }
    }
    public record PasswordChange(@NotBlank @Size(max=100) String currentPassword, @NotBlank @Size(max=100) String newPassword) {
        @Override public String toString() { return "PasswordChange[redactado]"; }
    }
    @GetMapping("/csrf") ResponseEntity<Void> csrf() { return ResponseEntity.noContent().build(); }
    @GetMapping("/auth/session") Map<String, UserView> session(HttpServletRequest request) { return Map.of("user", SessionUserFilter.current(request).view()); }
    @PostMapping("/auth/login") Map<String, UserView> login(@Valid @RequestBody Login body, HttpServletRequest request, HttpServletResponse response) {
        String email = body.email().trim().toLowerCase(Locale.ROOT);
        limiter.check(email, request.getRemoteAddr());
        UserAccount user = users.byEmail(email).orElse(null);
        boolean valid = body.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 72
                && encoder.matches(body.password(), user == null ? dummyHash : user.passwordHash());
        if (!valid || user == null || !user.active()) throw new ApiException(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos.");
        HttpSession previous = request.getSession(false);
        if (previous != null) previous.invalidate();
        HttpSession session = request.getSession(true);
        session.setAttribute(SessionUserFilter.USER_ID, user.id().toString());
        session.setAttribute(SessionUserFilter.VERSION, user.credentialVersion());
        session.setAttribute(SessionUserFilter.ISSUED, System.currentTimeMillis());
        db.update("INSERT INTO audit_event(actor_id, action, target) VALUES (?, 'Inicio de sesión', ?)", user.id(), user.id().toString());
        new CookieCsrfTokenRepository().saveToken(null, request, response);
        return Map.of("user", user.view());
    }
    @PostMapping("/auth/logout") ResponseEntity<Void> logout(HttpServletRequest request, HttpServletResponse response) {
        if (request.getSession(false) != null) request.getSession(false).invalidate();
        new CookieCsrfTokenRepository().saveToken(null, request, response);
        return ResponseEntity.noContent().build();
    }
    @PostMapping("/auth/password") ResponseEntity<Void> password(@Valid @RequestBody PasswordChange body, HttpServletRequest request, HttpServletResponse response) {
        UserAccount user = SessionUserFilter.current(request);
        if (body.currentPassword().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72
                || !encoder.matches(body.currentPassword(), user.passwordHash())) throw ApiException.invalid("La contraseña actual es incorrecta.");
        if (body.currentPassword().equals(body.newPassword())) throw ApiException.invalid("La nueva contraseña debe ser diferente de la actual.");
        service.changePassword(user.id(), body.newPassword(), user.id());
        request.getSession(false).invalidate();
        new CookieCsrfTokenRepository().saveToken(null, request, response);
        return ResponseEntity.noContent().build();
    }
}
