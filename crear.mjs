// MetriGEO · crea el flujo de n8n y el archivo de subida con TUS claves.
//   node crear.mjs https://n8n.tudominio.com https://tudominio.com/metrigeo             → Instagram y LinkedIn
//   node crear.mjs https://n8n.tudominio.com https://tudominio.com/metrigeo --youtube   → también YouTube
//   --zona America/Mexico_City   → tu zona horaria (si no, la de este ordenador)
import { readFileSync as leer, writeFileSync as escribir, existsSync, mkdirSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const D = dirname(fileURLToPath(import.meta.url)), SAL = join(D, 'mi-metrigeo'), arg = process.argv.slice(2);
const yt = arg.includes('--youtube'), iz = arg.indexOf('--zona'), zona = iz >= 0 ? arg[iz + 1] : Intl.DateTimeFormat().resolvedOptions().timeZone;
const dir = arg.filter((a, i) => !a.startsWith('--') && !(iz >= 0 && i === iz + 1));
let n8n, web; try { n8n = new URL(dir[0]).origin; web = new URL(dir[1]).href.replace(/\/(subir\.php)?$/, ''); new Intl.DateTimeFormat('es', { timeZone: zona }); }
catch { console.error('Faltan datos (o la zona horaria no existe). Ejemplo:\n  node crear.mjs https://n8n.tudominio.com https://tudominio.com/metrigeo'); process.exit(1); }
if (![n8n, web].every(u => u.startsWith('https://'))) console.warn('Aviso: Instagram y LinkedIn necesitan direcciones https.');

mkdirSync(SAL, { recursive: true });
const fc = join(SAL, 'claves.json');   // si ya existen se reutilizan: así el enlace del panel no cambia al actualizar
const K = existsSync(fc) ? JSON.parse(leer(fc, 'utf8')) : { panel: randomBytes(18).toString('hex'), subida: randomBytes(18).toString('hex'), id: randomBytes(5).toString('hex') };
escribir(fc, JSON.stringify(K, null, 1));

const cambios = { __URL_N8N__: n8n, __URL_SUBIDA__: web + '/subir.php', __CARPETA_SUBIDA__: web, __CLAVE_PANEL__: K.panel, __CLAVE_SUBIDA__: K.subida, __ZONA__: zona, __CON_YOUTUBE__: yt ? 'si' : 'no' };
const src = (f) => Object.entries(cambios).reduce((t, [a, b]) => t.replaceAll(a, b), leer(join(D, 'src', f), 'utf8').replace('//__DATOS__', () => leer(join(D, 'src', 'datos.js'), 'utf8')));
const motor = src('motor.js').replace("'__PANEL_HTML__'", () => JSON.stringify(src('panel.html')));

const nodo = (name, type, typeVersion, position, parameters, extra) => ({ id: randomUUID(), name, type: 'n8n-nodes-base.' + type, typeVersion, position, parameters, ...extra });
const code = (name, x, y, jsCode) => nodo(name, 'code', 2, [x, y], { jsCode });
const hook = (name, path, httpMethod, y) => nodo(name, 'webhook', 2.1, [0, y], { path, httpMethod, responseMode: 'responseNode', options: {} }, { webhookId: randomUUID() });
const http = (name, x, y, parameters) => nodo(name, 'httpRequest', 4.2, [x, y], { options: {}, ...parameters }, { onError: 'continueRegularOutput' });
const google = (name, x, y, parameters) => http(name, x, y, { authentication: 'predefinedCredentialType', nodeCredentialType: 'youTubeOAuth2Api', ...parameters });
const tabla = { __rl: true, mode: 'name', value: 'metrigeo' };
const leerTabla = (name, x, y) => nodo(name, 'dataTable', 1.1, [x, y], { resource: 'row', operation: 'get', dataTableId: tabla, returnAll: true }, { alwaysOutputData: true, executeOnce: true });
const guardarTabla = (name, x, y) => nodo(name, 'dataTable', 1.1, [x, y], { resource: 'row', operation: 'upsert', dataTableId: tabla,
  filters: { conditions: [{ keyName: 'clave', condition: 'eq', keyValue: '={{ $json.clave }}' }] },
  columns: { mappingMode: 'defineBelow', matchingColumns: [], value: { clave: '={{ $json.clave }}', valor: '={{ $json.valor }}' },
    schema: ['clave', 'valor'].map(id => ({ id, displayName: id, required: false, defaultMatch: false, display: true, type: 'string', readOnly: false, removed: false })) } });
const cab = (...x) => ({ sendHeaders: true, headerParameters: { parameters: x.map(([name, value]) => ({ name, value })) } });
const binario = { sendBody: true, contentType: 'binaryData', inputDataFieldName: 'data' };
const comoArchivo = { response: { response: { responseFormat: 'file' } } }, entera = { response: { response: { fullResponse: true } } };
const lista = (campo) => `return ($('Motor').first().json.${campo} || []).map(j => ({ json: j }));`;

const nodes = [
  hook('Webhook Panel', 'metrigeo', 'GET', 300), hook('Webhook API', 'metrigeo-api', 'POST', 460), hook('Webhook LinkedIn', 'metrigeo-linkedin', 'GET', 620),
  nodo('Reloj publicar', 'scheduleTrigger', 1.2, [0, 780], { rule: { interval: [{ field: 'cronExpression', expression: '*/2 * * * *' }] } }),
  code('Entrada', 240, 460, 'return [{ json: { ...$input.first().json } }];   // panel, LinkedIn o reloj: todo entra por aquí'),
  nodo('Tabla', 'dataTable', 1.1, [460, 460], { resource: 'table', operation: 'create', tableName: 'metrigeo', columns: { column: [{ name: 'clave', type: 'string' }, { name: 'valor', type: 'string' }] }, options: { createIfNotExists: true } }, { onError: 'continueRegularOutput' }),
  leerTabla('Leer', 680, 460), code('Motor', 900, 460, motor), guardarTabla('Guardar', 1120, 460),
  code('Contestar', 1340, 460, "const t = $('Motor').first().json.texto;\nreturn t === null ? [] : [{ json: { texto: t } }];   // al reloj no se le contesta"),
  nodo('Responder', 'respondToWebhook', 1.4, [1560, 460], { respondWith: 'text', responseBody: '={{ $json.texto }}',
    options: { responseHeaders: { entries: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }] } } }),
  nodo('Limpiar', 'dataTable', 1.1, [240, 780], { resource: 'row', operation: 'deleteRows', dataTableId: tabla, filters: { conditions: [{ keyName: 'valor', condition: 'eq', keyValue: '' }] } }, { onError: 'continueRegularOutput' }),
  // LinkedIn: baja cada trozo del vídeo y lo sube (el código de n8n no puede mandar archivos)
  code('LI filtro', 1340, 700, lista('li')),
  http('LI bajar', 1560, 700, { url: '={{ $json.video }}', ...cab(['Range', '={{ $json.rango }}']), options: { ...comoArchivo, timeout: 300000 } }),
  http('LI subir', 1780, 700, { method: 'PUT', url: "={{ $('LI filtro').item.json.url }}", ...cab(['Content-Type', 'application/octet-stream']), ...binario, options: { ...entera, timeout: 300000 } }),
  leerTabla('LI leer', 2000, 700), code('LI apuntar', 2220, 700, src('li-apuntar.js')), guardarTabla('LI guardar', 2440, 700),
];
const connections = {};
const a = (n) => ({ node: n, type: 'main', index: 0 });
const cadena = (...c) => c.slice(1).forEach((n, i) => { (connections[c[i]] = connections[c[i]] || { main: [[]] }).main[0].push(a(n)); });
for (const w of ['Webhook Panel', 'Webhook API', 'Webhook LinkedIn', 'Reloj publicar']) cadena(w, 'Entrada');
cadena('Entrada', 'Tabla', 'Leer', 'Motor', 'Guardar', 'Contestar', 'Responder'); cadena('Reloj publicar', 'Limpiar');
cadena('Guardar', 'LI filtro', 'LI bajar', 'LI subir', 'LI leer', 'LI apuntar', 'LI guardar');
if (yt) {
  nodes.push(code('YT filtro', 1340, 940, lista('yt')),
    google('YT sesion', 1560, 940, { method: 'POST', url: 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', ...cab(['X-Upload-Content-Type', 'video/mp4']),
      sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.meta) }}', options: entera }),
    http('YT bajar', 1780, 940, { url: "={{ $('YT filtro').item.json.video }}", options: comoArchivo }),
    google('YT subir', 2000, 940, { method: 'PUT', url: "={{ $('YT sesion').item.json.headers.location }}", ...binario, options: { timeout: 600000 } }),
    leerTabla('YT leer', 2220, 940), code('YT apuntar', 2440, 940, src('yt-apuntar.js')), guardarTabla('YT guardar', 2660, 940),
    code('YT mini', 2220, 1100, "const tr = $('YT filtro').all();\nreturn $input.all().map((it, i) => ({ json: { id: it.json?.id, url: tr[i]?.json?.portada, post: tr[i]?.json?.post } })).filter(x => x.json.id && x.json.url);"),
    http('YT mini bajar', 2440, 1100, { url: '={{ $json.url }}', options: comoArchivo }),
    google('YT mini subir', 2660, 1100, { method: 'POST', url: "={{ 'https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=' + $('YT mini').item.json.id }}", ...cab(['Content-Type', 'image/jpeg']), ...binario }),
    code('YT mini apuntar', 2880, 1100, src('yt-mini.js')), guardarTabla('YT mini guardar', 3100, 1100),
    code('YTS filtro', 1340, 1260, lista('yts')), google('YTS lista', 1560, 1260, { url: '={{ $json.url }}' }),
    google('YTS datos', 1780, 1260, { url: "={{ 'https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=' + (($json.items || []).map(i => i.contentDetails?.videoId).filter(Boolean).join(',') || 'x') }}" }),
    leerTabla('YTS leer', 2000, 1260), code('YTS apuntar', 2220, 1260, src('yt-numeros.js')), guardarTabla('YTS guardar', 2440, 1260));
  cadena('Guardar', 'YT filtro', 'YT sesion', 'YT bajar', 'YT subir', 'YT leer', 'YT apuntar', 'YT guardar');
  cadena('YT subir', 'YT mini', 'YT mini bajar', 'YT mini subir', 'YT mini apuntar', 'YT mini guardar');
  cadena('Guardar', 'YTS filtro', 'YTS lista', 'YTS datos', 'YTS leer', 'YTS apuntar', 'YTS guardar');
}
escribir(join(SAL, 'metrigeo.json'), JSON.stringify({ id: 'metrigeo' + K.id, name: 'MetriGEO', nodes, connections, settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none', saveManualExecutions: false }, active: false }, null, 1));
escribir(join(SAL, 'subir.php'), src('subir.php'));
escribir(join(SAL, 'MIS-DATOS.txt'), `TU PANEL (no lo compartas: quien tenga este enlace puede publicar en tus cuentas)
${n8n}/webhook/metrigeo?k=${K.panel}

SUBE subir.php AQUÍ
${web}/subir.php

PARA LINKEDIN · Authorized redirect URL
${n8n}/webhook/metrigeo-linkedin
`);
console.log(`Listo${yt ? ' (con YouTube)' : ''}. Zona horaria: ${zona}\n  mi-metrigeo/metrigeo.json  → impórtalo en n8n y actívalo\n  mi-metrigeo/subir.php      → súbelo a ${web}/\n  mi-metrigeo/MIS-DATOS.txt  → tu panel y los datos para LinkedIn (privado)`);
