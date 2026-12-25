package com.cyberdesk.tickets;

import com.cyberdesk.api.ApiException;
import com.cyberdesk.users.UserAccount;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Validator;
import jakarta.validation.constraints.*;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.text.Normalizer;
import java.time.Instant;
import java.util.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
public class TicketLinkService {
    public static final Set<String> KINDS = Set.of("identity","group","access","server","application","endpoint","supplier","contract","service");
    private static final String LABEL = "coalesce(nullif(r.data->>'name',''),nullif(r.data->>'title',''),nullif(r.data->>'hostname',''),r.id)";
    private static final String COLUMNS = "r.kind,r.id,"+LABEL+" AS label,concat_ws(' · ',nullif(r.data->>'username',''),nullif(r.data->>'domain',''),nullif(r.data->>'agentId',''),nullif(r.data->>'reference',''),nullif(r.data->>'owner','')) AS detail,coalesce(r.data->>'kind','') AS category";
    private final JdbcTemplate db;
    private final TicketService tickets;
    private final Validator validator;
    private final ApplicationEventPublisher events;
    public TicketLinkService(JdbcTemplate db, TicketService tickets, Validator validator, ApplicationEventPublisher events) { this.db=db; this.tickets=tickets; this.validator=validator; this.events=events; }
    public record RecordOption(String kind,String id,String label,String detail,String category) {}
    public record Link(RecordOption record,boolean active,Instant at,String actor,String reason) {}
    public record Change(@NotBlank @Pattern(regexp="link|unlink") String action,
                         @NotBlank @Size(max=40) String kind,
                         @NotBlank @Size(max=100) @Pattern(regexp="[A-Za-z0-9_-]+") String recordId,
                         @NotBlank @Size(min=8,max=1000) String reason,
                         @NotNull @Positive Long version) {}
    private static RecordOption option(ResultSet r) throws SQLException { return new RecordOption(r.getString("kind"),r.getString("id"),r.getString("label"),r.getString("detail"),r.getString("category")); }
    private static void kind(String value) { if(!KINDS.contains(value)) throw ApiException.invalid("Tipo de registro no vinculable."); }
    private static void page(int page,int limit) { if(page<1||page>1_000_000||limit<1||limit>50) throw ApiException.invalid("Paginación no válida (1 a 50 registros por página)."); }
    private RecordOption record(String kind,String id) {
        kind(kind);
        if(id==null||!id.matches("[A-Za-z0-9_-]{1,100}")) throw ApiException.invalid("Identificador de registro no válido.");
        return db.query("SELECT "+COLUMNS+" FROM operation_record r WHERE r.kind=? AND r.id=?",(r,n)->option(r),kind,id)
                .stream().findFirst().orElseThrow(()->new ApiException(404,"NOT_FOUND","El registro relacionado no está disponible."));
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Map<String,Object> options(String kind,String query,int page,int limit) {
        kind(kind); page(page,limit);
        if(query.length()>200) throw ApiException.invalid("La búsqueda admite hasta 200 caracteres.");
        String search="%"+query.trim().replace("\\","\\\\").replace("%","\\%").replace("_","\\_")+"%";
        String where=" WHERE r.kind=? AND concat_ws(' ',r.id,r.data->>'name',r.data->>'title',r.data->>'hostname',r.data->>'username',r.data->>'domain',r.data->>'agentId',r.data->>'reference',r.data->>'owner') ILIKE ?";
        long total=db.queryForObject("SELECT count(*) FROM operation_record r"+where,Long.class,kind,search);
        var items=db.query("SELECT "+COLUMNS+" FROM operation_record r"+where+" ORDER BY label,r.id LIMIT ? OFFSET ?",(r,n)->option(r),kind,search,limit,(long)(page-1)*limit);
        return Map.of("items",items,"total",total,"page",page,"limit",limit);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Map<String,Object> links(String id,boolean retired,int page,int limit) {
        page(page,limit); var ticket=tickets.get(id); long number=TicketService.number(id);
        String where=" WHERE l.ticket_number=?"+(retired?"":" AND l.active");
        long total=db.queryForObject("SELECT count(*) FROM ticket_record_link l"+where,Long.class,number);
        var items=db.query("SELECT "+COLUMNS+",l.active,l.updated_at,l.actor,l.reason FROM ticket_record_link l JOIN operation_record r ON r.kind=l.record_kind AND r.id=l.record_id"+where+" ORDER BY l.active DESC,l.updated_at DESC,r.kind,r.id LIMIT ? OFFSET ?",
                (r,n)->new Link(option(r),r.getBoolean("active"),r.getTimestamp("updated_at").toInstant(),r.getString("actor"),r.getString("reason")),number,limit,(long)(page-1)*limit);
        return Map.of("items",items,"total",total,"page",page,"limit",limit,"ticketVersion",ticket.version());
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Map<String,Object> related(String kind,String id,boolean retired,int page,int limit) {
        page(page,limit); var record=record(kind,id);
        String where=" WHERE l.record_kind=? AND l.record_id=?"+(retired?"":" AND l.active");
        long total=db.queryForObject("SELECT count(*) FROM ticket_record_link l"+where,Long.class,kind,id);
        var items=db.query("SELECT t.number,t.title,t.kind,t.status,t.priority,l.active,l.updated_at,l.actor,l.reason FROM ticket_record_link l JOIN ticket t ON t.number=l.ticket_number"+where+" ORDER BY l.active DESC,l.updated_at DESC,t.number DESC LIMIT ? OFFSET ?",
                (r,n)->Map.of("id","CYB-"+r.getLong("number"),"title",r.getString("title"),"kind",r.getString("kind"),"status",r.getString("status"),"priority",r.getString("priority"),"active",r.getBoolean("active"),"at",r.getTimestamp("updated_at").toInstant(),"actor",r.getString("actor"),"reason",r.getString("reason")),kind,id,limit,(long)(page-1)*limit);
        return Map.of("record",record,"items",items,"total",total,"page",page,"limit",limit);
    }
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','ANALYST')")
    public TicketModels.Ticket change(String id,Change change,UserAccount actor) {
        if(change==null) throw ApiException.invalid("Faltan los datos del vínculo.");
        var violations=validator.validate(change); if(!violations.isEmpty()) throw new ConstraintViolationException(violations);
        long number=TicketService.number(id);
        var versions=db.query("SELECT version FROM ticket WHERE number=? FOR UPDATE",(r,n)->r.getLong(1),number);
        if(versions.isEmpty()) throw new ApiException(404,"NOT_FOUND","El ticket no está disponible.");
        if(change.version().longValue()!=versions.getFirst()) throw new ApiException(409,"STALE_TICKET","Otra persona actualizó este ticket. Actualiza los datos y revisa el vínculo antes de guardar.");
        var record=record(change.kind(),change.recordId());
        String reason=Normalizer.normalize(change.reason().trim(),Normalizer.Form.NFC);
        if(reason.length()<8) throw ApiException.invalid("Explica el motivo con al menos 8 caracteres.");
        boolean link=change.action().equals("link");
        var states=db.query("SELECT active FROM ticket_record_link WHERE ticket_number=? AND record_kind=? AND record_id=?",(r,n)->r.getBoolean(1),number,record.kind(),record.id());
        if(link&&!states.isEmpty()&&states.getFirst()) throw new ApiException(409,"LINK_ALREADY_ACTIVE","Este registro ya está relacionado con el ticket.");
        if(!link&&(states.isEmpty()||!states.getFirst())) throw ApiException.invalid("El vínculo ya está retirado o no existe.");
        db.update("INSERT INTO ticket_record_link(ticket_number,record_kind,record_id,active,actor_id,actor,reason) VALUES(?,?,?,?,?,?,?) ON CONFLICT(ticket_number,record_kind,record_id) DO UPDATE SET active=excluded.active,updated_at=clock_timestamp(),actor_id=excluded.actor_id,actor=excluded.actor,reason=excluded.reason",
                number,record.kind(),record.id(),link,actor.id(),actor.name(),reason);
        String action=link?"Registro relacionado":"Vínculo retirado";
        db.update("INSERT INTO ticket_event(id,ticket_number,actor_id,actor,action,detail) VALUES(?,?,?,?,?,?)",UUID.randomUUID(),number,actor.id(),actor.name(),action,record.kind()+" / "+record.id()+" · "+record.label()+". Motivo: "+reason);
        db.update("INSERT INTO audit_event(actor_id,action,target) VALUES(?,?,?)",actor.id(),action,id+" / "+record.kind()+":"+record.id());
        db.update("UPDATE ticket SET version=version+1,updated_at=clock_timestamp() WHERE number=?",number);
        events.publishEvent(new TicketChanged(id));
        return tickets.get(id);
    }
}
