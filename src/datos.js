// ---------- Los datos ----------
// Todo vive en la tabla «metrigeo» de n8n, una fila por cosa (cuenta, publicación, estadística, línea del registro).
// Así, aunque guardes una publicación justo cuando el reloj está publicando otra, cada una va a su fila y nadie pisa a nadie.
const F = {}; for (const { json: f } of FILAS) if (f.clave && f.valor) F[f.clave] = f.valor;
const grupo = (p) => Object.fromEntries(Object.entries(F).filter(([k]) => k.startsWith(p + ':')).map(([k, v]) => [k.slice(p.length + 1), JSON.parse(v)]));
const GRUPOS = { posts: 'post', stats: 'stat', seguidores: 'seg', hist: 'hist', horas: 'horas', cuentas: 'cuenta', conf: 'conf' };
const S = Object.fromEntries(Object.entries(GRUPOS).map(([g, p]) => [g, grupo(p)]));
S.log = Object.values(grupo('log')).sort((x, y) => (x.t < y.t ? 1 : -1));
const alFinal = {};   // filas sueltas que se escriben tal cual (registro nuevo, registro viejo que se borra)
const apuntar = (o) => { const l = { t: new Date().toISOString(), ...o }; S.log.unshift(l); alFinal['log:' + l.t + '-' + Math.random().toString(36).slice(2, 8)] = JSON.stringify(l); };
// Solo se escriben las filas que han cambiado. Una fila con el valor vacío es una fila borrada (la limpia el reloj).
function cambios() {
  const r = { ...alFinal };
  for (const [g, p] of Object.entries(GRUPOS)) {
    for (const [k, v] of Object.entries(S[g])) { const t = JSON.stringify(v); if (F[p + ':' + k] !== t) r[p + ':' + k] = t; }
    for (const k of Object.keys(F)) if (k.startsWith(p + ':') && !(k.slice(p.length + 1) in S[g])) r[k] = '';
  }
  return Object.entries(r).map(([clave, valor]) => ({ clave, valor }));
}
