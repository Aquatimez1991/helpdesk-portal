package com.cyberdesk.operations;

import com.cyberdesk.api.ApiException;
import com.cyberdesk.security.SessionUserFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/operations")
public class OperationsController {
    final OperationsService service;final OperationRepository repo;final ServiceProbe probe;
    public OperationsController(OperationsService service,OperationRepository repo,ServiceProbe probe){this.service=service;this.repo=repo;this.probe=probe;}
    @GetMapping Object snapshot(){return service.snapshot();}
    @PostMapping("/commands") Object command(@Valid @RequestBody OperationsService.Command command,HttpServletRequest request){return service.command(command,SessionUserFilter.current(request));}
    @PostMapping(value="/documents",consumes=MediaType.MULTIPART_FORM_DATA_VALUE) Object document(@RequestPart("command") String metadata,@RequestPart(value="file",required=false) MultipartFile file,HttpServletRequest request){
        OperationsService.Command command;try{command=repo.mapper().readValue(metadata,OperationsService.Command.class);}catch(Exception e){throw ApiException.invalid("Metadatos documentales no válidos.");}
        return service.document(command,SessionUserFilter.current(request),file);
    }
    @GetMapping("/documents/{id}/file") ResponseEntity<byte[]> file(@PathVariable String id){
        return repo.jdbc().query("SELECT filename,content FROM operation_file WHERE document_id=?",(r,n)->ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM).header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(r.getString(1),StandardCharsets.UTF_8).build().toString()).header(HttpHeaders.CACHE_CONTROL,"no-store").body(r.getBytes(2)),id).stream().findFirst().orElseThrow(()->new ApiException(404,"NOT_FOUND","El documento no tiene un archivo disponible."));
    }
    @PostMapping("/services/{id}/check") Object check(@PathVariable String id,HttpServletRequest request){return probe.check(id,SessionUserFilter.current(request));}
}
