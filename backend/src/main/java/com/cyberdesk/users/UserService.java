package com.cyberdesk.users;

import java.util.Locale;
import java.util.UUID;
import com.cyberdesk.api.ApiException;
import com.cyberdesk.security.PasswordPolicy;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {
    private final JdbcTemplate db;
    private final UserRepository users;
    private final PasswordEncoder encoder;
    public UserService(JdbcTemplate db, UserRepository users, PasswordEncoder encoder) { this.db = db; this.users = users; this.encoder = encoder; }
    private void role(String role) { if (!java.util.Set.of("ADMIN", "ANALYST", "VIEWER").contains(role)) throw ApiException.invalid("Selecciona un rol válido."); }
    @Transactional
    public UserView create(String name, String email, String password, String role, UUID actor) {
        PasswordPolicy.check(password); role(role);
        name = name.trim(); email = email.trim().toLowerCase(Locale.ROOT);
        if (name.length() < 2) throw ApiException.invalid("Indica un nombre de al menos 2 caracteres.");
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO app_user(id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)", id, name, email, encoder.encode(password), role);
        db.update("INSERT INTO audit_event(actor_id, action, target) VALUES (?, 'Usuario creado', ?)", actor, id.toString());
        return users.byId(id).orElseThrow().view();
    }
    @Transactional
    public UserView update(UUID id, String role, boolean active, UUID actor) {
        role(role);
        db.execute("SELECT pg_advisory_xact_lock(7834101)");
        UserAccount user = users.byId(id).orElseThrow(() -> new ApiException(404, "NOT_FOUND", "Usuario no disponible."));
        if (id.equals(actor) && (!active || !role.equals("ADMIN"))) throw ApiException.invalid("No puedes retirar tus propios permisos de administración.");
        if (user.role().equals("ADMIN") && user.active() && (!active || !role.equals("ADMIN"))
                && db.queryForObject("SELECT count(*) FROM app_user WHERE active AND role = 'ADMIN'", Long.class) <= 1)
            throw ApiException.invalid("Debe permanecer al menos un administrador activo.");
        db.update("UPDATE app_user SET role = ?, active = ?, credential_version = credential_version + 1 WHERE id = ?", role, active, id);
        db.update("INSERT INTO audit_event(actor_id, action, target) VALUES (?, ?, ?)", actor, "Permisos actualizados: " + role + (active ? " activo" : " inactivo"), id.toString());
        return users.byId(id).orElseThrow().view();
    }
    @Transactional
    public void changePassword(UUID id, String password, UUID actor) {
        PasswordPolicy.check(password);
        boolean own = id.equals(actor);
        int changed = db.update("UPDATE app_user SET password_hash = ?, must_change_password = ?, credential_version = credential_version + 1 WHERE id = ?",
                encoder.encode(password), !own, id);
        if (changed == 0) throw new ApiException(404, "NOT_FOUND", "Usuario no disponible.");
        db.update("INSERT INTO audit_event(actor_id, action, target) VALUES (?, ?, ?)", actor, own ? "Contraseña actualizada" : "Contraseña restablecida", id.toString());
    }
    @Transactional
    public void bootstrap(String name, String email, String password) {
        db.execute("SELECT pg_advisory_xact_lock(7834101)");
        if (db.queryForObject("SELECT count(*) FROM app_user", Long.class) == 0) create(name, email, password, "ADMIN", null);
    }
}
