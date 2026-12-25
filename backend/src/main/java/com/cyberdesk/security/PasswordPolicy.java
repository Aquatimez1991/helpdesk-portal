package com.cyberdesk.security;

import java.nio.charset.StandardCharsets;
import com.cyberdesk.api.ApiException;

public final class PasswordPolicy {
    private PasswordPolicy() {}
    public static void check(String value) {
        if (value == null || value.length() < 12 || value.getBytes(StandardCharsets.UTF_8).length > 72 || value.isBlank())
            throw ApiException.invalid("La contraseña debe tener al menos 12 caracteres y como máximo 72 bytes UTF-8.");
    }
}
