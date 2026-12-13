# Configuración de VISOR

## Integraciones actuales

VISOR usa tres grupos de fuentes públicas para calcular estadísticas territoriales:

1. **Cartografía administrativa UPRA**
   - Departamentos: servicio de referencia geográfica, capa 7.
   - Municipios: servicio de referencia geográfica, capa 8.
   - El área total mostrada se calcula a partir de la geometría del polígono consultado y se expresa en hectáreas.

2. **UPRA – EVA, Base Agrícola 2019–2025**
   - Recurso público: `uejq-wxrr` en Datos Abiertos Colombia.
   - API: `https://www.datos.gov.co/resource/uejq-wxrr.json`
   - Campos usados: DIVIPOLA departamento/municipio, cultivo, año, periodo, área sembrada, área cosechada y producción.
   - La versión actual toma 2025 como referencia anual. La superficie sembrada se suma por cultivo y periodo informado; no debe interpretarse como superficie física única sin considerar los ciclos y periodos de siembra.

3. **UPRA – Frontera agrícola**
   - Servicio: `https://sig.upra.gov.co/server/rest/services/ordenamiento_productivo/frontera_agricola/MapServer/0`
   - Agrupa `area_ha` por los códigos DIVIPOLA municipales y departamentales.

4. **IDEAM – Cobertura de la tierra 2024**
   - Servicio: `https://visualizador.ideam.gov.co/gisserver/rest/services/Estado_Cobertura_Tierra/MapServer/10`
   - Pastos: códigos 231 (limpios), 232 (arbolados) y 233 (enmalezados).
   - Mosaicos separados: 242, 243 y 244. No se suman al indicador de pastos/potreros para evitar confundir coberturas mixtas con áreas de pasto puro.

## Qué muestra el mapa

- Al pasar el mouse sobre un departamento o municipio aparece una ficha con área total, frontera agrícola, área sembrada EVA 2025, pastos IDEAM 2024 y los principales cultivos.
- Al seleccionar un territorio, el panel lateral muestra los indicadores y el ranking de hasta diez cultivos con área sembrada, cosechada, producción y rendimiento calculado.
- Los datos municipales EVA se consultan al entrar a un departamento y se conservan en memoria de la página mientras el usuario navega.
- Las superficies se identifican por fuente y periodo. Los valores ausentes se muestran como «—» o «Sin información», no como cero.

## Inventario pecuario

UPRA publica la **Base Pecuaria 2019–2025** por separado en la página EVA 2025:

`https://upra.gov.co/sites/default/files/2026-05/BasePecuaria20192025.xlsx`

La integración de esa hoja de cálculo todavía está pendiente. Hasta completar la lectura y validar sus nombres de columnas, el VISOR deja explícito que no hay cifras de especies pecuarias cargadas; no se imputan datos ni se trasladan totales departamentales a los municipios.

## Actualización de fuentes

- El conjunto EVA agrícola 2019–2025 se encuentra publicado en Datos Abiertos Colombia y es suministrado por UPRA.
- 2025 es el último año anual completo usado por esta integración. Los datos preliminares de EVA 2026 no se mezclan con los resultados anuales de 2025.
- La cobertura IDEAM usada en esta versión corresponde al periodo 2024.
- Antes de una presentación comercial, revisar las fechas y notas metodológicas de las fuentes oficiales.

## Backend interno DICOL

- Importar el Excel comercial a Google Sheets antes de ejecutar la preparación.
- Usar solo `appscript/Code.gs` como backend de Rebates y VISOR.
- Configurar `FIREBASE_WEB_API_KEY` en las propiedades de Apps Script.
- Desplegar el proyecto como aplicación web y colocar la URL `/exec` en `visorAppsScriptUrl`.

Las estadísticas agropecuarias oficiales se consultan directamente desde fuentes públicas; las ventas, aliados, actividades, demostraciones y certificaciones siguen viniendo de los registros internos DICOL.
