import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
if(existsSync('.env')){
  console.error('.env already exists. Keep its encryption key. Edit the connection settings in that file.');
  process.exit(1);
}
const password=randomBytes(24).toString('hex');
const template=readFileSync('.env.example','utf8').replaceAll('REPLACE_PASSWORD',password).replace('DATA_ENCRYPTION_KEY=','DATA_ENCRYPTION_KEY='+randomBytes(32).toString('base64'));
writeFileSync('.env',template,{mode:0o600,flag:'wx'});
console.log('Created .env with local database credentials and a new encryption key. Back it up securely.');
