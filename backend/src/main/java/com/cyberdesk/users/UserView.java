package com.cyberdesk.users;

public record UserView(String id, String name, String email, String role, boolean active,
                       boolean mustChangePassword, String initials, String color) {}
