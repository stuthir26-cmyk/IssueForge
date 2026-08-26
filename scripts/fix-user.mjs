import fs from 'fs';

let envContent = fs.readFileSync('.env.local', 'utf-8');

envContent = envContent.replace(
  /postgresql:\/\/postgres\.https?:\/\/[a-z0-9.]*:(.*)@/g,
  'postgresql://postgres.kwatxcvgocrrqcurpwra:$1@'
);

fs.writeFileSync('.env.local', envContent, 'utf-8');
console.log('Fixed .env.local username part!');
