package com.cyberdesk.operations;

import com.cyberdesk.api.ApiException;
import com.cyberdesk.users.UserAccount;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.*;

@Repository
public class OperationRepository {
    final JdbcTemplate db; final ObjectMapper json;
    public OperationRepository(JdbcTemplate db,ObjectMapper json){this.db=db;this.json=json;}
    JdbcTemplate jdbc(){return db;}
    ObjectMapper mapper(){return json;}
    public record Row(String kind,String id,String parentKind,String parentId,ObjectNode data){}
    List<Row> rows(){return db.query("SELECT kind,id,parent_kind,parent_id,data::text FROM operation_record ORDER BY created_at,id",(r,n)->new Row(r.getString(1),r.getString(2),r.getString(3),r.getString(4),(ObjectNode)json.readTree(r.getString(5))));}
    ObjectNode get(String kind,String id){return db.query("SELECT data::text FROM operation_record WHERE kind=? AND id=?",(r,n)->(ObjectNode)json.readTree(r.getString(1)),kind,id).stream().findFirst().orElseThrow(()->new ApiException(404,"NOT_FOUND","El registro no está disponible."));}
    boolean exists(String kind,String id){return Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM operation_record WHERE kind=? AND id=?)",Boolean.class,kind,id));}
    List<ObjectNode> all(String kind){return db.query("SELECT data::text FROM operation_record WHERE kind=? ORDER BY created_at,id",(r,n)->(ObjectNode)json.readTree(r.getString(1)),kind);}
    List<ObjectNode> children(String kind,String parent){return db.query("SELECT data::text FROM operation_record WHERE kind=? AND parent_id=? ORDER BY created_at,id",(r,n)->(ObjectNode)json.readTree(r.getString(1)),kind,parent);}
    void requireChild(String kind,String id,String parent){if(!id.isEmpty()&&!Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM operation_record WHERE kind=? AND id=? AND parent_id=?)",Boolean.class,kind,id,parent)))throw ApiException.invalid("La relación debe pertenecer al mismo registro padre.");}
    void save(String kind,ObjectNode value,String parentKind,String parentId,UserAccount actor){
        db.update("INSERT INTO operation_record(kind,id,parent_kind,parent_id,data,created_by) VALUES(?,?,?,?,?::jsonb,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data,updated_at=clock_timestamp()",kind,value.path("id").asText(),parentKind,parentId,json.writeValueAsString(value),actor.id());
    }
    void link(String kind,String id,String relation,String target,String targetId){if(targetId.isEmpty())return;get(target,targetId);db.update("INSERT INTO operation_link VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",kind,id,relation,target,targetId);}
    void clearLinks(String kind,String id){db.update("DELETE FROM operation_link WHERE source_kind=? AND source_id=?",kind,id);}
    void event(String kind,String id,String action,String reason,String source,JsonNode before,JsonNode after,UserAccount actor){
        db.update("INSERT INTO operation_event(id,kind,record_id,actor_id,actor,action,reason,source,previous,registered) VALUES(?,?,?,?,?,?,?,?,?::jsonb,?::jsonb)",UUID.randomUUID(),kind,id,actor.id(),actor.name(),action,reason,source,before==null?null:json.writeValueAsString(before),after==null?null:json.writeValueAsString(after));
        db.update("INSERT INTO audit_event(actor_id,action,target) VALUES(?,?,?)",actor.id(),action,kind+":"+id);
    }
    long revision(boolean lock){return db.queryForObject("SELECT version FROM operation_revision WHERE singleton=true"+(lock?" FOR UPDATE":""),Long.class);}
    void advance(){db.update("UPDATE operation_revision SET version=version+1 WHERE singleton=true");}
    ObjectNode snapshot(){
        ObjectNode data=json.createObjectNode();Map<String,String> roots=Map.ofEntries(Map.entry("identity","identities"),Map.entry("group","groups"),Map.entry("access","access"),Map.entry("server","servers"),Map.entry("application","applications"),Map.entry("endpoint","endpoints"),Map.entry("supplier","suppliers"),Map.entry("contract","contracts"),Map.entry("month","xdrMonths"),Map.entry("service","services"));
        roots.values().forEach(data::putArray);ArrayNode batches=json.createArrayNode();List<Row> rows=rows();Map<String,ObjectNode> map=new HashMap<>();
        for(Row row:rows){ObjectNode value=row.data().deepCopy();map.put(row.kind()+":"+row.id(),value);if(roots.containsKey(row.kind())){value.putArray("events");((ArrayNode)data.get(roots.get(row.kind()))).add(value);}if(row.kind().equals("batch"))batches.add(value);}
        for(Row row:rows){ObjectNode value=map.get(row.kind()+":"+row.id());switch(row.kind()){case "application"->{value.putArray("publications");value.putArray("reports");}case "contract"->{value.putArray("deliverables");value.putArray("reports");value.putArray("documents");}case "endpoint"->value.putArray("observations");default->{}}}
        Map<String,String> children=Map.of("publication","publications","analysis","reports","deliverable","deliverables","execution","reports","document","documents","observation","observations");
        for(Row row:rows)if(children.containsKey(row.kind())){ObjectNode parent=map.get(row.parentKind()+":"+row.parentId());if(parent!=null)((ArrayNode)parent.get(children.get(row.kind()))).add(map.get(row.kind()+":"+row.id()));}
        db.query("SELECT * FROM operation_event ORDER BY sequence",(org.springframework.jdbc.core.RowCallbackHandler) r->{ObjectNode value=map.get(r.getString("kind")+":"+r.getString("record_id"));if(value!=null&&value.has("events")){ObjectNode event=json.createObjectNode().put("id",r.getString("id")).put("at",r.getTimestamp("at").toInstant().toString()).put("actor",r.getString("actor")).put("actorId",r.getString("actor_id")).put("action",r.getString("action")).put("reason",r.getString("reason")).put("source",r.getString("source"));if(r.getString("previous")!=null)event.set("before",json.readTree(r.getString("previous")));if(r.getString("registered")!=null)event.set("after",json.readTree(r.getString("registered")));((ArrayNode)value.get("events")).add(event);}});
        db.query("SELECT DISTINCT ON(service_id) * FROM service_check ORDER BY service_id,sequence DESC",(org.springframework.jdbc.core.RowCallbackHandler) r->{ObjectNode value=map.get("service:"+r.getString("service_id"));if(value!=null&&value.path("url").asText().equals(r.getString("url"))){ObjectNode check=json.createObjectNode().put("at",r.getTimestamp("at").toInstant().toString()).put("result",r.getString("result")).put("durationMs",r.getLong("duration_ms")).put("detail",r.getString("detail"));if(r.getObject("http_status")==null)check.putNull("httpStatus");else check.put("httpStatus",r.getInt("http_status"));value.set("lastCheck",check);}});
        return json.createObjectNode().set("data",data).put("revision",revision(false)).set("batches",batches).put("serverTime",java.time.Instant.now().toString());
    }
}
