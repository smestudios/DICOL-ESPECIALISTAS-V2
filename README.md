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
- Los puntos de tienda con coordenadas disponibles aparecen en el modo inicial; los puntos con conflicto o sin coordenadas quedan fuera del mapa.
- Las ventas SELL THROUGH y las actividades históricas no se geolocalizan automáticamente con el municipio del aliado. Debe ingresarse el lugar real de la operación.
- La capa de corregimientos/centros poblados no se habilita en esta versión: el recurso oficial específico debe validarse antes de incorporarlo.
- Sin configurar `visorAppsScriptUrl`, el mapa de referencia y los filtros iniciales funcionan en modo lectura; los formularios de guardado quedan deshabilitados hasta conectar el nuevo Sheets.

## Seguridad

No incluyas claves privadas ni tokens en este repositorio. Restringe el Google Sheets y el acceso a la aplicación a personal autorizado. La API valida el token Firebase y el vínculo de especialista en el backend.
