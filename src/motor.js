// ==== MetriGEO · el programador de publicaciones ====
// Lo llaman el panel, su API, la vuelta de LinkedIn y el reloj (cada 2 min).
// Las claves de tus cuentas se guardan en la tabla de n8n y nunca se mandan al navegador.
// ==== AJUSTES (los rellena crear.mjs) ====
const CLAVE_PANEL = '__CLAVE_PANEL__';
const CLAVE_SUBIDA = '__CLAVE_SUBIDA__';   // la de subir.php
const SUBIDA = '__URL_SUBIDA__';
const N8N = '__URL_N8N__';
const ZONA = '__ZONA__';
const CON_YOUTUBE = '__CON_YOUTUBE__' === 'si';
const FB = 'https://graph.facebook.com/v27.0';
const IG = 'https://graph.instagram.com/v27.0';
const PANEL_HTML = '__PANEL_HTML__';
// ==== FIN ====

const it = $('Entrada').first().json, FILAS = $input.all();
const ruta = String(it.webhookUrl || '').split('?')[0].split('/').pop();   // metrigeo · metrigeo-api · metrigeo-linkedin
//__DATOS__
const M = S;
const claveOk = (k) => !!k && k === CLAVE_PANEL;
const PRINCIPAL = Object.keys(S.cuentas)[0] || '';
// El canal de YouTube se reconoce solo, la primera vez que responde su conexión de n8n
const Y = S.conf.yt = S.conf.yt || {};
const ytCanal = () => CON_YOUTUBE ? { clave: 'yt', canal: Y.canal, nombre: Y.nombre || 'Canal de YouTube', foto: Y.foto || '' } : null;
const ytCanales = () => [ytCanal()].filter(Boolean);
const ahora = Date.now();
const ctx = this;
// Lo que sale: la respuesta (y los trabajos de subida) en la primera fila, y las filas que hay que guardar
const salir = (texto = null, extra = {}) => { const f = cambios(); if (!f.length) f.push({ clave: '_ultimo', valor: String(ahora) });
  return f.map((x, i) => ({ json: { ...(i ? {} : { texto, ...extra }), ...x } })); };
const err = (e) => (e && (e.response?.body?.error?.message || e.cause?.response?.data?.error?.message
  || e.response?.body?.error?.error_user_msg || e.description || e.message)) || String(e);
const log = (o) => apuntar(o);

// Clave y dirección de cada cuenta
const clave = (cu) => (S.cuentas[cu] || {}).token || '';
const base = (cu) => { const c = S.cuentas[cu] || {}; return c.base === 'ig' ? IG : c.base === 'fb' ? FB : String(clave(cu)).startsWith('IG') ? IG : FB; };
const meta = (cu, method, path, qs) => ctx.helpers.httpRequest({
  method, url: base(cu) + path, qs, json: true, headers: { Authorization: `Bearer ${clave(cu)}` } });
const usuario = (cu) => (S.cuentas[cu] || {}).usuario || cu;
// Estadísticas de una pieza: si Meta rechaza alguna métrica (cambian según la cuenta y el tipo de pieza), se vuelve a pedir con menos
async function insights(cu, id, juegos) {
  let ultimo = '';
  for (const metric of juegos) {
    const x = await ctx.helpers.httpRequest({ method: 'GET', url: base(cu) + `/${id}/insights`, qs: { metric }, headers: { Authorization: `Bearer ${clave(cu)}` },
      returnFullResponse: true, ignoreHttpStatusErrors: true, json: true });
    const b = typeof x.body === 'string' ? (() => { try { return JSON.parse(x.body); } catch (e) { return {}; } })() : (x.body || {});
    if (x.statusCode < 300 && Array.isArray(b.data)) return b.data;
    ultimo = b.error?.error_user_msg || b.error?.message || ('respuesta ' + x.statusCode);
  }
  throw new Error(ultimo);
}
// Texto de cada red: el suyo si se escribió aparte («Editar por red social»), si no el general
const txt = (p, red) => (p.textos && typeof p.textos[red] === 'string' && p.textos[red].trim()) ? p.textos[red] : p.texto;

const aJson = (r) => { if (typeof r !== 'string') return r; try { return JSON.parse(r); } catch (e) { return { texto: r }; } };
const formulario = (o) => Object.entries(o).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
// Las cuentas que se le enseñan al panel (sin claves)
const cuentasPanel = () => [...Object.values(S.cuentas).filter(c => c.token)
  .map(c => ({ id: c.id, usuario: c.usuario, foto: c.foto || '', red: 'instagram', caduca: c.caduca || 0, invalida: c.valida === false })),
  ...ytCanales().filter(c => c.canal).map(c => ({ id: c.clave, usuario: c.nombre, foto: c.foto || '', red: 'youtube' })),
  ...Object.values(L.cuentas).map(c => ({ id: c.id, usuario: c.nombre || 'LinkedIn', nombre: c.nombre || '', foto: c.foto || '', red: 'linkedin', caduca: c.refresh ? 0 : c.expira }))];

// Reserva en subir.php: una sola vez por clave aunque dos vueltas del reloj se pisen (n8n guarda el estado al final)
const reservar = async (clave) => {
  try { return (await ctx.helpers.httpRequest({ method: 'POST', url: SUBIDA, json: true,
    body: { k: CLAVE_SUBIDA, accion: 'reservar', id: clave } })).ok === true; }
  catch (e) { return false; }
};

