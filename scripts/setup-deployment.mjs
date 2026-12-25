import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const configuration = resolve(root, '.env.deploy');
if (existsSync(configuration)) {
  console.log('Ya existe .env.deploy. Se conservan configuración y secretos sin modificaciones.');
  process.exit(0);
}
const secretDirectory = resolve(root, 'output/deployment/secrets');
for (const path of [secretDirectory, resolve(root, 'output/deployment/backups'), resolve(root, 'output/deployment/tls')]) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
}
for (const name of ['owner_password', 'app_password', 'bootstrap_password']) {
  const path = resolve(secretDirectory, name);
  if (!existsSync(path)) {
    // El directorio 0700 restringe el host. El archivo debe poder leerse por el UID
    // no root del contenedor mediante el bind mount individual de Compose.
    writeFileSync(path, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o444 });
  }
}
writeFileSync(configuration, `CYBERDESK_DATA_VOLUME=cyberdesk_deploy_data
CYBERDESK_SECRET_DIRECTORY=./output/deployment/secrets
CYBERDESK_BACKUP_DIRECTORY=./output/deployment/backups
CYBERDESK_TLS_DIRECTORY=./output/deployment/tls
CYBERDESK_HOST=localhost
CYBERDESK_BIND_ADDRESS=127.0.0.1
CYBERDESK_HTTPS_PORT=8443
CYBERDESK_TLS=internal
CYBERDESK_BOOTSTRAP_EMAIL=admin@cyberdesk.local
CYBERDESK_BOOTSTRAP_NAME=Administrador local
BACKUP_INTERVAL_SECONDS=86400
CYBERDESK_BACKUP_UID=${process.getuid?.() ?? 0}
CYBERDESK_BACKUP_GID=${process.getgid?.() ?? 0}
SERVICE_PROBE_TARGETS=
`, { flag: 'wx', mode: 0o600 });
console.log('Se creó .env.deploy y secretos independientes en output/deployment/secrets. No se modificó .env.');
console.log('Crea expresamente el volumen con: docker volume create cyberdesk_deploy_data');
console.log('HTTPS local: https://localhost:8443. La CA interna requiere confianza explícita; consulta docs/DESPLIEGUE.md.');
