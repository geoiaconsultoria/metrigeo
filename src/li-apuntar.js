// MetriGEO · apunta cada trozo subido a LinkedIn (viene de «LI subir»): guarda su ETag para cerrar la subida en la vuelta siguiente
const FILAS = $input.all();
//__DATOS__
const M = S, log = (o) => apuntar(o);
const trabajos = $('LI filtro').all();
$('LI subir').all().forEach((it, i) => {
  const t = trabajos[i]?.json; if (!t) return;
  const p = M.posts[t.post]; const d = p && p.destinos.find(x => x.red === 'linkedin' && x.cuenta === t.cuenta); if (!d || !d.partes || !d.partes[t.n]) return;
  const r = it.json || {}; const h = r.headers || {};
  const etag = h.etag || h.ETag || '';
  if (etag && !r.error) d.partes[t.n].etag = etag;
  else if (d.estado !== 'error') {
    const e = r.error; d.estado = 'error';
    d.error = 'LinkedIn no aceptó un trozo del vídeo: ' + (typeof e === 'string' ? e : e?.message || JSON.stringify(e || r).slice(0, 200));
    log({ tipo: 'error', post: p.id, cuenta: 'LinkedIn', error: d.error });
  }
});
return cambios().map(json => ({ json }));

