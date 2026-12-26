package com.cyberdesk;

import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import com.cyberdesk.users.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.DynamicPropertyRegistry;

/** HTTP real + PostgreSQL 18 separado. No usa H2 ni simula la persistencia. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class ApiIntegrationTest {
    static final com.sun.net.httpserver.HttpServer probeTarget;
    static {try{probeTarget=com.sun.net.httpserver.HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);probeTarget.createContext("/",e->{if(e.getRequestURI().getPath().equals("/redirect"))e.getResponseHeaders().add("Location","http://192.0.2.99/private");e.sendResponseHeaders(e.getRequestURI().getPath().equals("/redirect")?302:200,-1);e.close();});probeTarget.start();}catch(Exception e){throw new ExceptionInInitializerError(e);}}
    @DynamicPropertySource static void probes(DynamicPropertyRegistry properties){properties.add("cyberdesk.services.probe-targets",()->"http://127.0.0.1:"+probeTarget.getAddress().getPort()+"=127.0.0.1,http://localhost:"+probeTarget.getAddress().getPort()+"=192.0.2.1");}
    @AfterAll static void stopTarget(){probeTarget.stop(0);}
    @Value("${local.server.port}") int port;
    @Autowired UserService users;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired org.springframework.context.ApplicationContext context;
    @Autowired com.cyberdesk.operations.OperationsService operationService;
    @Autowired com.cyberdesk.operations.ServiceProbe serviceProbe;
    @Autowired com.cyberdesk.tickets.TicketService ticketService;
    @Autowired com.cyberdesk.tickets.TicketLinkService ticketLinkService;
    final String password = "Frase-sintetica-2026!";
    UserView admin;
    Client client;
    String unique;
    @BeforeEach void setup() {
        assertTrue(db.queryForObject("SELECT current_database()", String.class).endsWith("_test"), "Nunca ejecutar estas pruebas contra la base de trabajo");
        db.update("DELETE FROM auth_rate");
        unique = UUID.randomUUID().toString().substring(0, 12);
        admin = fixture("ADMIN", false);
        client = new Client(); assertEquals(200, client.login(admin.email(), password).statusCode());
    }
    UserView fixture(String role, boolean temporary) {
        UserView u = users.create("Persona " + role, UUID.randomUUID() + "@cyberdesk.example", password, role, null);
        if (!temporary) db.update("UPDATE app_user SET must_change_password = false WHERE id = ?", UUID.fromString(u.id()));
        return u;
    }
    Map<String, Object> draft() {
        var draft = new LinkedHashMap<String, Object>(Map.of("title", "Correo sospechoso " + unique, "description", "Investigar la solicitud inusual de acceso reportada.",
                "kind", "Incidente", "category", "Phishing", "priority", "Alta", "assigneeId", admin.id(),
                "requester", "Persona de laboratorio", "requesterEmail", "persona@cyberdesk.example", "asset", "Buzón de pruebas", "evidence", "indicador.example"));
        draft.putAll(Map.of("channel", "Correo", "receivedAt", Instant.now().minusSeconds(600).toString(), "officialTicket", "", "nextAction", "")); return draft;
    }
    JsonNode create() {
        var response = client.call("POST", "/api/tickets", draft()); assertEquals(201, response.statusCode(), response.body()); return tree(response);
    }
    Map<String, Object> update(JsonNode ticket, String status, String note) {
        return values("status", status, "priority", ticket.get("priority").asText(), "assigneeId", ticket.get("assigneeId").asText(),
                "officialTicket", ticket.get("officialTicket").asText(), "nextAction", ticket.get("nextAction").asText(), "firstActionAt", ticket.get("firstActionAt").asText(""), "note", note, "version", ticket.get("version").asLong());
    }
    JsonNode tree(HttpResponse<String> response) { return json.readTree(response.body()); }
    String linkRecord(String kind) {
        String id="link-"+UUID.randomUUID();
        db.update("INSERT INTO operation_record(kind,id,data,created_by) VALUES(?,?,?::jsonb,?)",kind,id,
                json.writeValueAsString(values("id",id,"name","Registro vinculado "+unique,"hostname","HOST-"+unique,"username","persona","kind","VPN","source","Laboratorio")),UUID.fromString(admin.id()));
        return id;
    }
    Map<String,Object> linkChange(JsonNode ticket,String kind,String id,String action) {
        return values("action",action,"kind",kind,"recordId",id,"reason","Relacionar evidencia de laboratorio","version",ticket.path("version").asLong());
    }
    long linkEvents(JsonNode ticket,String action) {
        long count=0;for(JsonNode event:ticket.path("events"))if(event.path("action").asText().equals(action))count++;return count;
    }
    @Test void linksAllSupportedInventoriesWithBidirectionalReadsAndHistory() {
        JsonNode ticket=create(); String path="/api/tickets/"+ticket.path("id").asText();
        long revision=operations().path("revision").asLong();
        for(String kind:List.of("identity","group","access","server","application","endpoint","supplier","contract","service")) {
            String id=linkRecord(kind);
            var response=client.call("PATCH",path+"/links",linkChange(ticket,kind,id,"link"));assertEquals(200,response.statusCode(),response.body());ticket=tree(response);
            var related=tree(client.call("GET","/api/operations/records/"+kind+"/"+id+"/tickets",null));
            assertEquals(ticket.path("id").asText(),related.path("items").get(0).path("id").asText());
            assertEquals(admin.name(),related.path("items").get(0).path("actor").asText());
        }
        JsonNode links=tree(client.call("GET",path+"/links",null));assertEquals(9,links.path("total").asInt());assertEquals(10,ticket.path("version").asLong());
        assertEquals(10,links.path("ticketVersion").asLong());assertEquals(9,linkEvents(ticket,"Registro relacionado"));
        assertEquals(revision,operations().path("revision").asLong(),"Los vínculos no editan el inventario ni su revisión global");
    }
    @Test void retiresAndReactivatesLinksWithoutDeletingHistoryOrResettingTicketState() {
        JsonNode ticket=create();String id=linkRecord("service"),path="/api/tickets/"+ticket.path("id").asText();
        ticket=tree(client.call("PATCH",path+"/links",linkChange(ticket,"service",id,"link")));
        ticket=tree(client.call("PATCH",path+"/links",linkChange(ticket,"service",id,"unlink")));
        assertEquals(0,tree(client.call("GET",path+"/links",null)).path("total").asInt());
        var retired=tree(client.call("GET",path+"/links?retired=true",null));assertEquals(1,retired.path("total").asInt());assertFalse(retired.path("items").get(0).path("active").asBoolean());
        assertEquals(0,tree(client.call("GET","/api/operations/records/service/"+id+"/tickets",null)).path("total").asInt());
        ticket=tree(client.call("PATCH",path+"/links",linkChange(ticket,"service",id,"link")));
        assertEquals(4,ticket.path("version").asLong());assertEquals("Nueva",ticket.path("status").asText());
        assertEquals(1,tree(client.call("GET",path+"/links",null)).path("total").asInt());
        assertEquals(2,linkEvents(ticket,"Registro relacionado"));
        assertEquals(1,linkEvents(ticket,"Vínculo retirado"));
        assertThrows(org.springframework.dao.DataAccessException.class,()->db.update("DELETE FROM ticket_record_link WHERE record_id=?",id));
    }
    @Test void rejectsDuplicateStaleInvalidAndForgedLinkCommandsAtomically() {
        JsonNode ticket=create();String id=linkRecord("application"),path="/api/tickets/"+ticket.path("id").asText();
        var original=linkChange(ticket,"application",id,"link");var saved=client.call("PATCH",path+"/links",original);assertEquals(200,saved.statusCode());ticket=tree(saved);
        assertEquals(409,client.call("PATCH",path+"/links",original).statusCode());
        assertEquals(409,client.call("PATCH",path+"/links",linkChange(ticket,"application",id,"link")).statusCode());
        assertEquals(404,client.call("PATCH",path+"/links",linkChange(ticket,"service",id,"link")).statusCode());
        assertEquals(400,client.call("PATCH",path+"/links",linkChange(ticket,"document",id,"link")).statusCode());
        var forged=linkChange(ticket,"application",id,"unlink");forged.put("actor","Impostor");assertEquals(400,client.call("PATCH",path+"/links",forged).statusCode());
        var invalid=linkChange(ticket,"application",id,"unlink");invalid.put("reason","        ");assertEquals(400,client.call("PATCH",path+"/links",invalid).statusCode());
        invalid.put("reason","Motivo de laboratorio");invalid.put("version",0);assertEquals(400,client.call("PATCH",path+"/links",invalid).statusCode());
        assertEquals(2,tree(client.call("GET",path,null)).path("version").asLong());assertEquals(1,tree(client.call("GET",path+"/links",null)).path("total").asInt());
    }
    @Test void linkSearchAndPaginationAreBoundedLiteralAndReflectCurrentNames() {
        String id=linkRecord("identity");
        assertEquals(200,client.call("GET","/api/operations/link-options?kind=identity&q="+unique+"&page=1&limit=1",null).statusCode());
        var result=tree(client.call("GET","/api/operations/link-options?kind=identity&q="+id+"&limit=1",null));assertEquals(1,result.path("total").asInt());
        assertEquals(0,tree(client.call("GET","/api/operations/link-options?kind=identity&q=%25",null)).path("total").asInt());
        assertEquals(400,client.call("GET","/api/operations/link-options?kind=batch",null).statusCode());
        assertEquals(400,client.call("GET","/api/operations/link-options?kind=identity&limit=51",null).statusCode());
        JsonNode ticket=create();String path="/api/tickets/"+ticket.path("id").asText();
        assertEquals(200,client.call("PATCH",path+"/links",linkChange(ticket,"identity",id,"link")).statusCode());
        db.update("UPDATE operation_record SET data=jsonb_set(data,'{name}','\"Nombre actualizado\"') WHERE kind='identity' AND id=?",id);
        assertEquals("Nombre actualizado",tree(client.call("GET",path+"/links",null)).path("items").get(0).path("record").path("label").asText());
        assertEquals(400,client.call("GET",path+"/links?page=0",null).statusCode());
    }
    @Test void linkPermissionsProtectHttpAndDirectServiceCalls() {
        JsonNode ticket=create();String id=linkRecord("access"),path="/api/tickets/"+ticket.path("id").asText()+"/links";
        var body=linkChange(ticket,"access",id,"link");UserView viewer=fixture("VIEWER",false);Client readOnly=new Client();readOnly.login(viewer.email(),password);
        assertEquals(200,readOnly.call("GET",path,null).statusCode());assertEquals(200,readOnly.call("GET","/api/operations/link-options?kind=access",null).statusCode());
        assertEquals(200,readOnly.call("GET","/api/operations/records/access/"+id+"/tickets",null).statusCode());assertEquals(403,readOnly.call("PATCH",path,body).statusCode());
        assertEquals(403,client.send("PATCH",path,json.writeValueAsString(body),false,false).statusCode());assertEquals(401,new Client().call("GET",path,null).statusCode());
        UserView temp=fixture("ADMIN",true);Client temporary=new Client();temporary.login(temp.email(),password);assertEquals(403,temporary.call("GET",path,null).statusCode());
        UserView analyst=fixture("ANALYST",false);Client operator=new Client();operator.login(analyst.email(),password);assertEquals(200,operator.call("PATCH",path,body).statusCode());
        var security=org.springframework.security.core.context.SecurityContextHolder.getContext();var previous=security.getAuthentication();
        try {security.setAuthentication(org.springframework.security.authentication.UsernamePasswordAuthenticationToken.authenticated("viewer",null,List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_VIEWER"))));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->ticketLinkService.change("missing",null,null));
        } finally {security.setAuthentication(previous);}
    }
    @Test void relationshipAndFollowupCompeteForTheSameTicketVersion() {
        JsonNode ticket=create();String id=linkRecord("service"),path="/api/tickets/"+ticket.path("id").asText();
        var link=CompletableFuture.supplyAsync(()->client.call("PATCH",path+"/links",linkChange(ticket,"service",id,"link")));
        var followup=CompletableFuture.supplyAsync(()->client.call("PATCH",path,update(ticket,"En análisis","Análisis concurrente de laboratorio")));
        var statuses=List.of(link.join().statusCode(),followup.join().statusCode()).stream().sorted().toList();
        assertEquals(List.of(200,409),statuses);
        var current=tree(client.call("GET",path,null));assertEquals(2,current.path("version").asLong());
        long links=tree(client.call("GET",path+"/links",null)).path("total").asLong();
        assertEquals(links,linkEvents(current,"Registro relacionado"));
    }
    class Client {
        final CookieManager cookies = new CookieManager(null, CookiePolicy.ACCEPT_ALL);
        final HttpClient http = HttpClient.newBuilder().cookieHandler(cookies).connectTimeout(Duration.ofSeconds(5)).build();
        String csrf() { return cookies.getCookieStore().getCookies().stream().filter(c -> c.getName().equals("XSRF-TOKEN")).map(HttpCookie::getValue).findFirst().orElse(""); }
        HttpResponse<String> login(String email, String password) {
            call("GET", "/api/csrf", null); var result = call("POST", "/api/auth/login", Map.of("email", email, "password", password));
            call("GET", "/api/csrf", null); return result;
        }
        HttpResponse<String> call(String method, String path, Object body) {
            return send(method, path, body == null ? "" : json.writeValueAsString(body), true, false);
        }
        HttpResponse<String> send(String method, String path, String body, boolean withCsrf, boolean chunked) {
            try {
                var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path)).timeout(Duration.ofSeconds(15));
                if (withCsrf && !csrf().isEmpty()) builder.header("X-XSRF-TOKEN", URLDecoder.decode(csrf(), StandardCharsets.UTF_8));
                if (!body.isEmpty()) builder.header("Content-Type", "application/json");
                var publisher = chunked ? HttpRequest.BodyPublishers.ofInputStream(() -> new java.io.ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8))) : HttpRequest.BodyPublishers.ofString(body);
                return http.send(builder.method(method, publisher).build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            } catch (Exception e) { throw new AssertionError(e); }
        }
    }
    @Test void aiIsOptionalAndTicketsWorkWithoutIt() {
        assertFalse(tree(client.call("GET", "/api/ai/status", null)).path("enabled").asBoolean());
        var body = values("title", "Correo sospechoso", "description", "Solicita credenciales de acceso.", "asset", "", "evidence", "");
        var response = client.call("POST", "/api/ai/suggestion", body); assertEquals(503, response.statusCode()); assertTrue(response.body().contains("AI_DISABLED"));
        var summary = tree(client.call("GET", "/api/tickets/" + create().path("id").asText() + "/summary", null));
        assertTrue(summary.path("summary").isNull()); assertFalse(summary.path("pending").asBoolean());
    }
    @Test void rejectsAnonymousAccessAndRequiresCsrfEvenAtLogin() {
        Client anonymous = new Client();
        assertEquals(401, anonymous.call("GET", "/api/workspace", null).statusCode());
        assertEquals(403, anonymous.send("POST", "/api/auth/login", json.writeValueAsString(Map.of("email", admin.email(), "password", password)), false, false).statusCode());
        assertEquals(401, anonymous.login(admin.email(), "incorrecta").statusCode());
    }
    @Test void authenticatesWithHttpOnlySessionCookieAndNoPasswordInResponses() {
        Client fresh = new Client(); var response = fresh.login(admin.email(), password);
        String headers = String.join(" ", response.headers().allValues("set-cookie")).toLowerCase(Locale.ROOT);
        assertTrue(headers.contains("httponly")); assertTrue(headers.contains("samesite=strict"));
        assertFalse(response.body().contains("passwordHash")); assertFalse(response.body().contains(password));
        assertEquals(admin.id(), tree(fresh.call("GET", "/api/auth/session", null)).get("user").get("id").asText());
        assertTrue(db.queryForObject("SELECT count(*) FROM spring_session", Long.class) > 0);
    }
    @Test void recordsLifecycleResolutionClosureAndReopeningWithAuthenticatedActor() {
        JsonNode ticket = create(); String path = "/api/tickets/" + ticket.get("id").asText();
        assertEquals("Nueva", ticket.get("status").asText()); assertEquals(2, ticket.get("events").size());
        assertEquals(admin.id(), ticket.get("events").get(0).get("actorId").asText());
        assertEquals(400, client.call("PATCH", path, update(ticket, "Resuelta", "Resolución documentada correctamente")).statusCode());
        var changed = client.call("PATCH", path, update(ticket, "En análisis", "Se inició la investigación de las cabeceras."));
        assertEquals(200, changed.statusCode(), changed.body()); ticket = tree(changed);
        int events = ticket.get("events").size();
        assertEquals(400, client.call("PATCH", path, update(ticket, "Resuelta", "breve")).statusCode());
        assertEquals(events, tree(client.call("GET", path, null)).get("events").size());
        ticket = tree(client.call("PATCH", path, update(ticket, "Resuelta", "Se verificó la contención y se registró el resultado.")));
        assertFalse(ticket.get("resolvedAt").isNull());
        ticket = tree(client.call("PATCH", path, update(ticket, "Cerrada", "Se validó el cierre del caso con el solicitante.")));
        ticket = tree(client.call("PATCH", path, update(ticket, "En análisis", "Reabrir por un nuevo indicador reportado.")));
        assertTrue(ticket.get("resolvedAt").isNull()); assertTrue(ticket.get("events").size() > events);
    }
    @Test void rejectsForgedActorDatesAndUnexpectedFields() {
        var input = draft(); input.put("actor", "Administrador suplantado");
        assertEquals(400, client.call("POST", "/api/tickets", input).statusCode());
        JsonNode ticket = create(); var change = new HashMap<>(update(ticket, "En análisis", "")); change.put("createdAt", "2000-01-01T00:00:00Z");
        assertEquals(400, client.call("PATCH", "/api/tickets/" + ticket.get("id").asText(), change).statusCode());
    }
    @Test void enforcesViewerAnalystAndAdministratorPermissions() {
        UserView viewer = fixture("VIEWER", false); Client readOnly = new Client(); assertEquals(200, readOnly.login(viewer.email(), password).statusCode());
        assertEquals(200, readOnly.call("GET", "/api/workspace", null).statusCode());
        assertEquals(403, readOnly.call("POST", "/api/tickets", draft()).statusCode());
        assertEquals(403, readOnly.call("POST", "/api/users", Map.of()).statusCode());
        assertEquals(403, readOnly.call("GET", "/api/audit", null).statusCode());
        UserView analyst = fixture("ANALYST", false); Client operator = new Client(); operator.login(analyst.email(), password);
        assertEquals(201, operator.call("POST", "/api/tickets", draft()).statusCode());
        assertEquals(403, operator.call("POST", "/api/users", Map.of()).statusCode());
    }
    @Test void concurrentUpdatesReturnOneSuccessAndOneConflictWithoutLosingHistory() {
        JsonNode ticket = create(); String path = "/api/tickets/" + ticket.get("id").asText();
        var a = CompletableFuture.supplyAsync(() -> client.call("PATCH", path, update(ticket, "En análisis", "Primer análisis de laboratorio.")));
        var b = CompletableFuture.supplyAsync(() -> client.call("PATCH", path, update(ticket, "En análisis", "Segundo análisis de laboratorio.")));
        List<Integer> statuses = new ArrayList<>(List.of(a.join().statusCode(), b.join().statusCode())); Collections.sort(statuses);
        assertEquals(List.of(200,409), statuses);
        JsonNode saved = tree(client.call("GET", path, null)); assertEquals(2, saved.get("version").asLong()); assertEquals(4, saved.get("events").size());
    }
    @Test void validatesWhitespaceCategoriesPrioritiesAndAssignees() {
        for (var entry : Map.of("title", "       ", "category", "inventada", "priority", "Urgente", "assigneeId", UUID.randomUUID().toString(), "requesterEmail", "incorrecto").entrySet()) {
            var input = draft(); input.put(entry.getKey(), entry.getValue());
            assertEquals(400, client.call("POST", "/api/tickets", input).statusCode(), entry.getKey());
        }
        UserView viewer = fixture("VIEWER", false); var input = draft(); input.put("assigneeId", viewer.id());
        assertEquals(400, client.call("POST", "/api/tickets", input).statusCode());
    }
    @Test void keepsChannelReceptionOfficialTicketAndNextActionFromAPhoneCall() {
        Instant received = Instant.now().minusSeconds(5400).truncatedTo(java.time.temporal.ChronoUnit.SECONDS); String official = "MDA-" + unique;
        var call = draft(); call.putAll(Map.of("channel", "Teléfono", "requesterEmail", "", "receivedAt", received.toString(), "nextAction", " Confirmar con el área solicitante ", "officialTicket", ""));
        var response = client.call("POST", "/api/tickets", call); assertEquals(201, response.statusCode(), response.body()); JsonNode ticket = tree(response);
        assertEquals("Teléfono", ticket.get("channel").asText()); assertEquals(received, Instant.parse(ticket.get("receivedAt").asText()));
        assertTrue(Instant.parse(ticket.get("createdAt").asText()).isAfter(received)); assertEquals("Confirmar con el área solicitante", ticket.get("nextAction").asText());
        assertTrue(ticket.get("events").get(0).get("detail").asText().contains("Canal: Teléfono. Recepción: ")); String path = "/api/tickets/" + ticket.get("id").asText();
        var link = new LinkedHashMap<>(update(ticket, "En análisis", "")); link.put("officialTicket", official);
        ticket = tree(client.call("PATCH", path, link)); assertEquals(official, ticket.get("officialTicket").asText());
        assertTrue(ticket.get("events").toString().contains("Sin definir → " + official));
        assertEquals(1, tree(client.call("GET", "/api/tickets?q=" + official, null)).get("total").asLong());
        var repeated = draft(); repeated.put("officialTicket", official.toLowerCase(Locale.ROOT));
        response = client.call("POST", "/api/tickets", repeated); assertEquals(409, response.statusCode()); assertTrue(response.body().contains(ticket.get("id").asText()));
        ticket = tree(client.call("PATCH", path, update(ticket, "Resuelta", "Se confirmó y completó la solicitud.")));
        assertEquals("", ticket.get("nextAction").asText()); assertEquals(official, ticket.get("officialTicket").asText()); assertEquals(received, Instant.parse(ticket.get("receivedAt").asText()));
    }
    @Test void rejectsUnknownChannelsImpossibleReceptionsAndMailWithoutAddress() {
        Instant now = Instant.now();
        for (var entry : List.of(Map.entry("channel", ""), Map.entry("channel", "Chat"), Map.entry("receivedAt", now.plusSeconds(3600).toString()), Map.entry("receivedAt", now.minusSeconds(400L * 86400).toString()),
                Map.entry("requesterEmail", " "), Map.entry("requesterEmail", ""), Map.entry("nextAction", "x".repeat(301)), Map.entry("officialTicket", "x".repeat(41)))) {
            var input = draft(); input.put(entry.getKey(), entry.getValue()); assertEquals(400, client.call("POST", "/api/tickets", input).statusCode(), entry.toString());
        }
        var ahead = draft(); ahead.put("receivedAt", Instant.now().plusSeconds(60).toString()); JsonNode ticket = tree(client.call("POST", "/api/tickets", ahead));
        assertFalse(Instant.parse(ticket.get("receivedAt").asText()).isAfter(Instant.parse(ticket.get("createdAt").asText())));
    }
    @Test void ticketsFromBeforeTheseFieldsStayWithoutInventedData() {
        long number = db.queryForObject("INSERT INTO ticket(title,description,kind,category,priority,status,requester,requester_email,created_at,updated_at,due_at) VALUES('Caso anterior','Registrado antes del cambio.','Solicitud','Phishing','Baja','Nueva','Persona','p@cyberdesk.example',now(),now(),now()) RETURNING number", Long.class);
        JsonNode ticket = tree(client.call("GET", "/api/tickets/CYB-" + number, null));
        assertEquals("", ticket.get("channel").asText()); assertTrue(ticket.get("receivedAt").isNull());
        assertEquals(200, client.call("PATCH", "/api/tickets/CYB-" + number, update(ticket, "En análisis", "Se retoma el caso anterior.")).statusCode());
    }
    @Test void aPersonMarksTheFirstActionWithANoteAndEveryChangeStaysInTheHistory() {
        JsonNode ticket = create(); String path = "/api/tickets/" + ticket.get("id").asText(); Instant received = Instant.parse(ticket.get("receivedAt").asText()), first = received.plusSeconds(300);
        assertTrue(ticket.get("firstActionAt").isNull());
        ticket = tree(client.call("PATCH", path, update(ticket, "En análisis", "Se cambia el estado, sin atención todavía."))); assertTrue(ticket.get("firstActionAt").isNull(), "Cambiar el estado no es una atención");
        for (var bad : List.of(Map.entry(first.toString(), "breve"), Map.entry(received.minusSeconds(3600).toString(), "Hora anterior a la recepción."), Map.entry(Instant.now().plusSeconds(3600).toString(), "Hora todavía futura."), Map.entry("ayer", "Hora que no se entiende."))) {
            var change = update(ticket, "En análisis", bad.getValue()); change.put("firstActionAt", bad.getKey()); assertEquals(400, client.call("PATCH", path, change).statusCode(), bad.toString());
        }
        var missing = update(ticket, "En análisis", "Cliente que omite el campo."); missing.remove("firstActionAt"); assertEquals(400, client.call("PATCH", path, missing).statusCode());
        var mark = update(ticket, "En análisis", "Se llamó a la persona y se bloqueó el enlace."); mark.put("firstActionAt", first.toString());
        ticket = tree(client.call("PATCH", path, mark)); assertEquals(first, Instant.parse(ticket.get("firstActionAt").asText())); assertTrue(ticket.get("events").toString().contains("(Lima), 5 min después de la recepción."));
        ticket = tree(client.call("PATCH", path, update(ticket, "En espera", ""))); assertEquals(first, Instant.parse(ticket.get("firstActionAt").asText()));
        var fix = update(ticket, "En espera", "La llamada fue en el mismo minuto."); fix.put("firstActionAt", received.minusSeconds(20).toString());
        ticket = tree(client.call("PATCH", path, fix)); assertEquals(received, Instant.parse(ticket.get("firstActionAt").asText()));
        var remove = update(ticket, "En espera", "Se marcó por error: era un acuse automático."); remove.put("firstActionAt", "");
        ticket = tree(client.call("PATCH", path, remove)); assertTrue(ticket.get("firstActionAt").isNull());
        for (String action : List.of("Primera atención registrada", "Primera atención corregida", "Primera atención retirada")) assertEquals(1, linkEvents(ticket, action), action);
    }
    @Test void aLiteralUndefinedNextActionDoesNotCountAsOne() {
        var input = draft(); input.put("nextAction", " sin definir "); JsonNode ticket = tree(client.call("POST", "/api/tickets", input));
        assertEquals("", ticket.get("nextAction").asText()); assertEquals(0, linkEvents(ticket, "Siguiente acción definida"));
    }
    @Test void exportsCodedRowsWithoutPersonalDataAndKeepsEachCode() {
        var input = draft(); input.putAll(Map.of("officialTicket", "MDA-" + unique, "nextAction", "Llamar a la persona")); String id = tree(client.call("POST", "/api/tickets", input)).path("id").asText();
        String today = java.time.LocalDate.now(java.time.ZoneId.of("America/Lima")).toString(), before = java.time.LocalDate.parse(today).minusDays(1).toString();
        var period = values("from", before, "to", today); var request = new HashMap<>(period); request.putAll(Map.of("morning", "07:00", "afternoon", "15:00", "night", "23:00", "horizonHours", 72));
        var response = client.call("POST", "/api/study/export", request); assertEquals(200, response.statusCode(), response.body());
        for (String secret : List.of(unique, "Persona", "@", "CYB-", "MDA-", "indicador.example", "Buzón", admin.id())) assertFalse(response.body().contains(secret), secret);
        String code = codeOf(period, id); JsonNode row = null; for (JsonNode r : tree(response).path("rows")) if (r.path("code").asText().equals(code)) row = r;
        assertNotNull(row); assertTrue(code.matches("E-[A-Z2-9]{6}")); assertEquals("Correo", row.path("channel").asText()); assertFalse(row.path("assignedAt").isNull()); assertEquals("", row.path("status").asText()); assertTrue(tree(response).path("unfinished").asLong() > 0);
        assertEquals(200, client.call("POST", "/api/study/export", request).statusCode()); assertEquals(code, codeOf(period, id));
        assertTrue(client.call("GET", "/api/audit", null).body().contains("Base con códigos exportada"));
        assertThrows(org.springframework.dao.DataAccessException.class, () -> db.update("UPDATE ticket_study_code SET code = 'E-AAAAAA' WHERE code = ?", code));
        for (var bad : List.of(Map.entry("horizonHours", 71), Map.entry("night", "10:00"), Map.entry("to", "2020-01-01"), Map.entry("from", "2020-01-01"))) {
            var wrong = new HashMap<String, Object>(request); wrong.put(bad.getKey(), bad.getValue()); assertEquals(400, client.call("POST", "/api/study/export", wrong).statusCode(), bad.toString());
        }
        UserView analyst = fixture("ANALYST", false); Client operator = new Client(); operator.login(analyst.email(), password);
        assertEquals(403, operator.call("POST", "/api/study/export", request).statusCode()); assertEquals(403, operator.call("POST", "/api/study/equivalences", period).statusCode());
        assertEquals(401, new Client().call("GET", "/api/study/export", null).statusCode());
    }
    String codeOf(Map<String, Object> period, String id) {
        for (JsonNode item : tree(client.call("POST", "/api/study/equivalences", period)).path("items")) if (item.path("id").asText().equals(id)) return item.path("code").asText();
        return fail("Sin código para " + id);
    }
    @Test void filtersAndPaginatesAndTreatsSearchAsText() {
        for (int i=0; i<3; i++) create();
        JsonNode first = tree(client.call("GET", "/api/tickets?q=" + unique + "&mine=true&kind=Incidente&priority=Alta&status=Nueva&limit=2&page=1", null));
        assertEquals(3, first.get("total").asLong()); assertEquals(2, first.get("tickets").size());
        JsonNode second = tree(client.call("GET", "/api/tickets?q=" + unique + "&limit=2&page=2", null)); assertEquals(1, second.get("tickets").size());
        assertEquals(0, tree(client.call("GET", "/api/tickets?q=" + URLEncoder.encode("' OR 1=1 --", StandardCharsets.UTF_8), null)).get("total").asLong());
        assertEquals(400, client.call("GET", "/api/tickets?sort=arbitrary", null).statusCode());
    }
    /** Una palabra que no aparece en ningún otro ticket de estas pruebas. */
    static String rare() { var word = new StringBuilder("xq"); new Random().ints(10, 0, 8).forEach(i -> word.append("bdfgkmpt".charAt(i))); return word.toString(); }
    JsonNode registered(Object... changes) { var draft = draft(); draft.putAll(values(changes)); var response = client.call("POST", "/api/tickets", draft); assertEquals(201, response.statusCode(), response.body()); return tree(response); }
    JsonNode search(String question, String... skip) { var response = client.call("POST", "/api/search", Map.of("question", question, "skip", List.of(skip))); assertEquals(200, response.statusCode(), response.body()); return tree(response); }
    static List<String> texts(JsonNode array, String field) { var out = new ArrayList<String>(); for (JsonNode n : array) out.add(field.isEmpty() ? n.asText() : n.path(field).asText()); return out; }
    @Test void findsCasesByTheirWordsAndShowsWhereTheyAppear() {
        String rare = rare(); String usb = registered("title", "Memoria " + rare, "description", "Una trabajadora abrió los archivos de una memoria que halló en la calle y falló la autenticación.").path("id").asText();
        String other = registered("title", "Otro caso " + rare, "description", "Consulta por la impresora del segundo piso.", "asset", "").path("id").asText();
        JsonNode found = search("¿dónde está el ticket " + rare + " del archivo que abrieron en las calles?");
        assertEquals(usb, found.path("results").get(0).path("id").asText()); assertEquals(List.of(usb, other), texts(search(rare + " calles").path("results"), "id").subList(0, 2)); // la palabra menos común pesa más
        assertEquals(List.of(rare, "archivo", "abrieron", "calles"), texts(found.path("words"), ""));
        assertEquals(List.of(rare, "archivo", "calles"), texts(found.path("results").get(0).path("matches"), "")); assertTrue(found.path("results").get(0).path("excerpt").asText().contains("\uE000archivos\uE001"));
        for (String word : List.of("autenticación", "autenticacion", "AUTENTICACION")) assertEquals(usb, search(rare + " " + word).path("results").get(0).path("id").asText(), word); // sin tildes también
        assertEquals("Consulta por la impresora del segundo piso. · indicador.example", search(rare + " otro").path("results").get(0).path("excerpt").asText());
        registered("title", "Largo " + rare, "description", "Comienzo del caso. " + "Más frases de relleno. ".repeat(30) + "Al final aparece un marcapasos."); assertTrue(search(rare + " marcapasos").path("results").get(0).path("excerpt").asText().startsWith("… "));
        assertEquals(0, found.path("ignored").size()); assertFalse(found.toString().contains("persona@cyberdesk.example"));
    }
    @Test void appliesTheFiltersOfTheQuestionAndSaysWhenItCannot() {
        String rare = rare(); String mine = registered("title", "Asunto " + rare).path("id").asText(), free = registered("title", "Asunto " + rare, "assigneeId", "", "priority", "Crítica", "kind", "Solicitud").path("id").asText();
        JsonNode found = search("casos críticos sin responsable de " + rare); assertEquals(List.of(free), texts(found.path("results"), "id")); assertEquals(List.of("priority", "owner"), texts(found.path("filters"), "key"));
        assertEquals(List.of(mine), texts(search("mis casos de hoy sobre " + rare).path("results"), "id"));
        assertEquals(Set.of(mine, free), Set.copyOf(texts(search("casos críticos sin responsable de " + rare, "priority", "owner").path("results"), "id")));
        JsonNode relaxed = search("mis casos cerrados de " + rare); assertEquals(List.of("filters"), texts(relaxed.path("ignored"), "")); assertEquals(2, relaxed.path("total").asInt());
        JsonNode noWords = search("mis casos de " + rare()); assertEquals(List.of("words"), texts(noWords.path("ignored"), "")); assertEquals(List.of(mine), texts(noWords.path("results"), "id"));
        String closed = "/api/tickets/" + mine; JsonNode ticket = tree(client.call("GET", closed, null)); for (String status : List.of("En análisis", "Resuelta")) ticket = tree(client.call("PATCH", closed, update(ticket, status, "Se completó la revisión del caso.")));
        assertEquals(List.of(mine), texts(search("lo que resolvimos hoy de " + rare).path("results"), "id")); assertEquals(List.of(free), texts(search("solicitudes de " + rare + " sin resolver").path("results"), "id"));
    }
    @Test void anIdentifierOrExactDatumPointsToTheCaseWithoutInterpretation() {
        String rare = rare(), ip = "10.%d.%d.7".formatted(new Random().nextInt(256), new Random().nextInt(256)), official = "INC-" + rare + "-7"; String id = registered("title", "Asunto " + rare, "officialTicket", official, "evidence", "Origen " + ip + " y " + rare + ".example").path("id").asText();
        for (String question : List.of("el caso " + id.toLowerCase() + " cerrado ayer", id.replace("-", " "), "¿en qué quedó " + official.toLowerCase() + "?")) assertEquals(List.of(id), texts(search(question).path("results"), "id"), question);
        JsonNode exact = search("casos con el dominio " + rare + ".example"); assertEquals(List.of(id), texts(exact.path("results"), "id")); assertEquals(List.of(rare + ".example"), texts(exact.path("exact"), "")); assertTrue(exact.path("results").get(0).path("excerpt").asText().contains("\uE000"));
        registered("title", "Otro " + rare, "evidence", ip + "3, 1" + ip + ", mi" + rare + ".example, " + rare + ".example.pe y aviso@" + rare + ".example.");
        assertEquals(List.of(id), texts(search("la IP " + ip).path("results"), "id")); assertEquals(2, search(rare + ".example").path("total").asInt()); assertEquals(1, search("aviso@" + rare + ".example").path("total").asInt());
        JsonNode missing = search("CYB-999999999 o 203.0.113.250"); assertEquals(List.of("CYB-999999999", "203.0.113.250"), texts(missing.path("missing"), ""));
        assertEquals(0, search("%_%' OR 1=1 --").path("results").size()); assertEquals(0, search("¿?").path("total").asInt());
    }
    @Test void anyoneWithASessionCanSearchAndNothingIsRecorded() {
        JsonNode ticket = create(); UserView viewer = fixture("VIEWER", false); Client readOnly = new Client(); readOnly.login(viewer.email(), password); long audited = db.queryForObject("SELECT count(*) FROM audit_event", Long.class);
        var body = Map.of("question", ticket.path("id").asText(), "skip", List.of()); assertEquals(200, readOnly.call("POST", "/api/search", body).statusCode());
        Client anonymous = new Client(); anonymous.call("GET", "/api/csrf", null); assertEquals(401, anonymous.call("POST", "/api/search", body).statusCode()); assertEquals(403, readOnly.send("POST", "/api/search", json.writeValueAsString(body), false, false).statusCode());
        for (Object bad : List.of(Map.of("question", "x", "skip", List.of()), Map.of("question", "x".repeat(301), "skip", List.of()), Map.of("question", "correo"), Map.of("question", "correo", "skip", List.of(), "sql", "1"))) assertEquals(400, client.call("POST", "/api/search", bad).statusCode());
        assertEquals(audited, db.queryForObject("SELECT count(*) FROM audit_event", Long.class)); assertEquals(1, tree(client.call("GET", "/api/tickets/" + ticket.path("id").asText(), null)).path("version").asLong());
    }
    @Test void protectsHistoryAndSchemaWithDatabasePrivileges() {
        JsonNode ticket = create(); String event = ticket.get("events").get(0).get("id").asText();
        assertFalse(db.queryForObject("SELECT rolsuper FROM pg_roles WHERE rolname = current_user", Boolean.class));
        assertThrows(org.springframework.dao.DataAccessException.class, () -> db.update("UPDATE ticket_event SET detail = 'alterado' WHERE id = ?", UUID.fromString(event)));
        assertThrows(org.springframework.dao.DataAccessException.class, () -> db.update("DELETE FROM ticket_event WHERE id = ?", UUID.fromString(event)));
        assertThrows(org.springframework.dao.DataAccessException.class, () -> db.execute("CREATE TABLE forbidden_test_table(id int)"));
        assertThrows(org.springframework.dao.DataAccessException.class, () -> db.update("DELETE FROM ticket WHERE number = ?", Long.parseLong(ticket.get("id").asText().substring(4))));
    }
    @Test void requiresInitialPasswordChangeAndRevokesOldSessionsAfterReset() {
        UserView newUser = fixture("ANALYST", true); Client employee = new Client(); employee.login(newUser.email(), password);
        assertEquals(200, employee.call("GET", "/api/health", null).statusCode());
        assertEquals(403, employee.call("GET", "/api/workspace", null).statusCode());
        String next = "Nueva-frase-de-laboratorio!";
        assertEquals(204, employee.call("POST", "/api/auth/password", Map.of("currentPassword", password, "newPassword", next)).statusCode());
        assertEquals(401, employee.call("GET", "/api/auth/session", null).statusCode());
        assertEquals(200, employee.login(newUser.email(), next).statusCode());
        assertEquals(200, employee.call("GET", "/api/workspace", null).statusCode());
        assertEquals(204, client.call("POST", "/api/users/" + newUser.id() + "/password", Map.of("password", "Otra-frase-temporal-2026!")).statusCode());
        assertEquals(401, employee.call("GET", "/api/workspace", null).statusCode());
    }
    @Test void blocksSelfDemotionAndCaseInsensitiveDuplicateEmails() {
        assertEquals(400, client.call("PATCH", "/api/users/" + admin.id(), Map.of("role", "VIEWER", "active", true)).statusCode());
        assertEquals(409, client.call("POST", "/api/users", Map.of("name", "Otro usuario", "email", admin.email().toUpperCase(Locale.ROOT), "password", password, "role", "ANALYST")).statusCode());
    }
    @Test void disablesAccountsAndRevokesTheirExistingSession() {
        UserView user = fixture("ANALYST", false); Client employee = new Client(); employee.login(user.email(), password);
        assertEquals(200, client.call("PATCH", "/api/users/" + user.id(), Map.of("role", "ANALYST", "active", false)).statusCode());
        assertEquals(401, employee.call("GET", "/api/workspace", null).statusCode());
        assertEquals(401, employee.login(user.email(), password).statusCode());
    }
    @Test void limitsLoginAttemptsPersistently() {
        Client anonymous = new Client(); String email = "unknown-" + unique + "@cyberdesk.example";
        for (int i=0; i<10; i++) assertEquals(401, anonymous.login(email, "incorrecta").statusCode());
        assertEquals(429, anonymous.login(email, "incorrecta").statusCode());
    }
    @Test void limitsBothFixedLengthAndChunkedJsonBodies() {
        String oversized = "{\"title\":\"" + "x".repeat(70_000) + "\"}";
        assertEquals(413, client.send("POST", "/api/tickets", oversized, true, false).statusCode());
        assertEquals(413, client.send("POST", "/api/tickets", oversized, true, true).statusCode());
    }
    @Test void logoutInvalidatesServerSession() {
        assertEquals(204, client.call("POST", "/api/auth/logout", null).statusCode());
        assertEquals(401, client.call("GET", "/api/auth/session", null).statusCode());
        assertEquals(200, client.login(admin.email(), password).statusCode());
    }
    @Test void returnsUsefulErrorsForMissingResourcesAndMalformedParameters() {
        assertEquals(404, client.call("GET", "/api/not-a-resource", null).statusCode());
        assertEquals(404, client.call("GET", "/api/tickets/CYB-99999999999999999", null).statusCode());
        assertEquals(400, client.call("GET", "/api/tickets?page=invalid", null).statusCode());
        assertEquals(400, client.call("PATCH", "/api/users/invalid", Map.of("role", "ANALYST", "active", true)).statusCode());
    }
    @Test void handlesUtf8PasswordLimitsWithoutServerErrors() {
        Client anonymous = new Client();
        assertEquals(401, anonymous.login(admin.email(), "á".repeat(40)).statusCode());
        assertEquals(400, client.call("POST", "/api/auth/password", Map.of("currentPassword", password, "newPassword", "á".repeat(40))).statusCode());
    }

    Map<String,Object> values(Object... pairs){Map<String,Object> result=new LinkedHashMap<>();for(int i=0;i<pairs.length;i+=2)result.put((String)pairs[i],pairs[i+1]);return result;}
    JsonNode operations(){var r=client.call("GET","/api/operations",null);assertEquals(200,r.statusCode(),r.body());return tree(r);}
    Map<String,Object> command(String type,String id,String parent,Object data){return values("type",type,"id",id,"parentId",parent,"reason","Registro de prueba verificable","version",operations().path("revision").asLong(),"data",data);}
    JsonNode op(String type,String id,String parent,Object data){var r=client.call("POST","/api/operations/commands",command(type,id,parent,data));assertEquals(200,r.statusCode(),r.body());return tree(r);}
    JsonNode find(JsonNode snapshot,String collection,String field,String value){for(JsonNode n:snapshot.path("data").path(collection))if(n.path(field).asText().equals(value))return n;fail("No existe "+collection+"/"+value);return null;}
    Map<String,Object> supplier(){return values("name","Proveedor "+unique,"reference",unique,"contact","Contacto","email","contacto@example.test","service","Seguridad");}
    JsonNode newContract(){JsonNode s=find(op("saveSupplier","","",supplier()),"suppliers","reference",unique);return find(op("saveContract","","",values("reference",unique,"title","Contrato "+unique,"supplierId",s.path("id").asText(),"service","SOC","scope","Ejecución mensual","owner","Equipo","signedAt","","startsAt","2026-01-01","endsAt","2026-12-31","status","Vigente")),"contracts","reference",unique);}
    Map<String,Object> delivery(String state){return values("name","Informe mensual","description","Ejecución del período","owner","Proveedor","dueAt","2026-11-10","receivedAt",state.equals("Pendiente")?"":"2026-11-04","status",state,"reviewer",state.equals("Conforme")?"Revisor":"","acceptedAt",state.equals("Conforme")?"2026-11-05":"","observations","");}
    Map<String,Object> service(String url){return values("name","Servicio "+unique,"url",url,"owner","Equipo","group","Internos","environment","Laboratorio","notes","","intervalMinutes",1,"position",0,"mode","url","status","Registrado");}
    @Test void storesAccessIdentitiesGroupsAndAuthenticatedHistory(){
        JsonNode person=find(op("saveIdentity","","",values("name","Persona "+unique,"source","Directorio","sourceId",unique,"username",unique,"domain","example.test","email","persona@example.test")),"identities","sourceId",unique);
        JsonNode group=find(op("addGroup","","",values("name",unique,"description","Grupo VPN","sourceId",unique)),"groups","name",unique);
        Map<String,Object> access=values("kind","VPN","name",unique,"subjects",List.of(values("type","Identidad","value",unique,"ref",person.path("id").asText())),"groupId",group.path("id").asText(),"owner","Equipo","scope","VPN","resource","Red interna","policy","Regla","justification","Trabajo remoto","status","Registrado","approval","Solicitud aprobada","source","Exportación","observedAt","2026-11-04T10:00:00-05:00");
        JsonNode saved=find(op("saveAccess","","",access),"access","name",unique);assertEquals("No comprobado",saved.path("effective").asText());assertEquals(admin.id(),saved.path("events").get(0).path("actorId").asText());
        access.put("status","Retirado");saved=find(op("saveAccess",saved.path("id").asText(),"",access),"access","name",unique);assertEquals(2,saved.path("events").size());assertEquals("Registrado",saved.path("events").get(1).path("before").path("status").asText());
        access.put("subjects",List.of(values("type","Identidad","value","Ausente","ref","missing")));assertEquals(404,client.call("POST","/api/operations/commands",command("saveAccess","","",access)).statusCode());
    }
    @Test void storesApplicationServersPublicationsAndAnalysisWithoutDeletingPredecessors(){
        JsonNode server=find(op("addServer","","",values("name",unique,"owner","Infraestructura","ip","192.0.2.1","source","Inventario")),"servers","name",unique);
        JsonNode app=find(op("saveApplication","","",values("name",unique,"description","Aplicación de laboratorio","owner","Negocio","technicalOwner","Equipo","environment","Pruebas","status","Registrada","serverIds",List.of(server.path("id").asText()))),"applications","name",unique);String id=app.path("id").asText();
        app=find(op("publication","",id,values("scope","Internet","location","https://example.test","protection","Cloud WAF","publishedAt","2026-10-01","wafAt","2026-10-02","source","Acta")),"applications","name",unique);String publication=app.path("publications").get(0).path("id").asText();
        op("retirePublication",publication,id,values("retiredAt","2026-11-04"));
        for(int n=0;n<2;n++)op("addReport","",id,values("reference","REP-"+n,"analyst","Analista","scope","Pruebas v1","analyzedAt","2026-11-04T15:00:00Z","findings",List.of(values("title","Hallazgo","severity","Alta","evidence","Evidencia de prueba"))));
        app=find(operations(),"applications","id",id);assertEquals("Retirada",app.path("publications").get(0).path("status").asText());assertEquals(2,app.path("reports").size());assertEquals(5,app.path("events").size());
        assertEquals(400,client.call("POST","/api/operations/commands",command("addReport",app.path("reports").get(0).path("id").asText(),id,values())).statusCode());
    }
    @Test void storesContractsDeliverablesConformityAndExecutionRelationships(){
        JsonNode contract=newContract();String id=contract.path("id").asText();contract=find(op("saveDeliverable","",id,delivery("Pendiente")),"contracts","id",id);String deliverable=contract.path("deliverables").get(0).path("id").asText();
        var invalid=delivery("Conforme");invalid.put("acceptedAt","");assertEquals(400,client.call("POST","/api/operations/commands",command("saveDeliverable",deliverable,id,invalid)).statusCode());
        op("saveDeliverable",deliverable,id,delivery("Conforme"));
        contract=find(op("saveExecutionReport","",id,values("reference",unique,"title","Informe de ejecución","from","2026-10-01","to","2026-10-31","issuedAt","2026-11-04","author","Proveedor","summary","Actividades registradas","deliverableId",deliverable)),"contracts","id",id);
        assertEquals("Conforme",contract.path("deliverables").get(0).path("status").asText());assertEquals(1,contract.path("reports").size());assertEquals(4,contract.path("events").size());
        assertThrows(org.springframework.dao.DataAccessException.class,()->db.update("UPDATE operation_event SET reason='alterado' WHERE record_id=?",id));
    }
    HttpResponse<byte[]> upload(Map<String,Object> command,byte[] bytes)throws Exception{
        assertDoesNotThrow(()->json.readValue(json.writeValueAsString(command),com.cyberdesk.operations.OperationsService.Command.class));
        String boundary="Cyberdesk"+UUID.randomUUID();java.io.ByteArrayOutputStream body=new java.io.ByteArrayOutputStream();
        body.write(("--"+boundary+"\r\nContent-Disposition: form-data; name=\"command\"\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n"+json.writeValueAsString(command)+"\r\n--"+boundary+"\r\nContent-Disposition: form-data; name=\"file\"; filename=\"informe.pdf\"\r\nContent-Type: application/pdf\r\n\r\n").getBytes(StandardCharsets.UTF_8));body.write(bytes);body.write(("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.UTF_8));
        return client.http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/operations/documents")).header("X-XSRF-TOKEN",client.csrf()).header("Content-Type","multipart/form-data; boundary="+boundary).POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray())).build(),HttpResponse.BodyHandlers.ofByteArray());
    }
    @Test void uploadsAndDownloadsImmutableDocumentVersionsFromPostgres()throws Exception{
        String id=newContract().path("id").asText();var document=values("title","Informe","kind","Informe de ejecución","version","1","supersedesId","","reference","","issuedAt","2026-11-04","author","Proveedor","deliverableId","","reportId","");byte[] bytes="%PDF-evidencia-sintetica".getBytes(StandardCharsets.UTF_8);
        var response=upload(command("addContractDocument","",id,document),bytes);assertEquals(200,response.statusCode(),new String(response.body(),StandardCharsets.UTF_8));JsonNode saved=json.readTree(response.body());JsonNode doc=find(saved,"contracts","id",id).path("documents").get(0);String docId=doc.path("id").asText();
        var download=client.http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/operations/documents/"+docId+"/file")).GET().build(),HttpResponse.BodyHandlers.ofByteArray());assertEquals(200,download.statusCode());assertArrayEquals(bytes,download.body());assertTrue(download.headers().firstValue("Content-Disposition").orElse("").startsWith("attachment"));assertEquals("nosniff",download.headers().firstValue("X-Content-Type-Options").orElse(""));
        document.put("version","2");document.put("supersedesId",docId);document.put("reference","REF-2");var next=op("addContractDocument","",id,document);assertEquals(2,find(next,"contracts","id",id).path("documents").size());
        assertThrows(org.springframework.dao.DataAccessException.class,()->db.update("UPDATE operation_file SET filename='otro' WHERE document_id=?",docId));
    }
    Map<String,Object> batch(String at,String ip,String version){var map=values("agentId",0,"assetId",1,"hostname",2,"ip",3,"observedAt",4,"version",5,"platform",6);return values("batch",values("file","inventario.csv","source",unique,"observedAt","","mapping",map,"total",1),"rows",List.of(values("line",2,"original",List.of("AG-001","ACTIVO-001","HOST-"+unique,ip,at,version,"Windows 11"),"values",values("agentId","FORGED","hostname","FORGED"))));}
    @Test void importsCsvIdempotentlyDerivesRawValuesAndKeepsIpChronology(){
        var data=batch("2026-11-04T10:00:00-05:00","192.0.2.20","8.10");JsonNode snapshot=op("confirmBatch","","",data);JsonNode endpoint=find(snapshot,"endpoints","source",unique);assertEquals("AG-001",endpoint.path("agentId").asText());assertEquals("2026-11-04T15:00:00Z",endpoint.path("observedAt").asText());
        op("confirmBatch","","",data);endpoint=find(operations(),"endpoints","source",unique);assertEquals(1,endpoint.path("observations").size());
        op("confirmBatch","","",batch("2026-10-01T15:00:00Z","192.0.2.10","8.8"));endpoint=find(operations(),"endpoints","source",unique);assertEquals(2,endpoint.path("observations").size());assertEquals("8.10",endpoint.path("version").asText());
        assertEquals(400,client.call("POST","/api/operations/commands",command("confirmBatch","","",batch("2026-11-04T15:00:00Z","192.0.2.99","9.0"))).statusCode());
        op("reviewEndpoint",endpoint.path("id").asText(),"",values("decision","Retiro propuesto"));assertEquals(2,find(operations(),"endpoints","source",unique).path("observations").size());
    }
    @Test void recordsMonthlyCountsAndDerivesSelectedEquipmentServerSide(){
        op("confirmBatch","","",batch("2026-11-04T15:00:00Z","192.0.2.10","8.10"));String month=(3000+new Random().nextInt(6000))+"-11";var data=values("month",month,"installedCount",999,"mode","inventory-selection","source",unique,"reportDate","2026-11-04","notes","Corte mensual","equipmentKeys",List.of(json.writeValueAsString(List.of(unique,"ACTIVO-001"))));
        JsonNode saved=find(op("saveXdrMonth","","",data),"xdrMonths","month",month);assertEquals(1,saved.path("installedCount").asInt());assertEquals(1,saved.path("equipment").size());
        data.put("mode","reported-total");data.put("installedCount",0);saved=find(op("saveXdrMonth",saved.path("id").asText(),"",data),"xdrMonths","month",month);assertEquals(0,saved.path("installedCount").asInt());assertEquals(2,saved.path("events").size());assertEquals(1,saved.path("events").get(1).path("before").path("installedCount").asInt());
        assertEquals(409,client.call("POST","/api/operations/commands",command("saveXdrMonth","","",data)).statusCode());
    }
    @Test void keepsDifferentAgentsOfTheSameIdentifiedAssetForDuplicateReview(){
        var original=batch("2026-11-04T15:00:00Z","192.0.2.1","8.10");op("confirmBatch","","",original);
        var another=batch("2026-11-03T15:00:00Z","192.0.2.2","8.8");another.put("rows",List.of(values("line",2,"original",List.of("AG-002","ACTIVO-001","HOST-"+unique,"192.0.2.2","2026-11-03T15:00:00Z","8.8","Windows 11"),"values",values())));op("confirmBatch","","",another);
        assertEquals(2,db.queryForObject("SELECT count(*) FROM operation_record WHERE kind='endpoint' AND data->>'source'=?",Long.class,unique));
        var unidentified=batch("2026-11-03T15:00:00Z","192.0.2.3","8.8");unidentified.put("rows",List.of(values("line",2,"original",List.of("AG-003","","HOST-"+unique,"192.0.2.3","2026-11-03T15:00:00Z","8.8","Windows 11"),"values",values())));assertEquals(400,client.call("POST","/api/operations/commands",command("confirmBatch","","",unidentified)).statusCode());
    }
    @Test void checksOnlyAllowlistedServicesAndDoesNotFollowRedirects(){
        String base="http://127.0.0.1:"+probeTarget.getAddress().getPort();JsonNode saved=find(op("saveService","","",service(base+"/redirect")),"services","name","Servicio "+unique);String id=saved.path("id").asText();var check=client.call("POST","/api/operations/services/"+id+"/check",values());assertEquals(200,check.statusCode(),check.body());saved=find(tree(check),"services","id",id);assertEquals(302,saved.path("lastCheck").path("httpStatus").asInt());assertEquals(409,client.call("POST","/api/operations/services/"+id+"/check",values()).statusCode());
        op("observeService",id,"",values("status","Inconcluso","notes","Revisión visual pendiente"));saved=find(op("saveService",id,"",service("http://localhost:"+probeTarget.getAddress().getPort()+"/")),"services","id",id);assertTrue(saved.path("observation").isNull());assertFalse(saved.has("lastCheck"));
        // New service avoids cooldown; DNS/IP mismatch is rejected before connecting.
        var secondService=service("http://localhost:"+probeTarget.getAddress().getPort()+"/");secondService.put("name","Segundo "+unique);saved=find(op("saveService","","",secondService),"services","name","Segundo "+unique);
        assertEquals(422,client.call("POST","/api/operations/services/"+saved.path("id").asText()+"/check",values()).statusCode());
        saved=find(op("saveService","","",service("http://192.0.2.1/")),"services","url","http://192.0.2.1/");assertEquals(422,client.call("POST","/api/operations/services/"+saved.path("id").asText()+"/check",values()).statusCode());
    }
    @Test void operationsRequireRolesCsrfAndRejectStaleOrForgedWrites(){
        Client anonymous=new Client();assertEquals(401,anonymous.call("GET","/api/operations",null).statusCode());UserView viewer=fixture("VIEWER",false);Client readOnly=new Client();readOnly.login(viewer.email(),password);assertEquals(200,readOnly.call("GET","/api/operations",null).statusCode());
        var command=command("saveSupplier","","",supplier());assertEquals(403,readOnly.call("POST","/api/operations/commands",command).statusCode());assertEquals(403,client.send("POST","/api/operations/commands",json.writeValueAsString(command),false,false).statusCode());
        var forged=supplier();forged.put("actor","Impostor");assertEquals(400,client.call("POST","/api/operations/commands",command("saveSupplier","","",forged)).statusCode());
        op("addGroup","","",values("name",unique,"description","","sourceId",unique));assertEquals(409,client.call("POST","/api/operations/commands",command).statusCode());
        UserView analyst=fixture("ANALYST",false);Client operator=new Client();operator.login(analyst.email(),password);assertEquals(200,operator.call("POST","/api/operations/commands",command("saveSupplier","","",supplier())).statusCode());
    }
    @Test void concurrentOperationWritesAreAtomicAndDoNotLoseHistory(){
        var command=command("addGroup","","",values("name",unique,"description","Prueba concurrente","sourceId",unique));var a=CompletableFuture.supplyAsync(()->client.call("POST","/api/operations/commands",command));var b=CompletableFuture.supplyAsync(()->client.call("POST","/api/operations/commands",command));var statuses=new ArrayList<>(List.of(a.join().statusCode(),b.join().statusCode()));Collections.sort(statuses);assertEquals(List.of(200,409),statuses);
        JsonNode group=find(operations(),"groups","name",unique);assertEquals(1,group.path("events").size());
    }
    @Test void rejectsCrossContractLinksAndRollsBackWholeCsvBatch(){
        String contractId=newContract().path("id").asText();JsonNode contract=find(op("saveDeliverable","",contractId,delivery("Pendiente")),"contracts","id",contractId);String deliveryId=contract.path("deliverables").get(0).path("id").asText();unique=UUID.randomUUID().toString().substring(0,12);String otherId=newContract().path("id").asText();long revision=operations().path("revision").asLong();
        assertEquals(400,client.call("POST","/api/operations/commands",command("saveExecutionReport","",otherId,values("reference",unique,"title","Informe","from","","to","","issuedAt","","author","Proveedor","summary","No debe guardarse","deliverableId",deliveryId))).statusCode());assertEquals(revision,operations().path("revision").asLong());assertEquals(0,find(operations(),"contracts","id",otherId).path("reports").size());
        var data=batch("2026-11-04T15:00:00Z","192.0.2.1","8.10");var first=((List<?>)data.get("rows")).get(0);var conflict=values("line",3,"original",List.of("AG-001","ACTIVO-001","HOST-"+unique,"192.0.2.2","2026-11-04T15:00:00Z","9.0","Windows 11"),"values",values());data.put("rows",List.of(first,conflict));@SuppressWarnings("unchecked") var header=(Map<String,Object>)data.get("batch");header.put("total",2);
        assertEquals(400,client.call("POST","/api/operations/commands",command("confirmBatch","","",data)).statusCode());assertEquals(revision,operations().path("revision").asLong());assertEquals(0,db.queryForObject("SELECT count(*) FROM operation_record WHERE kind='endpoint' AND data->>'source'=?",Long.class,unique));
    }
    @Test void boundsOperationJsonAndMultipartFiles()throws Exception{
        String oversized="x".repeat(8*1024*1024+1);assertEquals(413,client.send("POST","/api/operations/commands",oversized,true,false).statusCode());assertEquals(413,client.send("POST","/api/operations/commands",oversized,true,true).statusCode());
        var document=values("title","Grande","kind","Otro","version","1","supersedesId","","reference","","issuedAt","","author","Proveedor","deliverableId","","reportId","");var r=upload(command("addContractDocument","","missing",document),new byte[8*1024*1024+1]);assertEquals(413,r.statusCode(),new String(r.body(),StandardCharsets.UTF_8));
        assertEquals(400,client.call("POST","/api/operations/commands",values("id","","parentId","","reason","Comando incompleto","version",operations().path("revision").asLong(),"data",values())).statusCode());
    }
    @Test void actuatorPublicHealthAndProbesExposeOnlyStatus(){
        Client anonymous=new Client();
        for(String path:List.of("/api/health","/actuator/health","/actuator/health/liveness","/actuator/health/readiness")){
            var response=anonymous.call("GET",path,null);assertEquals(200,response.statusCode(),response.body());
            var allowed=path.equals("/actuator/health")?Set.of("status","groups"):Set.of("status");
            assertTrue(allowed.containsAll(tree(response).propertyNames()),response.body());assertEquals("UP",tree(response).path("status").asText());
            if(tree(response).has("groups"))assertEquals(json.readTree("[\"liveness\",\"readiness\"]"),tree(response).path("groups"));
            assertFalse(response.body().contains("jdbc:"));assertFalse(response.body().contains("components"));
        }
        assertEquals(200,anonymous.call("HEAD","/actuator/health",null).statusCode());
        assertEquals(401,anonymous.call("GET","/actuator/metrics",null).statusCode());
        assertEquals(401,anonymous.call("GET","/actuator/health/readiness/db",null).statusCode());
        // Hidden health components remain unavailable even to an administrator.
        assertEquals(404,client.call("GET","/actuator/health/readiness/db",null).statusCode());
        assertEquals(404,client.call("GET","/actuator/health/liveness/db",null).statusCode());
    }
    @Test void actuatorMetricsRequireAnActiveAdministratorAndDangerousEndpointsStayUnavailable(){
        var metrics=client.call("GET","/actuator/metrics",null);assertEquals(200,metrics.statusCode(),metrics.body());assertTrue(tree(metrics).path("names").isArray());
        var memory=client.call("GET","/actuator/metrics/jvm.memory.used",null);assertEquals(200,memory.statusCode(),memory.body());assertTrue(tree(memory).path("measurements").isArray());
        assertEquals(200,client.call("HEAD","/actuator/metrics",null).statusCode());
        for(String role:List.of("VIEWER","ANALYST")){UserView user=fixture(role,false);Client reader=new Client();reader.login(user.email(),password);assertEquals(403,reader.call("GET","/actuator/metrics",null).statusCode());assertEquals(200,reader.call("GET","/actuator/health",null).statusCode());}
        UserView temporary=fixture("ADMIN",true);Client pending=new Client();pending.login(temporary.email(),password);assertEquals(403,pending.call("GET","/actuator/metrics",null).statusCode());assertEquals(200,pending.call("GET","/actuator/health",null).statusCode());
        for(String path:List.of("env","configprops","beans","mappings","heapdump","threaddump","loggers","shutdown","sessions","flyway","info"))assertEquals(404,client.call("GET","/actuator/"+path,null).statusCode(),path);
        assertEquals(404,client.call("GET","/actuator",null).statusCode());
        assertEquals(403,client.call("POST","/actuator/shutdown",values()).statusCode());assertEquals(403,client.call("POST","/actuator/metrics",values()).statusCode());
    }
    @Test void actuatorReadinessCanRefuseTrafficWithoutFailingLiveness(){
        try{
            org.springframework.boot.availability.AvailabilityChangeEvent.publish(context,org.springframework.boot.availability.ReadinessState.REFUSING_TRAFFIC);
            Client anonymous=new Client();var readiness=anonymous.call("GET","/actuator/health/readiness",null);assertEquals(503,readiness.statusCode(),readiness.body());assertEquals("OUT_OF_SERVICE",tree(readiness).path("status").asText());assertEquals(1,tree(readiness).size());
            assertEquals(200,anonymous.call("GET","/actuator/health/liveness",null).statusCode());
        }finally{org.springframework.boot.availability.AvailabilityChangeEvent.publish(context,org.springframework.boot.availability.ReadinessState.ACCEPTING_TRAFFIC);}
        assertEquals(200,new Client().call("GET","/actuator/health/readiness",null).statusCode());
    }
    @Test void actuatorRevokesExistingSessionsAfterPermissionChanges(){
        UserView user=fixture("ADMIN",false);Client other=new Client();other.login(user.email(),password);assertEquals(200,other.call("GET","/actuator/metrics",null).statusCode());
        assertEquals(200,client.call("PATCH","/api/users/"+user.id(),values("role","VIEWER","active",true)).statusCode());assertEquals(401,other.call("GET","/actuator/metrics",null).statusCode());
        other.login(user.email(),password);assertEquals(403,other.call("GET","/actuator/metrics",null).statusCode());
    }
    @Test void serviceMethodSecurityPreventsBypassingHttpPermissions(){
        var security=org.springframework.security.core.context.SecurityContextHolder.getContext();var previous=security.getAuthentication();
        try{
            security.setAuthentication(null);
            assertThrows(org.springframework.security.authentication.AuthenticationCredentialsNotFoundException.class,()->operationService.command(null,null));
            security.setAuthentication(org.springframework.security.authentication.UsernamePasswordAuthenticationToken.authenticated("viewer",null,List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_VIEWER"))));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->operationService.command(null,null));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->operationService.document(null,null,null));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->ticketService.create(null,null));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->ticketService.update("missing",null,null));
            assertThrows(org.springframework.security.access.AccessDeniedException.class,()->serviceProbe.check("missing",null));
        }finally{security.setAuthentication(previous);}
    }
    @Test void beanValidationRejectsMalformedOperationCommandsWithoutLeakingValuesOrWritingData()throws Exception{
        long version=operations().path("revision").asLong();var valid=command("saveSupplier","","",supplier());
        List<Map<String,Object>> malformed=new ArrayList<>();
        for(var pair:List.of(values("type"," "),values("type","x".repeat(61)),values("reason","short"),values("reason"," ".repeat(12)),values("id","bad/id"),values("parentId","x".repeat(101)),values("version",0),values("version",-1))){var input=new LinkedHashMap<>(valid);input.putAll(pair);malformed.add(input);}
        for(String field:List.of("type","reason","version","data")){var input=new LinkedHashMap<>(valid);input.remove(field);malformed.add(input);}
        for(var input:malformed){var response=client.call("POST","/api/operations/commands",input);assertEquals(400,response.statusCode(),response.body());assertEquals("VALIDATION",tree(response).path("error").path("code").asText());assertFalse(response.body().contains("x".repeat(61)));}
        var document=values("title","Documento","kind","Otro","version","1","supersedesId","","reference","REF","issuedAt","","author","Proveedor","deliverableId","","reportId","");var invalidDocument=command("addContractDocument","","missing",document);invalidDocument.put("reason","short");var upload=upload(invalidDocument,"contenido".getBytes(StandardCharsets.UTF_8));assertEquals(400,upload.statusCode(),new String(upload.body(),StandardCharsets.UTF_8));
        assertEquals(400,upload(null,new byte[0]).statusCode());
        assertEquals(version,operations().path("revision").asLong());
        assertEquals(403,client.call("DELETE","/api/operations/commands",values()).statusCode());assertEquals(403,client.call("PUT","/api/users",values()).statusCode());
    }
}
