// Copia de mi-metrigeo/metrigeo.json que habla con las redes falsas y con el reloj cada 10 segundos.
import { readFileSync, writeFileSync } from 'node:fs';
const D = new URL('../mi-metrigeo/', import.meta.url), M = `http://127.0.0.1:${process.env.META || 5698}`;
let t = readFileSync(new URL('metrigeo.json', D), 'utf8');
for (const [a, b] of [['https://graph.facebook.com', 'fb'], ['https://graph.instagram.com', 'ig'], ['https://www.googleapis.com', 'yt'], ['https://api.linkedin.com', 'li'], ['https://www.linkedin.com/oauth/v2/accessToken', 'lioauth']]) t = t.replaceAll(a, M + '/' + b);
const j = JSON.parse(t);
for (const n of j.nodes) {
  if (n.name === 'Reloj publicar') n.parameters.rule.interval[0].expression = '*/10 * * * * *';
  if (n.type.endsWith('httpRequest')) { delete n.parameters.authentication; delete n.parameters.nodeCredentialType; }
}
writeFileSync(new URL('prueba.json', D), JSON.stringify(j));
