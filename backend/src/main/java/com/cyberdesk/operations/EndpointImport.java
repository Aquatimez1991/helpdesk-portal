package com.cyberdesk.operations;

import com.cyberdesk.api.ApiException;
import com.cyberdesk.users.UserAccount;
import java.time.Instant;
import java.util.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.*;
import static com.cyberdesk.operations.OperationsService.*;

/** Revalidates selected CSV rows against current committed inventory. Client categories/targets are never trusted. */
class EndpointImport {
    private final OperationRepository repo;
    EndpointImport(OperationRepository repo){this.repo=repo;}
    private String agentKey(String source,String agent){return repo.mapper().writeValueAsString(List.of(key(source),key(agent)));}
    void apply(OperationsService.Command command,UserAccount actor){
        ObjectNode data=command.data();fields(data,"batch rows");JsonNode input=data.path("batch");if(!(input instanceof ObjectNode batchInput))throw ApiException.invalid("Falta el lote.");
        fields(batchInput,"file source observedAt mapping total");String source=text(input,"source",500,true);String file=text(input,"file",500,true);String declaredAt=instant(text(input,"observedAt",100,false));long total=integer(input,"total",9007199254740991L);
        if(!input.path("mapping").isObject())throw ApiException.invalid("Mapeo no válido.");Map<String,Integer> mapping=new LinkedHashMap<>();input.path("mapping").properties().forEach(e->{if(!List.of("agentId","assetId","hostname","domain","username","platform","version","connection","health","ip","observedAt","lastSeen").contains(e.getKey())||!e.getValue().isIntegralNumber()||!e.getValue().canConvertToInt()||e.getValue().asInt()<-1||e.getValue().asInt()>10000)throw ApiException.invalid("Columna de mapeo no válida.");mapping.put(e.getKey(),e.getValue().asInt());});
        Set<Integer> usedColumns=new HashSet<>();for(int column:mapping.values())if(column>=0&&!usedColumns.add(column))throw ApiException.invalid("Una columna no puede representar dos campos.");
        if(mapping.getOrDefault("agentId",-1)<0||mapping.getOrDefault("hostname",-1)<0)throw ApiException.invalid("Mapea agente y hostname.");
        ArrayNode rows=array(data,"rows");if(rows.isEmpty())throw ApiException.invalid("Selecciona propuestas antes de confirmar.");if(total<rows.size())throw ApiException.invalid("El total de filas no coincide con la selección.");
        String batchId=id("batch");Map<String,ObjectNode> agents=new HashMap<>();Map<String,List<ObjectNode>> names=new HashMap<>();
        for(ObjectNode e:repo.all("endpoint")){agents.put(agentKey(e.path("source").asText(),e.path("agentId").asText()),e);names.computeIfAbsent(key(e.path("hostname").asText()),k->new ArrayList<>()).add(e);}
        Set<String> seenObservations=new HashSet<>();Map<String,JsonNode> states=new HashMap<>();for(ObjectNode o:repo.all("observation")){seenObservations.add(observationKey(o));states.put(stateKey(o.path("source").asText(),o.path("agentId").asText(),o.path("observedAt").asText()),o.path("snapshot"));}
        int applied=0,unchanged=0;Set<Long> lineNumbers=new HashSet<>();
        for(JsonNode row:rows){if(!(row instanceof ObjectNode r))throw ApiException.invalid("Fila no válida.");fields(r,"line original values");long line=integer(r,"line",9007199254740991L);if(line<2||!lineNumbers.add(line))throw ApiException.invalid("Fila repetida o sin referencia de origen.");if(!(r.path("values") instanceof ObjectNode values))throw ApiException.invalid("Valores no válidos.");
            fields(values,"agentId assetId hostname domain username platform version connection health ip observedAt lastSeen");
            ArrayNode original=array(r,"original");for(JsonNode cell:original)if(!cell.isString()||cell.asText().length()>10000)throw ApiException.invalid("Celda de origen no válida.");
            // Derive canonical fields from the original cells and declared mapping, never client proposals.
            values=repo.mapper().createObjectNode();for(var m:mapping.entrySet())if(m.getValue()>=0){if(m.getValue()>=original.size())throw ApiException.invalid("La fila no contiene la columna mapeada.");values.put(m.getKey(),java.text.Normalizer.normalize(original.get(m.getValue()).asText().trim(),java.text.Normalizer.Form.NFC));}
            String agent=text(values,"agentId",254,true),host=text(values,"hostname",500,true),asset=optional(values,"assetId",254),user=optional(values,"username",254);
            String at=instant(optional(values,"observedAt",100));if(at.isEmpty())at=declaredAt;if(at.isEmpty())throw ApiException.invalid("Falta la fecha observada de la fila.");
            String ip=ip(optional(values,"ip",100));String lastSeen=instant(optional(values,"lastSeen",100));
            ObjectNode incoming=repo.mapper().createObjectNode().put("hostname",host).put("assetId",asset).put("platform",optional(values,"platform",254)).put("version",optional(values,"version",100)).put("connection",optional(values,"connection",100)).put("health",optional(values,"health",500)).put("lastSeen",lastSeen);
            String stateKey=stateKey(source,agent,at);JsonNode priorState=states.get(stateKey);
            if(priorState!=null)for(String f:List.of("hostname","assetId","platform","version","connection","health","lastSeen"))if(!key(priorState.path(f).asText()).equals(key(incoming.path(f).asText())))throw ApiException.invalid("Datos contradictorios para el mismo agente y momento. Revisa las filas y los antecedentes.");
            states.put(stateKey,incoming);
            ObjectNode endpoint=agents.get(agentKey(source,agent));boolean created=endpoint==null;
            if(created&&names.containsKey(key(host))){boolean sameAsset=!asset.isEmpty()&&names.get(key(host)).stream().anyMatch(e->key(e.path("source").asText()).equals(key(source))&&asset.equals(e.path("assetId").asText()));if(!sameAsset)throw ApiException.invalid("Hay un hostname existente con otro agente sin un activo común verificado. Revisa el identificador de activo antes de importar.");}
            if(!created&&!asset.isEmpty()&&!endpoint.path("assetId").asText().isEmpty()&&!asset.equals(endpoint.path("assetId").asText()))throw ApiException.invalid("El activo contradice la referencia del agente.");
            if(!created&&endpoint.path("observedAt").asText().equals(at))for(String field:List.of("hostname","platform","version","connection","health")){String value=field.equals("hostname")?host:optional(values,field,500);String current=endpoint.path(field).asText();if(!value.isEmpty()&&!current.isEmpty()&&!key(value).equals(key(current)))throw ApiException.invalid("Datos contradictorios para el mismo agente y momento; revisa la corrección.");}
            if(created){endpoint=repo.mapper().createObjectNode().put("id",id("endpoint")).put("agentId",agent).put("assetId",asset).put("source",source).put("hostname",host).put("domain",optional(values,"domain",254)).put("user",user).put("platform",optional(values,"platform",254)).put("version",optional(values,"version",100)).put("connection",optional(values,"connection",100)).put("health",optional(values,"health",500)).put("installed","Registro importado; instalación sin verificar").put("lastSeen",lastSeen).put("observedAt",at).put("decision","Pendiente");}
            ObjectNode observation=repo.mapper().createObjectNode().put("id",id("observation")).put("agentId",endpoint.path("agentId").asText()).put("ip",ip).put("observedAt",at).put("receivedAt",Instant.now().toString()).put("user",user).put("context","No informado").put("source",endpoint.path("source").asText()).put("batchId",batchId);
            if(!seenObservations.add(observationKey(observation))){unchanged++;continue;}
            ObjectNode raw=observation.putObject("originalFields");for(var m:mapping.entrySet())if(m.getValue()>=0){if(m.getValue()>=original.size())throw ApiException.invalid("La fila no contiene la columna mapeada.");raw.put(m.getKey(),original.get(m.getValue()).asText());}
            observation.put("original",raw.path("ip").asText());ObjectNode snapshot=observation.putObject("snapshot").put("hostname",host).put("assetId",asset).put("platform",optional(values,"platform",254)).put("version",optional(values,"version",100)).put("connection",optional(values,"connection",100)).put("health",optional(values,"health",500)).put("lastSeen",lastSeen);
            ObjectNode before=created?null:endpoint.deepCopy();String oldName=key(endpoint.path("hostname").asText());
            if(endpoint.path("assetId").asText().isEmpty()&&!asset.isEmpty())endpoint.put("assetId",asset);
            if(created||endpoint.path("observedAt").asText().isEmpty()||Instant.parse(at).isAfter(Instant.parse(endpoint.path("observedAt").asText()))){endpoint.put("hostname",host).put("observedAt",at).put("user",user);for(String f:List.of("domain","platform","version")){String value=optional(values,f,500);if(!value.isEmpty())endpoint.put(f,value);}endpoint.put("connection",optional(values,"connection",100).isEmpty()?"No informado":values.path("connection").asText());endpoint.put("health",optional(values,"health",500).isEmpty()?"No determinado":values.path("health").asText());if(!lastSeen.isEmpty())endpoint.put("lastSeen",lastSeen);}
            repo.save("endpoint",endpoint,null,null,actor);repo.save("observation",observation,"endpoint",endpoint.path("id").asText(),actor);
            repo.event("endpoint",endpoint.path("id").asText(),"Observación CSV registrada",command.reason()+" · Lote "+batchId+" · Fila "+line,source,before,observation,actor);
            agents.put(agentKey(source,agent),endpoint);String newName=key(endpoint.path("hostname").asText());if(created||!oldName.equals(newName)){String endpointId=endpoint.path("id").asText();if(!created){List<ObjectNode> old=names.get(oldName);if(old!=null){old.removeIf(e->e.path("id").asText().equals(endpointId));if(old.isEmpty())names.remove(oldName);}}names.computeIfAbsent(newName,k->new ArrayList<>()).add(endpoint);}applied++;
        }
        ObjectNode batch=repo.mapper().createObjectNode().put("id",batchId).put("file",file).put("source",source).put("observedAt",declaredAt).put("receivedAt",Instant.now().toString()).put("referenceRevision",command.version()).put("operation","xdr").put("total",total).put("applied",applied).put("actor",actor.name()).put("reason",command.reason()).put("status","Confirmado en servidor");batch.set("mapping",input.path("mapping"));batch.putObject("counts").put("Observación propuesta",applied).put("Sin cambios",unchanged);
        repo.save("batch",batch,null,null,actor);repo.event("batch",batchId,"Lote XDR confirmado",command.reason(),source,null,batch,actor);
    }
    private String observationKey(JsonNode n){return repo.mapper().writeValueAsString(List.of(key(n.path("source").asText()),key(n.path("agentId").asText()),key(n.path("ip").asText()),instant(n.path("observedAt").asText()),key(n.path("user").asText()),n.path("context").asText()));}
    private String stateKey(String source,String agent,String at){return repo.mapper().writeValueAsString(List.of(key(source),key(agent),instant(at)));}
}
