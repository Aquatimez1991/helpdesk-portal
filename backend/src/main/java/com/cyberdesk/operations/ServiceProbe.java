package com.cyberdesk.operations;

import com.cyberdesk.api.ApiException;
import com.cyberdesk.users.UserAccount;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.Semaphore;
import javax.net.ssl.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.node.ObjectNode;

/** HEAD only, pinned destination, verified TLS, no redirects, credentials or response body. */
@Service
public class ServiceProbe {
    private final OperationRepository repo;
    private final TransactionTemplate transaction;
    private final Map<String,Set<String>> targets = new HashMap<>();
    private final Semaphore slots = new Semaphore(2);
    private final Set<String> running = java.util.concurrent.ConcurrentHashMap.newKeySet();
    public ServiceProbe(OperationRepository repo,TransactionTemplate transaction,
            @Value("${cyberdesk.services.probe-targets:}") String configured) {
        this.repo=repo;this.transaction=transaction;
        // origin=literal-IP|literal-IP,origin=literal-IP. Invalid configuration fails closed.
        for(String entry:configured.split(",")) if(!entry.isBlank()) {
            String[] pair=entry.trim().split("=",2);
            if(pair.length!=2)throw new IllegalArgumentException("Invalid service probe target configuration");
            URI uri=url(pair[0]);
            if(!uri.getRawPath().matches("/?")||uri.getRawQuery()!=null||uri.getFragment()!=null)
                throw new IllegalArgumentException("Probe target must be an origin");
            Set<String> addresses=new HashSet<>();
            for(String ip:pair[1].split("\\|"))addresses.add(OperationsService.ip(ip.trim()));
            if(addresses.isEmpty()||addresses.contains(""))throw new IllegalArgumentException("Probe target requires literal IP addresses");
            targets.put(origin(uri),Set.copyOf(addresses));
        }
    }
    static URI url(String value) {
        try {
            URI uri=new URI(value.trim());
            if(!List.of("http","https").contains(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null
                    ||uri.getPort()==0||uri.getPort() >65535||value.matches("(?s).*[\\p{Cntrl}\\s].*"))throw new Exception();
            return uri;
        }catch(Exception e){throw ApiException.invalid("Usa una URL HTTP o HTTPS absoluta, sin credenciales ni espacios.");}
    }
    private static int port(URI uri){return uri.getPort()<0?(uri.getScheme().equals("https")?443:80):uri.getPort();}
    private static String origin(URI uri){return uri.getScheme()+"://"+uri.getHost().toLowerCase(Locale.ROOT)+":"+port(uri);}
    @PreAuthorize("hasAnyRole('ADMIN','ANALYST')")
    public ObjectNode check(String id,UserAccount actor) {
        ObjectNode service=repo.get("service",id);
        if(!service.path("status").asText().equals("Registrado")||!service.path("mode").asText().equals("url"))
            throw ApiException.invalid("Activa el servicio en modo URL para comprobarlo.");
        URI uri=url(service.path("url").asText());Set<String> allowed=targets.get(origin(uri));
        if(allowed==null)throw new ApiException(422,"PROBE_NOT_CONFIGURED","Este destino no está autorizado para comprobación HTTP. Configura SERVICE_PROBE_TARGETS en el servidor.");
        if(!running.add(id))throw new ApiException(409,"CHECK_RUNNING","Este servicio ya tiene una comprobación en curso.");
        if(!slots.tryAcquire()){running.remove(id);throw new ApiException(409,"CHECK_BUSY","Hay comprobaciones en curso. Intenta nuevamente.");}
        try {
            boolean recent=Boolean.TRUE.equals(repo.jdbc().queryForObject("SELECT EXISTS(SELECT 1 FROM service_check WHERE service_id=? AND at>clock_timestamp()-interval '10 seconds')",Boolean.class,id));
            if(recent)throw new ApiException(409,"CHECK_RECENT","Espera diez segundos entre comprobaciones de este servicio.");
            long started=System.nanoTime();Integer status=null;String result="Sin respuesta",detail="No hubo respuesta HTTP dentro del tiempo de espera o falló la conexión/TLS.";
            try {
                InetAddress[] resolved=InetAddress.getAllByName(uri.getHost());
                for(InetAddress address:resolved)if(!allowed.contains(address.getHostAddress()))
                    throw new ApiException(422,"PROBE_ADDRESS_CHANGED","El destino resuelve a una IP no autorizada. Revisa la configuración del servidor.");
                if(resolved.length==0)throw new IOException();
                try(Socket plain=new Socket()) {
                    plain.connect(new InetSocketAddress(resolved[0],port(uri)),3000);plain.setSoTimeout(3000);
                    Socket socket=plain;
                    if(uri.getScheme().equals("https")) {
                        SSLSocket tls=(SSLSocket)((SSLSocketFactory)SSLSocketFactory.getDefault()).createSocket(plain,uri.getHost(),port(uri),false);
                        SSLParameters parameters=tls.getSSLParameters();parameters.setEndpointIdentificationAlgorithm("HTTPS");tls.setSSLParameters(parameters);tls.setSoTimeout(3000);tls.startHandshake();socket=tls;
                    }
                    try(Socket connected=socket) {
                        String path=uri.getRawPath();if(path==null||path.isEmpty())path="/";
                        if(uri.getRawQuery()!=null)path+="?"+uri.getRawQuery();
                        String request="HEAD "+path+" HTTP/1.1\r\nHost: "+uri.getHost()+":"+port(uri)+"\r\nUser-Agent: Cyberdesk-Service-Check\r\nConnection: close\r\n\r\n";
                        connected.getOutputStream().write(request.getBytes(StandardCharsets.US_ASCII));
                        ByteArrayOutputStream line=new ByteArrayOutputStream();InputStream input=connected.getInputStream();
                        long deadline=System.nanoTime()+3_000_000_000L;
                        for(int i=0;i<1024;i++){if(System.nanoTime()>deadline)throw new IOException();int b=input.read();if(b<0)throw new IOException();if(b=='\n')break;line.write(b);}
                        String first=line.toString(StandardCharsets.US_ASCII).trim();
                        if(!first.matches("HTTP/1\\.[01] [1-5][0-9]{2}( .*)?"))throw new IOException();
                        status=Integer.parseInt(first.substring(9,12));result=status<400?"Respuesta HTTP":"Error HTTP";
                        detail="HEAD respondió HTTP "+status+". No se siguieron redirecciones ni se validó el funcionamiento interno de la aplicación.";
                    }
                }
            }catch(IOException e){/* bounded, sanitized connection failure persisted below */}
            long duration=(System.nanoTime()-started)/1_000_000;
            Integer httpStatus=status;String outcome=result,description=detail;
            return transaction.execute(tx->{
                repo.revision(true);
                if(!repo.get("service",id).path("url").asText().equals(uri.toASCIIString()))throw new ApiException(409,"SERVICE_CHANGED","La URL cambió durante la comprobación. Repite la consulta.");
                repo.jdbc().update("INSERT INTO service_check(service_id,actor_id,url,result,http_status,duration_ms,detail) VALUES(?,?,?,?,?,?,?)",id,actor.id(),uri.toASCIIString(),outcome,httpStatus,duration,description);
                ObjectNode check=repo.mapper().createObjectNode().put("at",Instant.now().toString()).put("result",outcome).put("durationMs",duration).put("detail",description);
                if(httpStatus==null)check.putNull("httpStatus");else check.put("httpStatus",httpStatus);
                repo.event("service",id,"Comprobación HTTP","Comprobación solicitada desde el panel",uri.toASCIIString(),null,check,actor);
                // Check history is independent of editable inventory revision.
                return repo.snapshot();
            });
        }finally{slots.release();running.remove(id);}
    }
}
