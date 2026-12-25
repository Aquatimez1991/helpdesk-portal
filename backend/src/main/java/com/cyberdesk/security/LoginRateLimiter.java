package com.cyberdesk.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import com.cyberdesk.api.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class LoginRateLimiter {
    private final JdbcTemplate db;
    public LoginRateLimiter(JdbcTemplate db) { this.db = db; }
    public void check(String email, String ip) {
        increment("ip:" + ip, 30);
        increment("account:" + email, 10);
        db.update("DELETE FROM auth_rate WHERE window_start < now() - interval '1 day'");
    }
    private void increment(String key, int maximum) {
        try {
            String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8)));
            Integer attempts = db.queryForObject("""
                    INSERT INTO auth_rate(key, window_start, attempts) VALUES (?, now(), 1)
                    ON CONFLICT (key) DO UPDATE SET
                      attempts = CASE WHEN auth_rate.window_start < now() - interval '15 minutes' THEN 1 ELSE auth_rate.attempts + 1 END,
                      window_start = CASE WHEN auth_rate.window_start < now() - interval '15 minutes' THEN now() ELSE auth_rate.window_start END
                    RETURNING attempts
                    """, Integer.class, digest);
            if (attempts != null && attempts > maximum) throw new ApiException(429, "RATE_LIMIT", "Demasiados intentos. Espera 15 minutos antes de volver a intentarlo.");
        } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
