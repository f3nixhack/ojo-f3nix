<div align="center">
  <img src="build/icon.png" alt="Ojo F3nix" width="84" />
  <h1>Ojo F3nix — Centro de Operaciones 3D y Ciberseguridad</h1>
  <p><strong>Plataforma geoespacial 3D, OSINT defensivo, cámaras públicas en vivo y monitoreo mundial en tiempo real — 100% en español y 100% gratis (<code>$0</code>, sin tarjeta).</strong></p>
  <p>
    <a href="https://ojo-f3nix-kvpr.vercel.app/"><strong>🌐 Abrir Versión Web en Vivo (sin instalar)</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/f3nixhack/ojo-f3nix/releases/latest"><strong>🪟 Descargar App Windows (.exe)</strong></a>
    &nbsp;·&nbsp;
    <a href="https://ojo-f3nix-kvpr.vercel.app/privacidad"><strong>🔒 Política de Privacidad</strong></a>
  </p>
</div>

---

## Vista Previa en Vivo

### 1. Globo 3D en Tiempo Real (Satélites ISS, Clima Mundial, Cables Submarinos y Día/Noche)
![Vista Principal 3D de Ojo F3nix](docs/screenshots/01-globo-3d-en-vivo.png)

### 2. Cámaras CCTV Públicas en Vivo con Cono de Visión 3D
![Cámaras CCTV en Vivo con Cono 3D](docs/screenshots/02-camaras-cctv-cono-3d.png)

### 3. Ciberseguridad Shodan + Filtro Térmico FLIR + Centro de Mando
![Ciberseguridad Shodan, Filtro Térmico FLIR y Herramientas Tácticas](docs/screenshots/03-shodan-flir-centro-mando.png)

---

## Descarga e Instalación Rápida (Windows)

### Opción A — Instalador / Portable para Windows (`.exe`) *(Recomendado — no requiere Node.js)*
1. Entrá a la sección **[Releases](../../releases)** de este repositorio.
2. Descargá **`Ojo-F3nix-Setup-1.8.0.exe`** (instalador clásico) o **`Ojo-F3nix-Portable-1.8.0.exe`** (sin instalar).
3. Hacé doble clic y listo. *(Si Windows SmartScreen muestra aviso por ser software independiente sin firma paga, hacé clic en **Más información → Ejecutar de todas formas**).*

