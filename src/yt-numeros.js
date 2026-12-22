// MetriGEO · apunta los números de las últimas piezas de YouTube (los pide el reloj cada 30 min).
const FILAS = $input.all();
//__DATOS__
const M = S, log = (o) => apuntar(o);
const Y = S.conf.yt = S.conf.yt || {}, ahora = Date.now();
const j = $('YTS datos').first()?.json || {};
const lista = $('YTS lista').first().json || {};
const msg = (e) => String((e && (e.message || e)) || '').slice(0, 200);
if (lista.kind === 'youtube#channelListResponse') {
  // Primera vez: la conexión dice qué canal es
  const c = (lista.items || [])[0];
  if (c) { Object.assign(Y, { canal: c.id, nombre: c.snippet?.title || 'Canal de YouTube', foto: c.snippet?.thumbnails?.default?.url || '' });
    Y.err = ''; Y.pedido = 0; log({ tipo: 'canal de YouTube conectado', cuenta: Y.nombre }); }
  else Y.err = 'esa cuenta de Google no tiene canal de YouTube';
} else if (j.error || lista.error || !Array.isArray(j.items)) {
  Y.err = msg(j.error) || msg(lista.error) || 'no se pudieron leer los números';
} else {
  Y.err = '';
  const n = (v) => (v == null ? null : Number(v));
  for (const v of j.items) {
    const sn = v.snippet || {}, st = v.statistics || {};
    M.stats['yt-' + v.id] = { red: 'youtube', cuenta: 'yt', id: v.id, texto: String(sn.title || '').slice(0, 300), cuando: Date.parse(sn.publishedAt) || 0,
      enlace: 'https://www.youtube.com/shorts/' + v.id, mini: sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url || '', tipo: 'VIDEO', t: ahora,
      m: { vistas: n(st.viewCount), likes: n(st.likeCount), comentarios: n(st.commentCount) } };
  }
  Y.t = ahora;
}
return cambios().map(json => ({ json }));
