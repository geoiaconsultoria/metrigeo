// Instagram, YouTube, LinkedIn y tu web (subir.php) de mentira. GET /_ver · POST /_poner
import http from 'node:http';
const P = +process.env.META || 5698, YO = `http://127.0.0.1:${P}`, S = { llamadas: [], falla: '', veces: 0, estadoIG: 'FINISHED' }, V = {}, R = new Set(); let n = 0;
http.createServer((q, r) => { const bs = []; q.on('data', d => bs.push(d)); q.on('end', () => {
  const b = Buffer.concat(bs), u = new URL(q.url, YO), p = u.pathname, ct = q.headers['content-type'] || '';
  const j = ct.includes('json') && b.length ? JSON.parse(b) : null, si = (o, c = 200, h = {}) => { r.writeHead(c, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', ...h }); r.end(JSON.stringify(o)); };
  if (q.method === 'OPTIONS') return si({}); if (p === '/_ver') return si(S); if (p === '/_poner') { Object.assign(S, j); return si({}); }
  S.llamadas.push({ m: q.method, p, q: Object.fromEntries(u.searchParams), j, tam: b.length, rango: q.headers.range });
  if (S.falla && S.veces > 0 && p.includes(S.falla)) { S.veces--; return si({ error: { message: 'Too many requests' } }, 429); }
  if (p === '/web/subir.php') {   // hace lo mismo que subir.php
    if (ct.startsWith('multipart')) { const i = b.indexOf('\r\n\r\n', b.indexOf('filename=')) + 4, k = `v${++n}.` + (/filename="[^"]*\.(\w+)"/.exec(b.toString('latin1'))?.[1] || 'mp4'); V[k] = b.subarray(i, b.lastIndexOf('\r\n--')); return si({ ok: true, url: YO + '/web/v/' + k, tam: V[k].length }); }
    if (j.accion === 'reservar') { if (R.has(j.id)) return si({ ok: false, ya: true }); R.add(j.id); return si({ ok: true }); }
    delete V[j.url.split('/').pop()]; return si({ ok: true }); }
  if (p.startsWith('/web/v/')) { const f = V[p.split('/').pop()]; if (!f) return si({}, 404); const g = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), x = g ? f.subarray(+g[1], g[2] ? +g[2] + 1 : undefined) : f;
    r.writeHead(g ? 206 : 200, { 'Content-Type': 'video/mp4', 'Content-Length': x.length }); return r.end(q.method === 'HEAD' ? undefined : x); }
  if (p.startsWith('/yt/upload/youtube/v3/videos')) return si({}, 200, { location: YO + '/yt/sube' });
  if (p === '/yt/sube') return si({ kind: 'youtube#video', id: 'YT' + (++n), status: { privacyStatus: 'public' } });
  if (p.includes('/thumbnails/set')) return si({ kind: 'youtube#thumbnailSetResponse', items: [] });
  if (p.endsWith('/channels')) return si({ kind: 'youtube#channelListResponse', items: [{ id: 'UCcanal', snippet: { title: 'Mi canal' } }] });
  if (p.endsWith('/playlistItems')) return si({ items: [{ contentDetails: { videoId: 'A1' } }] });
  if (p === '/yt/youtube/v3/videos') return si({ items: [{ id: 'A1', snippet: { title: 'Short', publishedAt: new Date().toISOString() }, statistics: { viewCount: '321' } }] });
  if (p === '/lioauth') return si({ access_token: 'li-acceso', expires_in: 5184000, scope: 'openid profile w_member_social' });
  if (p === '/li/v2/userinfo') return si({ sub: 'persona1', name: 'Ana Prueba' });
  if (p === '/li/rest/videos' && j?.initializeUploadRequest) { const t = j.initializeUploadRequest.fileSizeBytes, m = Math.ceil(t / 2);
    return si({ value: { video: 'urn:li:video:1', uploadToken: '', uploadInstructions: [{ uploadUrl: YO + '/li-sube/1', firstByte: 0, lastByte: m - 1 }, { uploadUrl: YO + '/li-sube/2', firstByte: m, lastByte: t - 1 }], thumbnailUploadUrl: YO + '/li-sube/mini' } }); }
  if (p.startsWith('/li-sube/')) return si({}, 200, { etag: 'e' + p.split('/').pop() });
  if (p === '/li/rest/videos') return si({}); if (p.startsWith('/li/rest/videos/')) return si({ status: 'AVAILABLE' });
  if (p === '/li/rest/posts') return si({}, 201, { 'x-restli-id': 'urn:li:share:9' });
  const t = p.replace(/^\/(fb|ig)\/v[\d.]+/, '');
  if (p.endsWith('/refresh_access_token')) return si({ access_token: 'IGAA' + 'r'.repeat(40), expires_in: 5184000 });
  if (t === '/me') return si({ user_id: '900000000000001', id: '5', username: 'cuenta_prueba', name: 'Prueba' });
  if (q.method === 'POST') return si({ id: (t.endsWith('/media') ? 'cont' : t.endsWith('_publish') ? 'pub' : 'x') + (++n) });
  if (t.endsWith('/content_publishing_limit')) return si({ data: [{ quota_usage: 1, config: { quota_total: 50 } }] });
  if (t.endsWith('/insights')) return si({ data: [{ name: 'views', values: [{ value: 555 }] }, { name: 'reach', values: [{ value: 400 }] }] });
  if (t.endsWith('/media')) return si({ data: [{ id: 'viejo', caption: 'Reel de antes', media_product_type: 'REELS', permalink: 'https://ig/viejo', timestamp: new Date(Date.now() - 864e5).toISOString(), like_count: 7 }] });
  if (/^\/cont/.test(t)) return si({ status_code: S.estadoIG }); if (/^\/pub/.test(t)) return si({ permalink: 'https://ig/' + t.slice(1) });
  si({ id: t.slice(1), username: 'cuenta_prueba', followers_count: 1234, media_count: 9 });
}); }).listen(P, '127.0.0.1');
