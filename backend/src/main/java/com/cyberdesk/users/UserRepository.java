package com.cyberdesk.users;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {
    private final JdbcTemplate db;
    static final RowMapper<UserAccount> MAPPER = (r, n) -> new UserAccount(r.getObject("id", UUID.class),
            r.getString("name"), r.getString("email"), r.getString("password_hash"), r.getString("role"),
            r.getBoolean("active"), r.getBoolean("must_change_password"), r.getLong("credential_version"));
    public UserRepository(JdbcTemplate db) { this.db = db; }
    public Optional<UserAccount> byEmail(String email) { return db.query("SELECT * FROM app_user WHERE email = ?", MAPPER, email).stream().findFirst(); }
    public Optional<UserAccount> byId(UUID id) { return db.query("SELECT * FROM app_user WHERE id = ?", MAPPER, id).stream().findFirst(); }
    public List<UserView> all() { return db.query("SELECT * FROM app_user ORDER BY name, id", MAPPER).stream().map(UserAccount::view).toList(); }
    public boolean assignable(String id) {
        if (id.isEmpty()) return true;
        try { return byId(UUID.fromString(id)).filter(u -> u.active() && !u.role().equals("VIEWER")).isPresent(); }
        catch (IllegalArgumentException e) { return false; }
    }
}
