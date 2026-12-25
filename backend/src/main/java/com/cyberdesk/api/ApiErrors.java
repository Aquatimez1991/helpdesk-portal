package com.cyberdesk.api;

import java.util.Map;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.dao.DataIntegrityViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@RestControllerAdvice
public class ApiErrors {
    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);
    public static Map<String, Object> body(String code, String message) {
        return Map.of("error", Map.of("code", code, "message", message));
    }
    public static void write(HttpServletResponse response, int status, String code, String message) throws java.io.IOException {
        response.setStatus(status); response.setContentType("application/json;charset=UTF-8");
        // Los mensajes de los filtros son constantes; no se interpola contenido del cliente.
        response.getWriter().write("{\"error\":{\"code\":\"" + code + "\",\"message\":\"" + message + "\"}}");
    }
    @ExceptionHandler(ApiException.class)
    ResponseEntity<?> domain(ApiException e) {
        var response = ResponseEntity.status(e.status);
        if (e.status == 429) response.header("Retry-After", "900");
        return response.body(body(e.code, e.getMessage()));
    }
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<?> validation(MethodArgumentNotValidException e) {
        return ResponseEntity.badRequest().body(body("VALIDATION", "Revisa los campos obligatorios y sus tamaños permitidos."));
    }
    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<?> unreadable() { return ResponseEntity.badRequest().body(body("VALIDATION", "El cuerpo JSON tiene campos desconocidos o un formato incorrecto.")); }
    @ExceptionHandler({jakarta.validation.ConstraintViolationException.class, org.springframework.web.method.annotation.HandlerMethodValidationException.class})
    ResponseEntity<?> constraints() { return ResponseEntity.badRequest().body(body("VALIDATION", "Revisa los campos obligatorios y sus tamaños permitidos.")); }
    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    ResponseEntity<?> denied() { return ResponseEntity.status(403).body(body("FORBIDDEN", "No tienes permiso para realizar esta operación.")); }
    @ExceptionHandler(org.springframework.security.core.AuthenticationException.class)
    ResponseEntity<?> unauthenticated() { return ResponseEntity.status(401).body(body("UNAUTHENTICATED", "Inicia sesión para continuar.")); }
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<?> conflict() { return ResponseEntity.status(409).body(body("CONFLICT", "El registro ya existe o contiene una referencia inválida.")); }
    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    ResponseEntity<?> tooLarge() { return ResponseEntity.status(413).body(body("FILE_TOO_LARGE", "El archivo supera los 8 MiB permitidos o la petición documental supera 9 MiB.")); }
    @ExceptionHandler({org.springframework.web.multipart.support.MissingServletRequestPartException.class,org.springframework.web.multipart.MultipartException.class})
    ResponseEntity<?> multipart() { return ResponseEntity.badRequest().body(body("VALIDATION", "Revisa el formulario y el archivo documental.")); }
    @ExceptionHandler(org.springframework.web.servlet.resource.NoResourceFoundException.class)
    ResponseEntity<?> missing() { return ResponseEntity.status(404).body(body("NOT_FOUND", "El recurso no está disponible.")); }
    @ExceptionHandler(org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class)
    ResponseEntity<?> typeMismatch() { return ResponseEntity.badRequest().body(body("VALIDATION", "El identificador o parámetro tiene un formato incorrecto.")); }
    @ExceptionHandler(org.springframework.web.HttpRequestMethodNotSupportedException.class)
    ResponseEntity<?> method() { return ResponseEntity.status(405).body(body("METHOD_NOT_ALLOWED", "El método HTTP no está permitido.")); }
    @ExceptionHandler(org.springframework.web.HttpMediaTypeNotSupportedException.class)
    ResponseEntity<?> media() { return ResponseEntity.status(415).body(body("UNSUPPORTED_MEDIA_TYPE", "Envía el cuerpo como application/json.")); }
    @ExceptionHandler(Exception.class)
    ResponseEntity<?> unexpected(Exception e) {
        log.error("Error interno de tipo {} en {}", e.getClass().getSimpleName(), java.util.Arrays.stream(e.getStackTrace()).filter(s->s.getClassName().startsWith("com.cyberdesk.")).limit(3).toList());
        return ResponseEntity.internalServerError().body(body("INTERNAL", "No se pudo completar la operación. Intenta nuevamente."));
    }
}
