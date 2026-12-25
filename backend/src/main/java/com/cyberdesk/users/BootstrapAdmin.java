package com.cyberdesk.users;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
public class BootstrapAdmin implements ApplicationRunner {
    private final UserService users;
    @Value("${cyberdesk.bootstrap.email}") private String email;
    @Value("${cyberdesk.bootstrap.name}") private String name;
    @Value("${cyberdesk.bootstrap.password}") private String password;
    public BootstrapAdmin(UserService users) { this.users = users; }
    @Override public void run(ApplicationArguments args) {
        if (!email.isBlank() && !password.isBlank()) {
            if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") || name.trim().length() < 2 || name.length() > 100)
                throw new IllegalStateException("Revisa los datos de la cuenta inicial.");
            users.bootstrap(name, email, password);
        }
    }
}
