// MetriGEO · apunta el resultado de cada subida a YouTube (viene de «YT subir»)
const FILAS = $input.all();
//__DATOS__
const M = S, log = (o) => apuntar(o);
const trabajos = $('YT filtro').all();
const nombreCanal = () => S.conf.yt?.nombre || 'YouTube';
$('YT subir').all().forEach((it, i) => {
  const t = trabajos[i]?.json; if (!t) return;
  const p = M.posts[t.post]; const d = p && p.destinos.find(x => x.red === 'youtube' && (x.cuenta || 'yt') === (t.clave || 'yt')); if (!d) return;
  const v = it.json || {};
  if (v.id && v.kind === 'youtube#video') {
    d.estado = 'publicado'; d.cuando = Date.now(); d.media = v.id; d.enlace = `https://www.youtube.com/shorts/${v.id}`;
    d.privacidad = v.status?.privacyStatus || '';
    log({ tipo: 'publicado en YouTube', post: p.id, cuenta: nombreCanal(t.clave), enlace: d.enlace,
      detalle: d.privacidad && d.privacidad !== p.yt?.privacidad ? `YouTube lo ha dejado en «${d.privacidad}»` : '' });
  } else {
    const e = v.error; d.estado = 'error';
    d.error = (typeof e === 'string' ? e : e?.message || e?.description || JSON.stringify(e || v).slice(0, 300));
    log({ tipo: 'error', post: p.id, cuenta: nombreCanal(t.clave), error: d.error });
  }
});
return cambios().map(json => ({ json }));

