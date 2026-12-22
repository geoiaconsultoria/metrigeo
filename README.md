# MetriGEO

Tu propio programador de publicaciones. Subes el vídeo una vez, eliges día y hora, y sale solo en Instagram, YouTube y LinkedIn. Con calendario, borradores y estadísticas, y sin límite de publicaciones al mes puesto por nadie más que las propias redes.

Funciona dentro de [n8n](https://n8n.io), con las API oficiales de cada red.

## Qué hace

- Calendario semanal, listado y borradores.
- **Instagram:** reels con portada, primer comentario y etiqueta de IA, e historias con vídeo o foto.
- **YouTube** (opcional): Shorts con título, visibilidad y miniatura.
- **LinkedIn:** vídeo en tu perfil personal.
- Un texto para todas las redes o uno distinto para cada una.
- Números de Instagram y YouTube, y las horas en que tus seguidores están conectados.
- Si Instagram falla un momento, lo reintenta durante una hora.

TikTok no está: su API solo deja publicar en público a las apps que TikTok aprueba.

## Qué necesitas

1. Un n8n encendido todo el día y con dirección `https`, con tablas de datos («Data tables»). Está probado en la 2.21 y la 2.50.
2. Una web con PHP, en cualquier hosting. Ahí se guardan los vídeos hasta que las redes los recogen; se borran solos 24 horas después de publicarse en todas.
3. Una cuenta de Instagram de empresa o de creador, y una de desarrollador de Meta: <https://developers.facebook.com>.
4. Para LinkedIn, una app en <https://developer.linkedin.com>. Para YouTube, un proyecto en Google Cloud.
5. Node 18 o más nuevo, solo para crear los archivos la primera vez.

## Instalación

### 1. Crea tus archivos

```
node crear.mjs https://n8n.tudominio.com https://tudominio.com/metrigeo
```

La segunda dirección es la carpeta de tu web donde irán los vídeos. Añade `--youtube` si lo quieres para YouTube, y `--zona America/Mexico_City` si tu zona horaria no es la de este ordenador.

En la carpeta `mi-metrigeo` aparecen `metrigeo.json`, `subir.php` y `MIS-DATOS.txt`. **Esa carpeta es privada:** no la subas a ningún sitio.

### 2. Sube `subir.php`

Cópialo en la carpeta de tu web que has elegido. Si tus vídeos pesan mucho, sube en tu hosting los límites `upload_max_filesize` y `post_max_size` de PHP.

### 3. Ponlo en n8n

Crea un flujo nuevo, impórtalo desde archivo con `metrigeo.json` y actívalo. Si pusiste YouTube, abre antes los cinco nodos que piden conexión («YT sesion», «YT subir», «YT mini subir», «YTS lista» y «YTS datos») y elige la tuya.

### 4. Conecta tus cuentas

Abre el panel (el enlace está en `MIS-DATOS.txt`) y entra en «Cuentas».

- **Instagram:** en tu app de Meta, añade tu cuenta como evaluador y acepta la invitación desde Instagram. Genera el token con los permisos `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments` e `instagram_manage_insights` (en apps antiguas con inicio de sesión de Instagram, los mismos con `instagram_business_` delante). Pégalo en el panel y pulsa «Comprobar que puede publicar».
- **LinkedIn:** en tu app, pide los productos «Share on LinkedIn» y «Sign In with LinkedIn using OpenID Connect». Pega la dirección de vuelta de `MIS-DATOS.txt` y copia en el panel el Client ID y el Client Secret. La conexión dura 60 días.

Las redes cambian los nombres de sus menús a menudo: si no encuentras algo, busca el equivalente.

### 5. Pruébalo

Programa un vídeo para dentro de unos minutos y mira que salga en cada red antes de confiarle una semana entera.

## Lo que conviene saber

- El reloj mira cada 2 minutos: una publicación puede salir hasta un par de minutos después de su hora, y algo más si el vídeo tarda en procesarse. Los reels que coinciden a la misma hora salen de uno en uno.
- Google puede dejar en privado los vídeos subidos desde un proyecto que no ha revisado. Haz la primera prueba y mira cómo queda.
- Marca la casilla de IA cuando toque: en Instagram y YouTube se pone sola; en LinkedIn tienes que decirlo tú en el texto.
- Quien tenga el enlace del panel puede publicar en tus cuentas. Si se te escapa, borra `mi-metrigeo/claves.json`, repite los pasos 1 a 3 y desactiva el flujo viejo.
- Los datos viven en una tabla de n8n que se llama `metrigeo` y se crea sola. Ahí están también los tokens: quien entre en tu n8n puede verlos.

## Pruebas

En `pruebas/` hay unas redes de mentira y el recorrido entero, por si quieres cambiar algo sin publicar nada de verdad.

## Licencia

MIT. Creado por GEOIA ([@miguelgeoia](https://instagram.com/miguelgeoia)). No tiene relación con Meta, Instagram, YouTube, LinkedIn ni n8n.
