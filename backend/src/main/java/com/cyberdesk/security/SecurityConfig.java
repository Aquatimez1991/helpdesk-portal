package com.cyberdesk.security;

import com.cyberdesk.api.ApiErrors;
import com.cyberdesk.users.UserRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.security.web.util.matcher.AndRequestMatcher;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    @Bean org.springframework.security.core.userdetails.UserDetailsService noDefaultAccount() {
        return username -> { throw new org.springframework.security.core.userdetails.UsernameNotFoundException("Acceso mediante la API de Cyberdesk"); };
    }
    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }
    @Bean SecurityFilterChain apiSecurity(HttpSecurity http, UserRepository users) throws Exception {
        var actuator=EndpointRequest.toAnyEndpoint();
        var actuatorReads=new AndRequestMatcher(actuator,request->"GET".equals(request.getMethod())||"HEAD".equals(request.getMethod()));
        return http
                .csrf(csrf -> csrf.spa())
                .formLogin(form -> form.disable()).httpBasic(basic -> basic.disable()).logout(logout -> logout.disable())
                .requestCache(cache -> cache.disable())
                .securityContext(context -> context.requireExplicitSave(true))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/csrf", "/api/health").permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness").permitAll()
                        .requestMatchers(HttpMethod.HEAD, "/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness").permitAll()
                        .requestMatchers(actuatorReads).hasRole("ADMIN")
                        .requestMatchers(actuator).denyAll()
                        .requestMatchers(HttpMethod.GET, "/actuator", "/actuator/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.HEAD, "/actuator", "/actuator/**").hasRole("ADMIN")
                        .requestMatchers("/actuator", "/actuator/**").denyAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/users", "/api/users/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/users/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/audit").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/study/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/tickets").hasAnyRole("ADMIN", "ANALYST")
                        .requestMatchers(HttpMethod.POST, "/api/ai/suggestion", "/api/ai/critical-check", "/api/ai/match", "/api/tickets/*/summary", "/api/tickets/*/note-draft").hasAnyRole("ADMIN", "ANALYST")
                        .requestMatchers(HttpMethod.PATCH, "/api/tickets/**").hasAnyRole("ADMIN", "ANALYST")
                        .requestMatchers(HttpMethod.POST, "/api/operations/**").hasAnyRole("ADMIN", "ANALYST")
                        .requestMatchers(HttpMethod.POST, "/api/auth/logout", "/api/auth/password", "/api/search").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/**").authenticated()
                        .requestMatchers(HttpMethod.HEAD, "/api/**").authenticated()
                        .requestMatchers("/api/**").denyAll()
                        .anyRequest().permitAll())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((req, res, e) -> ApiErrors.write(res, 401, "UNAUTHENTICATED", "Inicia sesión para continuar."))
                        .accessDeniedHandler((req, res, e) -> ApiErrors.write(res, 403, "FORBIDDEN", "No tienes permiso o falta un token CSRF válido. Actualiza la sesión.")))
                .headers(headers -> headers
                        .contentSecurityPolicy(c -> c.policyDirectives("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src 'self' http: https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")))
                .addFilterBefore(new RequestLimitFilter(), CsrfFilter.class)
                .addFilterBefore(new SessionUserFilter(users), AnonymousAuthenticationFilter.class)
                .build();
    }
}
