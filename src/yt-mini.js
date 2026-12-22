// MetriGEO · apunta si YouTube aceptó la portada como miniatura del Short (viene de «YT mini subir»)
const FILAS = [];   // solo añade líneas al registro
//__DATOS__
const trabajos = $('YT mini').all();
$input.all().forEach((it, i) => {
  const t = trabajos[i]?.json; if (!t) return;
  const r = it.json || {};
  const ok = !r.error && (r.kind === 'youtube#thumbnailSetResponse' || Array.isArray(r.items));
  apuntar({ tipo: ok ? 'miniatura puesta en YouTube' : 'error', post: t.post, cuenta: 'YouTube',
    ...(ok ? {} : { error: 'YouTube no aceptó la portada: ' + (r.error?.message || JSON.stringify(r.error || r).slice(0, 200)) }) });
});
return cambios().map(json => ({ json }));

