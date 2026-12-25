package com.cyberdesk.security;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import com.cyberdesk.api.ApiErrors;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.web.filter.OncePerRequestFilter;

/** Limita también cuerpos JSON enviados sin Content-Length (transferencia chunked). */
public class RequestLimitFilter extends OncePerRequestFilter {
    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws IOException, ServletException {
        if (!request.getRequestURI().startsWith("/api/") || !java.util.Set.of("POST","PUT","PATCH").contains(request.getMethod())) {
            chain.doFilter(request, response); return;
        }
        // Servlet multipart parsing enforces file/request limits without buffering it twice.
        if (request.getRequestURI().equals("/api/operations/documents") && request.getContentType()!=null
                && request.getContentType().startsWith("multipart/form-data")) { chain.doFilter(request,response); return; }
        int limit=request.getRequestURI().equals("/api/operations/commands")?8*1024*1024:65_536;
        byte[] body = request.getInputStream().readNBytes(limit+1);
        if (body.length > limit) { ApiErrors.write(response, 413, "BODY_TOO_LARGE", "La petición supera el tamaño permitido para esta operación."); return; }
        chain.doFilter(new HttpServletRequestWrapper(request) {
            @Override public ServletInputStream getInputStream() {
                ByteArrayInputStream stream = new ByteArrayInputStream(body);
                return new ServletInputStream() {
                    @Override public int read() { return stream.read(); }
                    @Override public boolean isFinished() { return stream.available() == 0; }
                    @Override public boolean isReady() { return true; }
                    @Override public void setReadListener(ReadListener listener) { throw new UnsupportedOperationException("Lectura síncrona"); }
                };
            }
            @Override public java.io.BufferedReader getReader() { return new java.io.BufferedReader(new java.io.InputStreamReader(getInputStream(), java.nio.charset.StandardCharsets.UTF_8)); }
        }, response);
    }
}
