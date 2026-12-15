# DICOL · VISOR Agrocomercial (V2)

Esta versión mantiene los módulos administrativos existentes y agrega **VISOR Agrocomercial** como acceso principal para el análisis territorial de aliados, ventas y actividades.

## Estructura

- `visor.html`: mapa, filtros territoriales y formularios de captura.
- `assets/scripts/modules/visor.js`: consulta UPRA, renderiza puntos y se conecta al nuevo Apps Script.
- `assets/styles/visor.css`: estilos del visor.
- `appscript/Code.gs`: API completa (rebates + VISOR) para vincular al nuevo Google Sheets.
- `rebates.html`: administración histórica de metas, evaluaciones y rebates; se conserva para no eliminar la fuente comercial.
- Los módulos de legalizaciones, autenticación y actualización permanecen en el proyecto.

## Preparar el Google Sheets del VISOR

1. Crea un Google Sheets nuevo importando `DICOL_VISOR_AGROCOMERCIAL_GOOGLE_SHEETS_API.xlsx`.
2. Conserva exactamente los nombres de pestañas y encabezados del archivo.
3. En ese Google Sheets abre **Extensiones → Apps Script**.
4. Reemplaza el contenido de `Code.gs` con el archivo `appscript/Code.gs` de este repositorio. No pegues simultáneamente el antiguo `Code.gs` y otro `Code_VISOR.gs`, porque se duplicarían constantes y funciones.
5. Ejecuta `setup()` una vez y después `setupVisorAgrocomercial()` una vez. Autoriza los permisos solicitados. Las filas pendientes del Excel ya tienen identificadores de origen para que la preparación no vuelva a duplicar los saldos históricos de demos y certificados.
6. En **Configuración del proyecto → Propiedades del script**, agrega `FIREBASE_WEB_API_KEY` con la API key web de tu proyecto Firebase.
7. Implementa como **Aplicación web** (ejecutar como tu cuenta; acceso según la política interna de DICOL) y copia la URL terminada en `/exec`.
8. Pega esa URL en `visorAppsScriptUrl` dentro de `assets/scripts/config/dicol-config.js`. Publica el cambio de GitHub Pages.

## Uso y geografía

- La interfaz consulta las capas de UPRA: departamentos (MapServer/7) y municipios (MapServer/8), con el código DIVIPOLA.
- Longitud es X y latitud es Y. Para dibujar en Leaflet se usa primero Y y luego X.
- Los puntos de aliados se leen exclusivamente de `UbicacionesAliados` en Google Sheets y solo se dibujan si tienen coordenadas válidas y `visible_en_mapa=true`. Si la API falla o no hay puntos, el visor no sustituye los datos con ubicaciones estáticas antiguas.
- Las ventas SELL THROUGH y las actividades históricas no se geolocalizan automáticamente con el municipio del aliado. Debe ingresarse el lugar real de la operación.
- El detalle de veredas está limitado a las geometrías locales disponibles en municipios del Valle del Cauca y filtra registros cuyo campo `FUENTE` menciona DANE. Ese filtro textual no certifica por sí solo la procedencia jurídica ni la vigencia.
- El detalle de corregimientos usa la capa SIG3 disponible para Santiago de Cali. No se extrapola a otros municipios.
- Provincias/subregiones permanecen desactivadas: no existe una división nacional uniforme validada para esta vista.
- Las estadísticas de EVA, frontera agrícola e IDEAM siguen siendo municipales o departamentales; no se distribuyen artificialmente entre veredas o corregimientos.
- Sin configurar `visorAppsScriptUrl`, el mapa público funciona en modo lectura y no muestra cifras comerciales ni puntos de aliados de respaldo; los formularios de guardado quedan deshabilitados.

## Seguridad

No incluyas claves privadas ni tokens en este repositorio. Restringe el Google Sheets y el acceso a la aplicación a personal autorizado. La API valida el token Firebase y el vínculo de especialista en el backend.