### Opción B — Desde el código fuente con 1 clic (Windows / Mac / Linux)
Requiere tener instalado [Node.js 20+](https://nodejs.org/es):
1. Descargá el repositorio (`Code → Download ZIP` o `git clone`).
2. En **Windows**, hacé doble clic en **`INICIAR-OJO-F3NIX.bat`** (instala, compila y abre Ojo F3nix en tu navegador automáticamente).
3. En **Mac / Linux**, ejecutá `./iniciar-ojo-f3nix.sh`.
4. **Actualizaciones automáticas:** Ojo F3nix avisa automáticamente en pantalla cuando sale una nueva versión en GitHub (con descarga directa en 1 clic en el `.exe`, o doble clic en **`ACTUALIZAR-OJO-F3NIX.bat`** si usás el código fuente).

También podés iniciarlo manualmente desde terminal:
```bash
npm install
npm run build
npm run start
```

---

## Qué incluye Ojo F3nix (todo activable y desactivable por capa)

### Ciberseguridad & Red (100% pasivo y defensivo)
- **Auditoría Shodan InternetDB + RDAP + DNS (SPF/DMARC) + Headers HTTP + TLS** (sin API key), incluyendo botón rápido **`Mi IP`** e importador de reportes propios **Nmap (`.xml`)**.
- **Reputación IP & Vulnerabilidades Explotadas Hoy (`CISA KEV` + `Blocklist.de` + `abuse.ch`)**, traducidas al español.
- **Centro "¿Estoy Seguro?" para todos:** verificador privado de **contraseñas filtradas (`HaveIBeenPwned` k-Anonymity local)**, **generador de claves seguras** y verificador de **Phishing / Malware en vivo** (`OpenPhish` + `URLhaus` + `Blocklist`).
- **Modo Móvil Responsive & App Android nativa (`android/`, API 36):** barra inferior táctil (`Capas`, `Mi Ciudad`, `Cámaras`, `Seguridad`, `Útiles`), optimización GPU WebGL para teléfonos, integración AdMob/UMP aislada (`debug` pruebas / `release` Play Store) y página oficial de Privacidad (`/privacidad`).
- **Centro `📍 Mi Ciudad · Clima 7 Días` (Mundial):** buscador instantáneo de cualquier ciudad del planeta (`Open-Meteo` en español), **ciudades favoritas guardadas**, clima actual (ST, humedad, viento/ráfagas, UV, AQI, amanecer/ocaso), **tira horaria 24 hs + alerta de lluvia**, **pronóstico extendido 7 días** con barras visuales, próximo paso de la ISS y botón **`Volar 3D + Radar`**.
- **Monitor Dólar AR (`DolarApi`) & Cripto (`CoinGecko`) en vivo**, **Radar "¿Tembló recién?" (LatAm y Mundo)**, **Zapping Mundial de Cámaras** con filtros amigables y **Guía de Bienvenida Rápida** para nuevos visitantes.
- **Semáforo de Caídas de Servicios Globales** en vivo (Cloudflare, GitHub, Discord, OpenAI, Vercel, Supabase y Reddit).
- **Mapa 3D de Subdominios** (`crt.sh` + DoH) e **Informes Tácticos en Markdown (`.md`)** descargables.
- **Cables Submarinos + Estaciones de Amarre & IXPs** (TeleGeography, incluyendo Las Toninas y CABASE), **Cortes BGP (Georgia Tech IODA)** y **Noticias de Ciberseguridad y Mundo en español** (INCIBE-CERT, Segu-Info, Hispasec, ESET, BBC Mundo, El País, France 24).

### Cámaras en Vivo, IA Edge & Visión Táctica
- **+350 cámaras y transmisiones de VIDEO EN DIRECTO dentro de la app** (HLS `.m3u8`, MP4, MJPEG y CCTV oficial — cero redirecciones externas) con **conos 3D** y **buscador por ciudad/país**: **Noruega** (HLS), **Alemania** (MP4), **Taiwán** (MJPEG), **Indonesia / Yogyakarta** (HLS), **España** (Madrid + DGT), **Reino Unido** (Londres MP4), **Islandia**, **Finlandia**, **EE. UU.** (Seattle/Washington DC/Baltimore/Nueva Orleans/Minneapolis/California HLS + Miami/Las Vegas/Atlanta/Alaska/Arizona), **Canadá** (Vancouver/Banff/Edmonton/Calgary/Winnipeg), **Argentina 4K**, **Tokio**, **Singapur 1080p**, **Hong Kong**, **Venecia** y **NASA ISS**.
- **IA Edge en tu navegador (`TensorFlow.js COCO-SSD`)** para conteo de autos y personas con gráfico en vivo.
- **Filtros tácticos GLSL en tiempo real:** Normal, Visión Nocturna (`Noct`), Térmico FLIR (`Térm`) y Radar (`Rad`).

### Espacio, Aviación, Clima & Herramientas
- **Vuelos ADS-B civiles y militares públicos** (`adsb.lol`) con auto-escaneo al mover el mapa, buscador por Callsign, **Rastros 3D** y **Seguimiento en 3D (Camera Lock)**.
- **Satélites SGP4 en vivo** (`CelesTrak` / ISS) con **predictor de próximos pasos de la ISS sobre tu ciudad**, **Zonas de Interferencia GPS (`GPSJam` hexágonos H3)**, **Próximos Lanzamientos Espaciales** (`Launch Library 2`), **Clima Espacial & Óvalo Auroral 3D** (`NOAA SWPC`) y **Barcos AIS** (`Digitraffic`).
- **Clima Mundial + Calidad del Aire (AQI / PM2.5 / UV) + Clima Marítimo (`Open-Meteo Marine`: olas y temp. del mar en costas y barcos) + Hora Local Exacta y Amanecer/Atardecer + Precipitación NASA IMERG / RainViewer** + **Día/Noche solar real**, **Sismos USGS**, **Focos de Incendio Satelitales (`NASA FIRMS 24h`)**, **Receptores de Radio Onda Corta / Aviación (`KiwiSDR`)** e **Incendios/Tormentas NASA EONET**.
- **Centro de Mando (`Útiles`)**: Buscador Global de Ciudades (OSM), **Radios en Vivo del Mundo**, **Modo Patrulla Automática**, **Modo TV / Segundo Monitor con Ticker en Español**, **Botón Compartir Vista (Link Directo)**, **Regla 3D**, **Geocercas**, **Notas Propias** y **Captura Táctica PNG**.

---

## Integraciones Gratuitas Opcionales (en `Ajustes ⚙️`)
Todas las claves se guardan **exclusivamente en tu navegador / PC local** y nunca se suben al repositorio:
- **Cesium Ion Free** (`ion.cesium.com`, sin tarjeta): desbloquea **Edificios 3D OSM reales**.
- **Windy Webcams API v3** (`api.windy.com`, gratis): suma miles de webcams fijas reales en todo el mundo.
- **Telegram Bot**: reenvío automático de alertas críticas y geocercas a tu chat.
- **Supabase + PostGIS Free** (migración incluida en `supabase/migrations/`): guardado en nube y honeypot Realtime opcional.

---

## Uso Responsable y Licencia
Ojo F3nix está pensado para **monitoreo defensivo, visualización geoespacial, aprendizaje OSINT y auditoría de activos propios o autorizados**. Las cámaras integradas son transmisiones públicas abiertas y las consultas de red son estrictamente pasivas.

Distribuido bajo licencia **MIT** — ver [LICENSE](./LICENSE).
