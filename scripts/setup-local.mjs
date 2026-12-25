import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
if (existsSync('.env')) {
  console.log('Ya existe .env. Se conserva sin modificaciones.');
} else {
  const secret = () => randomBytes(32).toString('hex');
  writeFileSync('.env', `DB_URL=jdbc:postgresql://127.0.0.1:54320/cyberdesk\nDB_USER=cyberdesk_app\nDB_OWNER=cyberdesk_owner\nPOSTGRES_PASSWORD=${secret()}\nAPP_DB_PASSWORD=${secret()}\nTEST_POSTGRES_PASSWORD=${secret()}\nTEST_APP_DB_PASSWORD=${secret()}\nSERVER_PORT=8081\nSERVER_ADDRESS=127.0.0.1\nSESSION_COOKIE_SECURE=false\nBOOTSTRAP_EMAIL=admin@cyberdesk.local\nBOOTSTRAP_NAME=Administrador local\nBOOTSTRAP_PASSWORD=${randomBytes(24).toString('base64url')}\n`, { flag: 'wx', mode: 0o600 });
  console.log('Se creó .env con secretos aleatorios y una cuenta inicial que exigirá cambiar la contraseña. Consulta BOOTSTRAP_EMAIL y BOOTSTRAP_PASSWORD en ese archivo local.');
}