// ---------- LinkedIn (perfil personal: «Share on LinkedIn» + «Sign In with LinkedIn using OpenID Connect») ----------
// L.app = { clave, secreto } (se pegan en Cuentas; el secreto nunca vuelve al navegador)
// L.cuentas[sub] = { id, nombre, foto, access, expira, refresh?, refreshExpira? }. La conexión dura 60 días.
const LI_VUELTA = N8N + '/webhook/metrigeo-linkedin';
const LI_PERMISOS = 'openid profile w_member_social';
const L = S.conf.li = S.conf.li || { app: {}, cuentas: {} };
// LinkedIn exige una versión mensual en cada llamada y retira las de más de un año: se usa la de hace dos meses
const liVersion = () => { const d = new Date(ahora); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 2); return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0'); };
const liFallo = (b, st) => { b = aJson(b) || {}; return 'LinkedIn: ' + (b.message || b.error_description || (typeof b.error === 'string' ? b.error : '') || ('respuesta ' + st)); };
const liApuntar = (c, j) => { c.access = j.access_token; c.expira = ahora + (j.expires_in || 5184000) * 1000;
  if (j.refresh_token) { c.refresh = j.refresh_token; c.refreshExpira = j.refresh_token_expires_in ? ahora + j.refresh_token_expires_in * 1000 : 0; }
  if (j.scope) c.permisos = j.scope; };
