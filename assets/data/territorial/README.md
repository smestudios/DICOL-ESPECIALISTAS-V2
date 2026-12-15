# Capas territoriales rurales del VISOR DICOL

## Fuentes conectadas

- **Veredas del Valle del Cauca (referencia local):** servicio ArcGIS `CARTOGRAFIA_BASE/FeatureServer/4`. Campos usados: `DPTOMPIO`, `NOMBRE_VER`, `VIGENCIA`, `FUENTE` y `AREA_HA`. La consulta filtra por el código municipal seleccionado y excluye filas cuya cadena `FUENTE` contenga “DANE”; además, conserva únicamente cadenas que mencionan POT, PBOT, EOT, acuerdo o alcaldía. Esta regla no demuestra por sí misma el origen real de los polígonos.
- **Corregimientos municipales (cobertura progresiva):** servicios locales documentados para Cali (`Corregimientos_Cali/FeatureServer/0`), Pasto (`Ecosistemas_principales_Pasto_WFL1/FeatureServer/1`) e Ibagué (`G1__Modelo_Territorial_WFL1/FeatureServer/8`). Cada fuente tiene campos y metadatos distintos; se normalizan en el visor y se etiqueta la procedencia de cada una. La lista no equivale a cobertura nacional completa.

## Cobertura y límites de uso

La capa veredal es una compilación local. Su metadata pública no identifica de forma suficiente productor, escala, licencia ni acto administrativo para cada polígono. El filtro de texto sobre `FUENTE` es una exclusión técnica solicitada para evitar registros que declaren DANE; no certifica que la geometría esté jurídicamente validada, vigente o libre de cualquier insumo externo. La capa se limita al Valle del Cauca y se presenta como referencia.

Las capas de corregimientos municipales disponibles son parciales y proceden de servicios locales distintos. Pasto identifica a la Secretaría de Planeación municipal como responsable; los servicios de Cali e Ibagué no contienen metadatos completos de productor, acto administrativo, escala y licencia. Por ello se muestran como cartografía municipal de referencia y no como una delimitación nacional jurídicamente certificada. Para ampliar la cobertura se debe incorporar y documentar la fuente del municipio correspondiente.

El visor solo consulta el municipio seleccionado. Si la capa no cubre el municipio, conserva la geometría administrativa UPRA y muestra un aviso; no dibuja polígonos aproximados ni reutiliza la geometría rural de otra selección.

## Estadísticas

EVA, frontera agrícola UPRA e IDEAM se consultan al nivel municipal/departamental. No se distribuyen sus superficies, cultivos, producción o coberturas entre veredas o corregimientos. En las vistas rurales, el panel identifica expresamente que las cifras disponibles siguen siendo municipales.

## Provincias y subregiones



## Exclusión de cartografía rural DANE

No se consumen polígonos rurales del DANE en estas vistas. Los códigos DIVIPOLA se usan únicamente para relacionar la selección territorial con los registros; no equivalen a utilizar una geometría rural del DANE.
