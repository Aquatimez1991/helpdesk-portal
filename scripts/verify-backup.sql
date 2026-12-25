-- Solo se ejecuta en el contenedor aislado creado por verify-backup.ps1.
DO $$
BEGIN
  IF (SELECT count(*) FROM flyway_schema_history WHERE success) < 2
     OR EXISTS (SELECT 1 FROM flyway_schema_history WHERE NOT success) THEN
    RAISE EXCEPTION 'Historial de migraciones incompleto';
  END IF;
  IF EXISTS (SELECT 1 FROM operation_file WHERE sha256 <> encode(sha256(content),'hex')) THEN
    RAISE EXCEPTION 'Archivo documental con bytes inconsistentes';
  END IF;
  IF has_table_privilege('cyberdesk_app','operation_event','UPDATE')
     OR has_table_privilege('cyberdesk_app','operation_event','DELETE')
     OR has_table_privilege('cyberdesk_app','operation_file','UPDATE')
     OR has_table_privilege('cyberdesk_app','operation_file','DELETE')
     OR has_table_privilege('cyberdesk_app','audit_event','UPDATE')
     OR has_table_privilege('cyberdesk_app','service_check','DELETE')
     OR EXISTS (SELECT 1 FROM (VALUES ('SELECT'),('INSERT'),('UPDATE')) AS p(privilege)
                WHERE NOT has_table_privilege('cyberdesk_app','ticket',p.privilege)) THEN
    RAISE EXCEPTION 'Permisos de ejecución inesperados';
  END IF;
  IF (SELECT count(*) FROM pg_trigger WHERE tgname IN
       ('ticket_event_append_only','audit_event_append_only','operation_event_append_only',
        'operation_file_append_only','service_check_append_only') AND tgenabled='O') <> 5 THEN
    RAISE EXCEPTION 'Faltan protecciones de historial';
  END IF;
  IF to_regclass('public.ticket_record_link') IS NOT NULL THEN
    IF has_table_privilege('cyberdesk_app','ticket_record_link','DELETE')
       OR EXISTS (SELECT 1 FROM (VALUES ('SELECT'),('INSERT'),('UPDATE')) AS p(privilege)
                  WHERE NOT has_table_privilege('cyberdesk_app','ticket_record_link',p.privilege)) THEN
      RAISE EXCEPTION 'Permisos de relaciones inesperados';
    END IF;
  END IF;
END $$;
CREATE TEMP TABLE recovery_counts(name text, rows bigint);
DO $$
DECLARE item record; quantity bigint;
BEGIN
  FOR item IN SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename LOOP
    EXECUTE format('SELECT count(*) FROM public.%I',item.tablename) INTO quantity;
    INSERT INTO recovery_counts VALUES(item.tablename,quantity);
  END LOOP;
END $$;
SELECT json_build_object(
  'postgresVersion',current_setting('server_version'),
  'successfulMigrations',(SELECT count(*) FROM flyway_schema_history WHERE success),
  'documentHashesVerified',(SELECT count(*) FROM operation_file),
  'permissionsVerified',true,'historyTriggersVerified',true,
  'rowCounts',(SELECT json_object_agg(name,rows ORDER BY name) FROM recovery_counts)
);