const liToken = async (form) => {
  const x = await ctx.helpers.httpRequest({ method: 'POST', url: 'https://www.linkedin.com/oauth/v2/accessToken', body: formulario(form),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, returnFullResponse: true, ignoreHttpStatusErrors: true });
  const j = aJson(x.body) || {};
  if (x.statusCode >= 300 || !j.access_token) throw new Error(liFallo(j, x.statusCode));
  return j;
};
const liAcceso = async (c) => {
  if (c.access && c.expira > ahora + 5 * 60e3) return c.access;
  if (c.refresh && (!c.refreshExpira || c.refreshExpira > ahora)) {
    liApuntar(c, await liToken({ grant_type: 'refresh_token', refresh_token: c.refresh, client_id: L.app.clave, client_secret: L.app.secreto }));
    return c.access;
  }
  throw new Error('La conexión con LinkedIn ha caducado (dura 60 días): vuelve a conectar la cuenta en MetriGEO → Cuentas');
};
const liApi = async (c, metodo, ruta, cuerpo) => {
  const x = await ctx.helpers.httpRequest({ method: metodo, url: 'https://api.linkedin.com/rest' + ruta, body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    headers: { Authorization: 'Bearer ' + await liAcceso(c), 'LinkedIn-Version': liVersion(), 'X-Restli-Protocol-Version': '2.0.0', 'Content-Type': 'application/json' },
    returnFullResponse: true, ignoreHttpStatusErrors: true });
  if (x.statusCode >= 300) throw new Error(liFallo(x.body, x.statusCode));
  return { body: aJson(x.body) || {}, headers: x.headers || {} };
};
const liPerfil = async (c) => {
  const u = aJson(await ctx.helpers.httpRequest({ method: 'GET', url: 'https://api.linkedin.com/v2/userinfo', headers: { Authorization: 'Bearer ' + await liAcceso(c) } })) || {};
  c.nombre = u.name || [u.given_name, u.family_name].filter(Boolean).join(' ') || c.nombre || ''; c.foto = u.picture || c.foto || '';
  return u;
};
// El texto de LinkedIn va en su formato «little text»: los signos reservados se escapan y los #hashtags se marcan como tales
const liTexto = (t) => String(t || '').split(/(#[\p{L}\p{N}_]+)/u).map((x, i) => i % 2
  ? `{hashtag|\\#|${x.slice(1)}}` : x.replace(/[\\|{}@\[\]()<>#*_~]/g, (m) => '\\' + m)).join('').slice(0, 3000);

// ---------- PANEL ----------
const body = it.body || {};
const q = it.query || {};
// ---------- Vuelta de LinkedIn tras conectar la cuenta ----------
if (ruta === 'metrigeo-linkedin') {
  const volverK = claveOk(L.estado?.k) ? L.estado.k : CLAVE_PANEL;
  const h = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pagina = (t) => salir(`<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MetriGEO · LinkedIn</title>
<body style="margin:0;font:16px/1.5 system-ui,sans-serif;background:#f6f4ef;color:#1d2235"><div style="background:#1B2440;border-bottom:3px solid #E3BC66;padding:18px 28px;color:#F4EEE2;font-weight:800;font-size:19px">Metri<span style="color:#E3BC66">GEO</span></div>
<div style="max-width:560px;margin:48px auto;background:#fff;border:1px solid #e6e1d6;border-radius:14px;padding:28px">${t}
<p style="margin-top:22px"><a href="${N8N}/webhook/metrigeo?k=${volverK}" style="background:#1B2440;color:#fff;padding:10px 18px;border-radius:9px;text-decoration:none;font-weight:700">Volver a MetriGEO</a></p></div></body></html>`);
  if (q.error) return pagina(`<h2>LinkedIn no dio permiso</h2><p>${h(q.error_description || q.error)}</p>`);
  if (!q.code || !L.estado || q.state !== L.estado.valor || ahora > L.estado.hasta) return pagina('<h2>Enlace caducado</h2><p>Vuelve a pulsar «Conectar LinkedIn» en MetriGEO → Cuentas.</p>');
  delete L.estado;
  try {
    const j = await liToken({ grant_type: 'authorization_code', code: q.code, redirect_uri: LI_VUELTA, client_id: L.app.clave, client_secret: L.app.secreto });
    const tmp = {}; liApuntar(tmp, j);
    const u = await liPerfil(tmp);
    if (!u.sub) throw new Error('LinkedIn no devolvió quién eres');
    const c = L.cuentas[u.sub] = { ...(L.cuentas[u.sub] || {}), ...tmp, id: u.sub };
    log({ tipo: 'LinkedIn conectado', cuenta: c.nombre });
    const falta = !String(c.permisos || LI_PERMISOS).includes('w_member_social');
    return pagina(`<h2>LinkedIn conectado</h2><p style="display:flex;align-items:center;gap:12px">${c.foto ? `<img src="${h(c.foto)}" style="width:44px;height:44px;border-radius:50%">` : ''}<b>${h(c.nombre)}</b></p>`
      + (falta ? '<p style="color:#d0494f">No se aceptó el permiso de publicar: vuelve a conectar y acéptalo.</p>' : '<p>Ya puedes programar vídeos en tu perfil. La conexión dura 60 días; MetriGEO te avisará antes de que caduque.</p>'));
  } catch (e) { return pagina(`<h2>No se pudo conectar</h2><p>${h(e.message || err(e))}</p>`); }
}
if (ruta === 'metrigeo') {
  return salir(claveOk(q.k) ? PANEL_HTML
    : '<!DOCTYPE html><meta charset="utf-8"><p style="font:16px system-ui;padding:40px">Enlace no válido.</p>');
}

// ---------- API del panel ----------
if (ruta === 'metrigeo-api') {
  const b = body;
  if (!claveOk(b.k)) return salir(JSON.stringify({ ok: false, error: 'clave' }));
  const r = { ok: true };
  try {
    if (b.accion === 'estado') {
      r.posts = Object.values(M.posts).sort((x, y) => x.cuando - y.cuando);
      r.cuentas = cuentasPanel(); r.log = M.log.slice(0, 40);
      // Lo ya publicado en cada Instagram (también lo que no salió de aquí), para pintarlo en el calendario.
      // Se pide a Meta como mucho cada 15 min por cuenta, para no gastar llamadas.
      
      for (const c of r.cuentas.filter(c => c.red === 'instagram' && clave(c.id))) {
        const h = M.hist[c.id];
        if (!h || ahora - h.t > 15 * 60e3 || b.refrescar) {
          try {
            const j = await meta(c.id, 'GET', `/${c.id}/media`, { fields: 'id,caption,media_type,media_product_type,permalink,timestamp,thumbnail_url,media_url', limit: 40 });
            M.hist[c.id] = { t: ahora, items: (j.data || []).map(m => ({ id: m.id, texto: String(m.caption || '').slice(0, 300), tipo: m.media_product_type || m.media_type,
              enlace: m.permalink, cuando: Date.parse(m.timestamp), mini: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : '') })) };
          } catch (e) { if (!h) M.hist[c.id] = { t: ahora, items: [], error: err(e) }; else h.t = ahora; }
        }
      }
      r.historial = Object.entries(M.hist).flatMap(([cu, h]) => (h.items || []).map(m => ({ ...m, red: 'instagram', cuenta: cu })));
      r.li = { clave: L.app.clave || '', secreto: !!L.app.secreto };
    }
    // LinkedIn: el Client ID y el Client Secret de la app (se pegan en Cuentas). El secreto vacío deja el que había.
    if (b.accion === 'liApp') {
      const clave = String(b.clave || '').trim();
      if (!/^[a-z0-9]{8,40}$/i.test(clave)) throw new Error('El «Client ID» no parece válido');
      if (clave !== L.app.clave && !String(b.secreto || '').trim()) throw new Error('Con un Client ID nuevo hay que pegar también su «Client Secret»');
      L.app = { clave, secreto: String(b.secreto || '').trim() || L.app.secreto };
      log({ tipo: 'LinkedIn', detalle: 'claves de la app guardadas' });
    }
    if (b.accion === 'liConectar') {
      if (!L.app.clave || !L.app.secreto) throw new Error('Primero guarda el Client ID y el Client Secret');
      L.estado = { valor: Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2), hasta: ahora + 15 * 60e3, k: b.k };
      r.url = 'https://www.linkedin.com/oauth/v2/authorization?' + formulario({ response_type: 'code', client_id: L.app.clave,
        redirect_uri: LI_VUELTA, state: L.estado.valor, scope: LI_PERMISOS });
    }
    if (b.accion === 'liQuitar') {
      const c = L.cuentas[b.cuenta]; if (!c) throw new Error('No existe');
      delete L.cuentas[b.cuenta]; log({ tipo: 'LinkedIn desconectado', cuenta: c.nombre });
    }
    // Instagram: se pega la clave de la cuenta, se comprueba con Meta y se guarda
    if (b.accion === 'igClave') {
      const t = String(b.t || '').trim(), nid = String(b.ig || '').replace(/\D/g, ''); if (t.length < 30) throw new Error('esa clave es demasiado corta');
      const pedir = (u, fields) => ctx.helpers.httpRequest({ method: 'GET', url: u, qs: { fields }, json: true, headers: { Authorization: `Bearer ${t}` }, ignoreHttpStatusErrors: true, returnFullResponse: true });
      let yo = null, bs = '', fallo = '';
      for (const [bn, bu] of t.startsWith('IG') ? [['ig', IG], ['fb', FB]] : [['fb', FB], ['ig', IG]]) {
        for (const [rt, f] of [...(nid ? [['/' + nid, 'id,username,name,profile_picture_url'], ['/' + nid, 'id,username']] : []), ['/me', 'user_id,id,username,name,profile_picture_url'], ['/me', 'id,username']]) {
          const x = await pedir(bu + rt, f);
          if (x.statusCode === 200 && x.body?.username) { yo = x.body; bs = bn; break; }
          fallo = fallo || x.body?.error?.message || (x.statusCode === 200 ? 'pon también el número de la cuenta, el que sale debajo de su nombre' : 'respuesta ' + x.statusCode);
        }
        if (yo) break;
      }
      if (!yo) throw new Error('Meta no acepta esa clave: ' + fallo);
      const id = nid || String(yo.user_id || yo.id);
      S.cuentas[id] = { id, usuario: yo.username, nombre: yo.name || '', foto: yo.profile_picture_url || '', token: t, base: bs, clave: ahora };
      delete M.hist[id]; log({ tipo: 'Instagram conectado', cuenta: '@' + yo.username }); r.cuenta = { id, usuario: yo.username };
    }
    if (b.accion === 'igQuitar') {
      const c = S.cuentas[b.cuenta]; if (!c) throw new Error('No existe');
      for (const g of ['cuentas', 'hist', 'horas']) delete M[g][b.cuenta];
      log({ tipo: 'Instagram desconectado', cuenta: '@' + c.usuario });
    }
    if (b.accion === 'guardar') {
      const p = b.post || {};
      if (!p.video || !p.video.url) throw new Error('Falta el vídeo');
      const borrador = !!p.borrador;   // un borrador se guarda aunque falten cosas; el reloj no lo publica
      // Historias de Instagram: vídeo (3-60 s) o foto JPEG, solo Instagram, sin texto, portada ni comentario
      const historia = p.tipo === 'historia';
      const imagen = /\.jpe?g$/i.test(String(p.video.url));
      if (historia && !imagen && !/\.(mp4|mov)$/i.test(String(p.video.url))) throw new Error('La historia tiene que ser un vídeo MP4 o una foto JPEG');
      if (!historia && imagen) throw new Error('Un reel tiene que ser un vídeo');
      const dest = (p.destinos || []).filter(d => (d.red === 'instagram' && S.cuentas[d.cuenta]) || (!historia && ((d.red === 'youtube' && ytCanal()?.canal)
        || (d.red === 'linkedin' && L.cuentas[d.cuenta]))));
      if (!dest.length && !borrador) throw new Error(historia ? 'Elige una cuenta de Instagram: las historias solo salen ahí' : 'Elige al menos una cuenta');
      if (historia && !imagen && p.video.dur && (p.video.dur < 3 || p.video.dur > 60)) throw new Error('Una historia en vídeo tiene que durar entre 3 y 60 segundos');
      const yt = !historia && dest.some(d => d.red === 'youtube');
      if (yt && !borrador && !String(p.yt?.titulo || '').trim()) throw new Error('Falta el título de YouTube');
      const prev = p.id && M.posts[p.id];
      if (prev && prev.destinos.some(d => d.estado !== 'pendiente')) throw new Error('Ya ha empezado a publicarse: no se puede cambiar');
      const id = p.id || ('p' + ahora.toString(36));
      M.posts[id] = {
        id, creada: prev?.creada || ahora, cuando: Number(p.cuando) || ahora, tipo: historia ? 'historia' : 'reel',
        video: { url: String(p.video.url), nombre: String(p.video.nombre || ''), tam: Number(p.video.tam) || 0, ...(imagen ? { imagen: true } : {}), ...(p.video.dur ? { dur: Number(p.video.dur) } : {}) },
        portada: !historia && p.portada?.url ? { url: String(p.portada.url) } : null,
        texto: historia ? '' : String(p.texto || '').slice(0, 2200), comentario: historia ? '' : String(p.comentario || '').slice(0, 2200),
        textos: !historia && p.textos && typeof p.textos === 'object' ? Object.fromEntries(['instagram', 'youtube', 'linkedin']
          .filter(r => typeof p.textos[r] === 'string' && p.textos[r].trim()).map(r => [r, p.textos[r].slice(0, r === 'youtube' ? 5000 : r === 'linkedin' ? 3000 : 2200)])) : null,
        borrador,
        ia: p.ia !== false, feed: p.feed !== false,
        yt: yt ? { titulo: String(p.yt.titulo).trim().slice(0, 100),
          privacidad: ['public', 'unlisted', 'private'].includes(p.yt.privacidad) ? p.yt.privacidad : 'public' } : (borrador && p.yt ? { titulo: String(p.yt.titulo || '').slice(0, 100), privacidad: p.yt.privacidad || 'public' } : null),
        destinos: dest.map(d => ({ red: d.red, cuenta: d.red === 'youtube' ? String(d.cuenta || 'yt') : String(d.cuenta), estado: 'pendiente' })),
      };
      r.post = M.posts[id];
      log({ tipo: borrador ? 'borrador guardado' : prev ? 'cambiada' : 'programada', post: id, cuando: new Date(M.posts[id].cuando).toISOString() });
    }
    if (b.accion === 'ya') {
      const p = M.posts[b.id]; if (!p) throw new Error('No existe');
      if (p.borrador) throw new Error('Es un borrador: ábrelo y prográmalo');
      p.cuando = ahora; log({ tipo: 'publicar ya', post: p.id });
    }
    if (b.accion === 'reintentar') {
      const p = M.posts[b.id]; if (!p) throw new Error('No existe');
      p.destinos.forEach(d => { if (d.estado === 'error') { d.estado = 'pendiente'; delete d.contenedor; delete d.error; delete d.video; delete d.partes; delete d.cerrado; delete d.liToken; delete d.siguiente; delete d.primerFallo; d.intentos = 0; d.ronda = (d.ronda || 0) + 1; } });
      p.cuando = Math.max(p.cuando, ahora); delete p.videoBorrado;
    }
    if (b.accion === 'borrar') {
      const p = M.posts[b.id];
      if (p && p.destinos.some(d => d.estado === 'procesando')) throw new Error('Se está publicando ahora mismo');
      delete M.posts[b.id];
    }
    // ---------- ANALÍTICA: números de cada pieza en Instagram y YouTube ----------
    // Se guarda en M.stats y se pide a cada red como mucho cada 60 min por pieza (YouTube lo trae el reloj cada 30 min).
    if (b.accion === 'analitica') {
       const avisos = [];
      // Con «Actualizar» se piden las que tengan error o no se hayan pedido en 5 min (así cada pulsación avanza por las 25 siguientes)
      const viejo = (k, min) => !M.stats[k] || !!M.stats[k].err || ahora - (M.stats[k].t || 0) > (b.refrescar ? 5 : min) * 60e3;
      const num = (v) => (v == null || v === '' ? null : Number(v));
      // Instagram: la lista de piezas (últimas 40) y las estadísticas de cada una
      for (const c of cuentasPanel().filter(c => c.red === 'instagram' && clave(c.id))) {
        try {
          const yo = await meta(c.id, 'GET', `/${c.id}`, { fields: 'followers_count,media_count' });
          M.seguidores['ig-' + c.id] = { red: 'instagram', cuenta: c.id, nombre: '@' + usuario(c.id), seguidores: num(yo.followers_count), piezas: num(yo.media_count), t: ahora };
          const j = await meta(c.id, 'GET', `/${c.id}/media`, { fields: 'id,caption,media_type,media_product_type,permalink,timestamp,thumbnail_url,media_url,like_count,comments_count', limit: 40 });
          let llamadas = 0;
          for (const m of j.data || []) {
            const k = 'ig-' + m.id; const prev = M.stats[k];
            const base = { red: 'instagram', cuenta: c.id, id: m.id, texto: String(m.caption || '').slice(0, 300), cuando: Date.parse(m.timestamp), enlace: m.permalink,
              mini: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : ''), tipo: m.media_product_type || m.media_type };
            const met = { ...(prev?.m || {}), likes: num(m.like_count), comentarios: num(m.comments_count) };
            M.stats[k] = { ...(prev || {}), ...base, m: met, t: prev?.t || 0 };
            if (!viejo(k, 60) || llamadas >= 25) continue;
            llamadas++;
            const reel = base.tipo === 'REELS';
            const juegos = [...(reel ? ['views,reach,likes,comments,shares,saved,ig_reels_avg_watch_time'] : []), 'views,reach,likes,comments,shares,saved', 'reach,likes,comments,shares,saved', 'reach'];
            try {
              const datos = await insights(c.id, m.id, juegos);
              const v = Object.fromEntries((datos || []).map(x => [x.name, x.values?.[0]?.value ?? x.total_value?.value]));
              Object.assign(met, { vistas: num(v.views), alcance: num(v.reach), likes: num(v.likes) ?? met.likes, comentarios: num(v.comments) ?? met.comentarios,
                compartidos: num(v.shares), guardados: num(v.saved), tiempoMedio: v.ig_reels_avg_watch_time != null ? Math.round(v.ig_reels_avg_watch_time / 100) / 10 : null });
              M.stats[k].t = ahora; M.stats[k].err = '';
            } catch (e) { const t = err(e); M.stats[k].t = ahora; M.stats[k].err = t;
              if (!avisos.some(x => x.startsWith('Instagram @' + usuario(c.id)))) avisos.push(/\(#10\)|permission/i.test(t) ? `Instagram @${usuario(c.id)}: la clave no tiene permiso de estadísticas. Genera una clave nueva en Meta con el permiso instagram_manage_insights y pégala en Cuentas.` : `Instagram @${usuario(c.id)}: Meta no da las estadísticas de alguna pieza: ${t}`); }
          }
        } catch (e) { avisos.push(`Instagram @${usuario(c.id)}: ${err(e)}`); }
        // Aunque esta vez no se haya pedido nada (caché), si las piezas guardadas tienen error, se avisa
        const conErr = Object.values(M.stats).find(x => x.red === 'instagram' && x.cuenta === c.id && x.err);
        if (conErr && !avisos.some(x => x.startsWith('Instagram @' + usuario(c.id))))
          avisos.push(/\(#10\)|permission/i.test(conErr.err) ? `Instagram @${usuario(c.id)}: la clave no tiene permiso de estadísticas. Genera una clave nueva en Meta con el permiso instagram_manage_insights y pégala en Cuentas.` : `Instagram @${usuario(c.id)}: Meta no da las estadísticas de alguna pieza: ${conErr.err}`);
      }
      // Claves de Instagram (el reloj las revisa y las renueva una vez al día)
      for (const c of Object.values(S.cuentas)) if (c.token && (c.valida === false || (c.caduca && c.caduca - ahora < 14 * 86400e3)))
        avisos.push(`Instagram @${c.usuario}: ${c.valida === false ? 'la clave de Meta ya no vale' : 'la clave de Meta caduca en ' + Math.max(1, Math.round((c.caduca - ahora) / 86400e3)) + ' días'}. Genera una nueva en Meta y pégala en Cuentas para que no se pare la publicación.`);
      for (const c of Object.values(L.cuentas)) if (!c.refresh && c.expira - ahora < 7 * 86400e3)
        avisos.push(`LinkedIn ${c.nombre}: la conexión caduca ${c.expira < ahora ? 'ya ha caducado' : 'en ' + Math.max(1, Math.round((c.expira - ahora) / 86400e3)) + ' días'}. Vuelve a conectarla en Cuentas para que no se pare la publicación.`.replace('caduca ya ha', 'ya ha'));
      for (const c of ytCanales()) {
        const quien = c.canal ? `YouTube ${c.nombre}` : 'YouTube';
        if (!c.canal) avisos.push('YouTube: el canal se reconoce en la próxima vuelta del reloj (unos minutos). Si no aparece, revisa la conexión en n8n.');
        else if (!Y.t) avisos.push(`${quien}: los números llegan en la próxima vuelta del reloj (cada 30 min).`);
        if (Y.err) avisos.push(`${quien}: ${Y.err}`);
      }
      // Se olvida lo que tiene más de 120 días
      for (const [k, x] of Object.entries(M.stats)) if (ahora - (x.cuando || 0) > 120 * 86400e3) delete M.stats[k];
      r.piezas = Object.values(M.stats); r.seguidores = Object.values(M.seguidores); r.avisos = avisos;
    }
    // ---------- MEJORES HORAS: cuándo están conectados los seguidores de Instagram ----------
    // online_followers viene por día y hora en horario del Pacífico: se pasa a tu zona horaria y se hace la media por día de la semana.
    if (b.accion === 'horas') {
      const cu = String(b.cuenta || PRINCIPAL);
      
      const h = M.horas[cu];
      if (!h || ahora - h.t > (h.error ? 10 * 60e3 : 12 * 3600e3) || b.refrescar) {
        try {
          const x = await ctx.helpers.httpRequest({ method: 'GET', url: base(cu) + `/${cu}/insights`, qs: { metric: 'online_followers', period: 'lifetime' },
            headers: { Authorization: `Bearer ${clave(cu)}` }, returnFullResponse: true, ignoreHttpStatusErrors: true, json: true });
          const j = typeof x.body === 'string' ? JSON.parse(x.body || '{}') : (x.body || {});
          if (x.statusCode >= 300) { const t = j.error?.error_user_msg || j.error?.message || 'respuesta ' + x.statusCode;
            throw new Error(/\(#10\)|permission/i.test(t) ? 'La clave de Instagram no tiene permiso de estadísticas (instagram_manage_insights). Genera una nueva en Meta y pégala en Cuentas.' : t); }
          const suma = [...Array(7)].map(() => Array(24).fill(0)), n = [...Array(7)].map(() => Array(24).fill(0));
          const f = new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
          const DS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
          const pac = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'shortOffset' });
          for (const v of (j.data?.[0]?.values || [])) {
            if (!v.value || typeof v.value !== 'object') continue;
            // end_time es el final del día en el Pacífico: el día de los datos es el anterior
            const fin = new Date(v.end_time); const dia = new Date(fin.getTime() - 12 * 3600e3);
            const off = Number((pac.formatToParts(dia).find(x => x.type === 'timeZoneName')?.value || 'GMT-8').replace('GMT', '')) || -8;
            const y = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric' }).format(dia));
            const md = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', month: '2-digit', day: '2-digit' }).format(dia).split('-');
            for (const [hh, cant] of Object.entries(v.value)) {
              const t = Date.UTC(y, Number(md[0]) - 1, Number(md[1]), Number(hh) - off);
              const pp = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, x.value]));
              const d = DS[pp.weekday], hora = Number(pp.hour) % 24; if (d == null) continue;
              suma[d][hora] += Number(cant) || 0; n[d][hora]++;
            }
          }
          const media = suma.map((fila, d) => fila.map((x, hh) => n[d][hh] ? x / n[d][hh] : null));
          const max = Math.max(0, ...media.flat().filter(x => x != null));
          M.horas[cu] = { t: ahora, max, media: media.map(f => f.map(x => x == null || !max ? null : Math.round(x / max * 100))), error: max ? '' : 'Instagram no ha devuelto datos de horas (hacen falta al menos 100 seguidores)' };
        } catch (e) { M.horas[cu] = { t: ahora, media: null, error: err(e) }; }
      }
      r.horas = M.horas[cu];
    }
    // Comprueba, sin publicar nada, que la clave de la cuenta puede publicar (lee su cupo de publicaciones)
    if (b.accion === 'comprobar') {
      const cu = String(b.cuenta || PRINCIPAL);
      const j = await meta(cu, 'GET', `/${cu}/content_publishing_limit`, { fields: 'config,quota_usage' });
      r.cupo = j.data?.[0] || j;
    }
  } catch (e) { r.ok = false; r.error = err(e); }
  return salir(JSON.stringify(r));
}

// ---------- RELOJ: publica lo que toca ----------
// Instagram: crear contenedor (REELS) → esperar a que Meta procese el vídeo → publicar → primer comentario.
// Cada paso se guarda en el destino, así que si el vídeo tarda se sigue en la vuelta siguiente del reloj.
// Las claves de Instagram duran 60 días: una vez al día se miran y se renuevan solas.
if (!S.conf.clavesT || ahora - S.conf.clavesT > 20 * 3600e3) {
  S.conf.clavesT = ahora;
  for (const c of Object.values(S.cuentas)) try {
    if (String(c.token).startsWith('IG')) {
      if (ahora - (c.renovada || c.clave || 0) < 7 * 86400e3) continue;
      const x = await ctx.helpers.httpRequest({ method: 'GET', url: 'https://graph.instagram.com/refresh_access_token', qs: { grant_type: 'ig_refresh_token', access_token: c.token }, json: true });
      if (x.access_token) { c.token = x.access_token; c.renovada = ahora; c.caduca = ahora + (+x.expires_in || 5184000) * 1000; c.valida = true; log({ tipo: 'clave de Instagram renovada', cuenta: '@' + c.usuario }); }
    } else { await meta(c.id, 'GET', '/me', { fields: 'id' }); c.valida = true; }
  } catch (e) { if (/\b190\b|expired|invalid.*token|session/i.test(err(e))) c.valida = false; log({ tipo: 'aviso', cuenta: '@' + c.usuario, detalle: 'no se pudo renovar o comprobar la clave de Instagram', error: err(e) }); }
}
const trabajosYT = [];
const trabajosLI = [];
// Un Instagram nuevo por vuelta del reloj (cada 2 min): si coinciden varios a la misma hora, salen escalonados
let igNuevos = 0;
{
  for (const p of Object.values(M.posts)) {
    if (p.borrador || p.cuando > ahora) continue;
    for (const d of p.destinos) {
      if (d.estado === 'publicado' || d.estado === 'error') continue;
      // YouTube: la subida la hacen los nodos «YT …» con la credencial de YouTube de n8n
      if (d.red === 'youtube') {
        if (d.estado === 'procesando') {
          if (ahora - d.desde > 45 * 60e3) { d.estado = 'error'; d.error = 'La subida a YouTube no terminó'; log({ tipo: 'error', post: p.id, cuenta: 'YouTube', error: d.error }); }
          continue;
        }
        const yk = 'yt', yc = ytCanal() || {};
        if (!(await reservar(`${p.id}-yt-${d.ronda || 0}`))) { d.estado = 'procesando'; d.desde = d.desde || ahora; continue; }
        d.estado = 'procesando'; d.desde = ahora;
        trabajosYT.push({ post: p.id, clave: yk, video: p.video.url, portada: p.portada?.url || '', meta: {
          snippet: { title: p.yt.titulo, description: txt(p, 'youtube'), categoryId: '22', defaultLanguage: 'es', defaultAudioLanguage: 'es' },
          status: { privacyStatus: p.yt.privacidad, selfDeclaredMadeForKids: false, containsSyntheticMedia: !!p.ia } } });
        log({ tipo: 'subiendo a YouTube', post: p.id, cuenta: yc.nombre || 'YouTube' });
        continue;
      }
      // LinkedIn: bajar el vídeo de tu web → subirlo a trozos → esperar a que lo procese → publicar en el perfil
      if (d.red === 'linkedin') {
        const c = L.cuentas[d.cuenta]; const nombre = 'LinkedIn ' + (c?.nombre || '');
        try {
          if (!c) throw new Error('La cuenta de LinkedIn ya no está conectada');
          // 1) Preparar la subida (los trozos los bajan y suben los nodos «LI bajar/subir»: el código no puede mandar binario)
          if (!d.video) {
            if (!(await reservar(`${p.id}-li-${d.cuenta}-${d.ronda || 0}`))) throw new Error('Ya se estaba subiendo en otra vuelta: revisa LinkedIn antes de reintentar');
            const cab = await ctx.helpers.httpRequest({ method: 'HEAD', url: p.video.url, returnFullResponse: true, ignoreHttpStatusErrors: true });
            const tam = Number(cab.headers?.['content-length'] || p.video.tam || 0);
            if (!tam) throw new Error('No se pudo saber el tamaño del vídeo en tu web');
            const ini = (await liApi(c, 'POST', '/videos?action=initializeUpload', { initializeUploadRequest: {
              owner: 'urn:li:person:' + c.id, fileSizeBytes: tam, uploadCaptions: false, uploadThumbnail: !!p.portada?.url } })).body.value || {};
            if (!ini.video || !Array.isArray(ini.uploadInstructions)) throw new Error('LinkedIn no preparó la subida');
            d.video = ini.video; d.liToken = ini.uploadToken || ''; d.estado = 'procesando'; d.desde = ahora;
            d.partes = ini.uploadInstructions.map(u => ({ url: u.uploadUrl, desde: u.firstByte, hasta: u.lastByte, etag: '' }));
            d.partes.forEach((u, n) => trabajosLI.push({ post: p.id, cuenta: d.cuenta, n, url: u.url, video: p.video.url, rango: `bytes=${u.desde}-${u.hasta}` }));
            // la portada como miniatura del vídeo (pasa por los mismos nodos; «LI apuntar» ignora n: 'mini')
            if (ini.thumbnailUploadUrl && p.portada?.url) trabajosLI.push({ post: p.id, cuenta: d.cuenta, n: 'mini', url: ini.thumbnailUploadUrl, video: p.portada.url, rango: 'bytes=0-' });
            log({ tipo: 'subiendo a LinkedIn', post: p.id, cuenta: nombre, detalle: d.partes.length + ' trozos' });
            continue;
          }
          // 2) Cuando están todos los trozos, cerrar la subida
          if (!d.cerrado) {
            if ((d.partes || []).some(u => !u.etag)) { if (ahora - d.desde > 30 * 60e3) throw new Error('LinkedIn no confirmó todos los trozos del vídeo'); continue; }
            await liApi(c, 'POST', '/videos?action=finalizeUpload', { finalizeUploadRequest: { video: d.video, uploadToken: d.liToken || '', uploadedPartIds: d.partes.map(u => u.etag) } });
            d.cerrado = true; delete d.partes;
            continue;
          }
          const v = (await liApi(c, 'GET', '/videos/' + encodeURIComponent(d.video))).body;
          if (v.status === 'PROCESSING_FAILED') throw new Error('LinkedIn no pudo procesar el vídeo' + (v.processingFailureReason ? ': ' + v.processingFailureReason : ''));
          if (v.status !== 'AVAILABLE') { if (ahora - d.desde > 60 * 60e3) throw new Error('LinkedIn lleva más de una hora procesando el vídeo'); continue; }
          if (!(await reservar(`${p.id}-li-pub-${d.cuenta}-${d.ronda || 0}`))) throw new Error('Ya se estaba publicando en otra vuelta: revisa LinkedIn antes de reintentar');
          const res = await liApi(c, 'POST', '/posts', { author: 'urn:li:person:' + c.id, commentary: liTexto(txt(p, 'linkedin')), visibility: 'PUBLIC',
            distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
            content: { media: { id: d.video, ...(p.yt?.titulo ? { title: p.yt.titulo.slice(0, 200) } : {}) } },
            lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false });
          const urn = res.headers['x-restli-id'] || res.headers['x-linkedin-id'] || res.body.id || '';
          d.estado = 'publicado'; d.cuando = ahora; d.media = urn;
          if (urn) d.enlace = 'https://www.linkedin.com/feed/update/' + urn + '/';
          log({ tipo: 'publicado en LinkedIn', post: p.id, cuenta: nombre, enlace: d.enlace || '', detalle: p.ia ? 'LinkedIn no tiene etiqueta de IA por API: márcalo en el texto' : '' });
        } catch (e) {
          d.estado = 'error'; d.error = e.message || err(e);
          log({ tipo: 'error', post: p.id, cuenta: nombre, error: d.error });
        }
        continue;
      }
      if (d.red !== 'instagram') continue;
      const cu = d.cuenta;
      if (d.siguiente && ahora < d.siguiente) continue;   // esperando para reintentar
      try {
        if (!d.contenedor) {
          if (igNuevos++ >= 1) continue;
          // Historia: media_type STORIES con video_url o image_url (JPEG); Meta no admite texto, portada ni stickers por API
          const qs = p.tipo === 'historia'
            ? { media_type: 'STORIES', [p.video.imagen ? 'image_url' : 'video_url']: p.video.url }
            : { media_type: 'REELS', video_url: p.video.url, caption: txt(p, 'instagram'), share_to_feed: p.feed ? 'true' : 'false' };
          if (p.ia) qs.is_ai_generated = 'true';
          if (p.portada && p.tipo !== 'historia') qs.cover_url = p.portada.url;
          let j;
          try { j = await meta(cu, 'POST', `/${cu}/media`, qs); }
          catch (e) {   // si esta versión no acepta la etiqueta de IA, se avisa y se publica sin ella
            if (!qs.is_ai_generated || !/is_ai_generated|param/i.test(err(e))) throw e;
            delete qs.is_ai_generated; d.sinIA = true;
            log({ tipo: 'aviso', post: p.id, cuenta: usuario(cu), detalle: 'Meta no aceptó la etiqueta de IA: márcala a mano', error: err(e) });
            j = await meta(cu, 'POST', `/${cu}/media`, qs);
          }
          d.contenedor = j.id; d.estado = 'procesando'; d.desde = ahora;
          log({ tipo: p.tipo === 'historia' ? 'subiendo historia a Instagram' : 'subiendo a Instagram', post: p.id, cuenta: usuario(cu) });
        }
        const s = await meta(cu, 'GET', `/${d.contenedor}`, { fields: 'status_code,status' });
        if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Meta no pudo procesar el vídeo: ' + (s.status || s.status_code));
        if (s.status_code !== 'FINISHED') {
          if (ahora - d.desde > 60 * 60e3) throw new Error('Meta lleva más de una hora procesando el vídeo');
          continue;
        }
        if (!(await reservar(`${p.id}-${cu}-${d.ronda || 0}`))) throw new Error('Ya se estaba publicando en otra vuelta: revisa la cuenta antes de reintentar');
        const pub = await meta(cu, 'POST', `/${cu}/media_publish`, { creation_id: d.contenedor });
        d.media = pub.id; d.estado = 'publicado'; d.cuando = ahora;
        try { d.enlace = (await meta(cu, 'GET', `/${pub.id}`, { fields: 'permalink' })).permalink; } catch (e) {}
        log({ tipo: p.tipo === 'historia' ? 'historia publicada en Instagram' : 'publicado en Instagram', post: p.id, cuenta: usuario(cu), enlace: d.enlace || '',
          detalle: p.tipo === 'historia' ? 'se ve 24 h; encuestas y enlaces no se pueden poner por API' : '' });
        if (p.comentario && p.tipo !== 'historia') {
          try { await meta(cu, 'POST', `/${pub.id}/comments`, { message: p.comentario }); d.comentado = true; }
          catch (e) { log({ tipo: 'aviso', post: p.id, cuenta: usuario(cu), detalle: 'no se pudo poner el primer comentario', error: err(e) }); }
        }
      } catch (e) {
        d.intentos = (d.intentos || 0) + 1;
        const m = err(e);
        // Fallos pasajeros de Meta (429 «demasiadas peticiones», 5xx, red): se reintenta durante una hora,
        // cada vez más espaciado (2, 4, 8 y luego cada 15 min). Antes se rendía a los 4 minutos.
        d.primerFallo = d.primerFallo || ahora;
        if (ahora - d.primerFallo < 60 * 60e3 && /timeout|ECONN|socket|429|5\d\d|too many|rate limit|request limit|retry|unknown error|unexpected error/i.test(m)) {
          d.siguiente = ahora + Math.min(2 ** d.intentos, 15) * 60e3;
          log({ tipo: 'reintento', post: p.id, cuenta: usuario(cu), error: m, detalle: 'se reintenta a las ' + new Date(d.siguiente).toLocaleTimeString('es-ES', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' }) });
          continue;
        }
        d.estado = 'error'; d.error = m;
        log({ tipo: 'error', post: p.id, cuenta: usuario(cu), error: m });
      }
    }
    // Vídeo publicado en todas partes: se borra de tu web a las 24 h (Meta ya lo tiene)
    const fin = p.destinos.every(d => d.estado === 'publicado');
    if (fin && !p.videoBorrado && ahora - Math.max(...p.destinos.map(d => d.cuando || 0)) > 24 * 3600e3) {
      for (const f of [p.video.url, p.portada?.url].filter(Boolean)) {
        try { await ctx.helpers.httpRequest({ method: 'POST', url: SUBIDA, json: true,
          body: { k: CLAVE_SUBIDA, accion: 'borrar', url: f } }); } catch (e) {}
      }
      p.videoBorrado = true;
    }
  }
  // Las publicaciones terminadas se quedan 60 días en el historial
  for (const p of Object.values(M.posts))
    if (p.destinos.every(d => d.estado === 'publicado') && ahora - p.cuando > 60 * 86400e3) delete M.posts[p.id];
  // Limpieza del registro: se guardan las 200 últimas líneas
  for (const k of Object.keys(F).filter(k => k.startsWith('log:')).sort().reverse().slice(200)) alFinal[k] = '';
}
// Analítica de YouTube: cada 30 min el reloj pide a los nodos «YTS …» las últimas 25 piezas del canal (2 unidades de cupo)
const yts = [];
for (const c of ytCanales()) {
  if (Y.pedido && ahora - Y.pedido < 10 * 60e3) continue;
  // Un canal nuevo: primero se pregunta a su conexión qué canal es (1 unidad de cupo)
  if (!c.canal) { { Y.pedido = ahora; yts.push({ clave: c.clave, url: 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true' }); } continue; }
  if (Y.t && ahora - Y.t < 30 * 60e3) continue;
  Y.pedido = ahora;
  yts.push({ clave: c.clave, url: 'https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=25&playlistId=UU' + String(c.canal).slice(2) });
}
return salir(null, { yt: trabajosYT, yts, li: trabajosLI });
