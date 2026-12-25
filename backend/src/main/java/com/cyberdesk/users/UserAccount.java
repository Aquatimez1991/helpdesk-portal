package com.cyberdesk.users;

import java.util.UUID;

public record UserAccount(UUID id, String name, String email, String passwordHash, String role,
                          boolean active, boolean mustChangePassword, long credentialVersion) {
    public UserView view() {
        String initials = java.util.Arrays.stream(name.trim().split("\\s+")).limit(2)
                .map(s -> s.substring(0, 1)).reduce("", String::concat).toUpperCase(java.util.Locale.ROOT);
        return new UserView(id.toString(), name, email, role, active, mustChangePassword, initials, "teal");
    }
}
