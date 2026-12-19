# Ojo F3nix — Pack Google Play Console (Español · 100% Seguro para Políticas)

## Identificación
- **Nombre de la app (≤ 30 caracteres):** `Ojo F3nix: Globo 3D en Vivo` (27 caracteres)
- **Package ID:** `com.f3nix.ojo`
- **Política de Privacidad:** `https://ojo-f3nix-kvpr.vercel.app/privacidad`
- **app-ads.txt:** `https://ojo-f3nix-kvpr.vercel.app/app-ads.txt`
- **Categoría recomendada:** Mapas y navegación (o Clima / Herramientas)
- **Clasificación de contenido:** Para mayores de 12 años / T (Adolescentes)

## Descripción breve (≤ 80 caracteres)
`Globo 3D en vivo: clima y lluvia, sismos, vuelos, cámaras públicas y seguridad.` (79 caracteres)

## Descripción completa
Explorá el planeta en tiempo real con **Ojo F3nix**, tu centro visual 3D gratuito y 100% en español.

**Qué podés ver y hacer en vivo:**
- **Mi Ciudad en 1 toque:** clima actual, alerta de probabilidad de lluvia en las próximas 12 horas, próximo paso visible de la Estación Espacial Internacional (ISS), sismos cercanos y vuelos pasando sobre tu zona.
- **Cámaras públicas del mundo:** vistas en vivo de ciudades, playas, tránsito y el espacio con modo **Viajar (Zapping)** automático.
- **Planeta y espacio en tiempo real:** sismos recientes (LatAm y Mundo), alertas naturales NASA EONET, focos de calor satelitales, radar meteorológico global, clima marítimo, satélites orbitales, vuelos civiles y tráfico marítimo.
- **Centro "¿Estoy Seguro?" (privado):** verificá si alguna contraseña apareció en filtraciones públicas (con privacidad k-Anonymity: tu clave nunca sale de tu teléfono), generá contraseñas seguras y comprobá enlaces sospechosos contra bases públicas de phishing.
- **Útiles diarios:** cotización del Dólar en Argentina y principales criptomonedas, estado de servicios populares en la nube, radios públicas del mundo y noticias geolocalizadas en español.

Cada capa se activa y desactiva de forma independiente para mantener una lectura limpia, fluida y cómoda.

## Seguridad de Datos (Play Console Data Safety)
- **¿Recopila o comparte datos?** Sí, únicamente los recolectados automáticamente por el SDK de **Google AdMob** (identificador de publicidad, diagnósticos e interacciones con anuncios) para publicidad.
- **¿Los datos se cifran en tránsito?** Sí (HTTPS/TLS).
- **Ubicación precisa:** No se solicita permiso de GPS (`ACCESS_FINE_LOCATION` no se usa). Solo ubicación aproximada por IP bajo demanda al pulsar *"Mi Ciudad"*.
- **Contraseñas verificadas:** Procesadas 100% en el dispositivo mediante SHA-1 k-Anonymity (no se recopilan ni almacenan).

## Cómo activar tus anuncios REALES en el AAB de Play Store
1. Creá la app **Ojo F3nix** en tu consola de **AdMob** (`ca-app-pub-8547505502410003`) y generá 4 bloques:
   - Banner Adaptativo
   - Carga de aplicación (App Open)
   - Intersticial
   - Recompensado (opcional, "Quitar banner 2 hs")
2. Creá `android/admob.properties` (ignorado por Git) con:
   ```properties
   ADMOB_APP_ID=ca-app-pub-8547505502410003~XXXXXXXXXX
   ADMOB_BANNER_ID=ca-app-pub-8547505502410003/XXXXXXXXXX
   ADMOB_APP_OPEN_ID=ca-app-pub-8547505502410003/XXXXXXXXXX
   ADMOB_INTERSTITIAL_ID=ca-app-pub-8547505502410003/XXXXXXXXXX
   ADMOB_REWARDED_ID=ca-app-pub-8547505502410003/XXXXXXXXXX
   ```
3. Compilá el `.aab` firmado de producción (`bundleRelease`). Tu `app-debug.apk` seguirá usando siempre IDs de PRUEBA de Google automáticamente.
