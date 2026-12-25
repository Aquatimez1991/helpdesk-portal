package com.cyberdesk.security;

import java.io.IOException;
import java.util.List;
import java.util.UUID;
import com.cyberdesk.api.ApiErrors;
import com.cyberdesk.users.UserAccount;
import com.cyberdesk.users.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public class SessionUserFilter extends OncePerRequestFilter {
    public static final String USER_ID = "cyberdesk.userId", VERSION = "cyberdesk.credentialVersion", ISSUED = "cyberdesk.issuedAt";
    public static final String USER_ATTRIBUTE = "cyberdesk.currentUser";
    private final UserRepository users;
    public SessionUserFilter(UserRepository users) { this.users = users; }
    public static UserAccount current(HttpServletRequest request) { return (UserAccount) request.getAttribute(USER_ATTRIBUTE); }
    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        HttpSession session = request.getSession(false);
        if (session != null && session.getAttribute(USER_ID) instanceof String id) {
            UserAccount user = users.byId(UUID.fromString(id)).orElse(null);
            Long issued = (Long) session.getAttribute(ISSUED);
            if (user == null || !user.active() || !Long.valueOf(user.credentialVersion()).equals(session.getAttribute(VERSION))
                    || issued == null || System.currentTimeMillis() - issued >= 8 * 3600_000L) {
                session.invalidate();
            } else {
                request.setAttribute(USER_ATTRIBUTE, user);
                SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                        user.id().toString(), null, List.of(new SimpleGrantedAuthority(user.mustChangePassword() ? "ROLE_PASSWORD_CHANGE_REQUIRED" : "ROLE_" + user.role()))));
                boolean management = request.getRequestURI().equals("/actuator") || request.getRequestURI().startsWith("/actuator/");
                boolean publicProbe = List.of("/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness").contains(request.getRequestURI());
                if (user.mustChangePassword() && ((management && !publicProbe) || (request.getRequestURI().startsWith("/api/")
                        && !request.getRequestURI().startsWith("/api/auth/") && !request.getRequestURI().equals("/api/csrf")
                        && !request.getRequestURI().equals("/api/health")))) {
                    ApiErrors.write(response, 403, "PASSWORD_CHANGE_REQUIRED", "Debes cambiar la contraseña inicial para continuar."); return;
                }
            }
        }
        chain.doFilter(request, response);
    }
}
