# Capas territoriales rurales del VISOR DICOL

## Fuentes conectadas

- **Veredas del Valle del Cauca (referencia local):** servicio ArcGIS `CARTOGRAFIA_BASE/FeatureServer/4`. Campos usados: `DPTOMPIO`, `NOMBRE_VER`, `VIGENCIA`, `FUENTE` y `AREA_HA`. La consulta filtra por el código municipal seleccionado y excluye filas cuya cadena `FUENTE` contenga “DANE”; además, conserva únicamente cadenas que mencionan POT, PBOT, EOT, acuerdo o alcaldía. Esta regla no demuestra por sí misma el origen real de los polígonos.
- **Corregimientos de Santiago de Cali (referencia SIG3):** servicio ArcGIS `Mapa_sig_3_WFL1/FeatureServer/5`, capa `Corregimientos`. Campos usados: `gid`, `id_correg` y `corregimie`. Se muestra como referencia y no como deslinde oficial, porque el servicio consultado no acredita en sus metadatos productor institucional, acto administrativo, escala y licencia.

## Cobertura y límites de uso

La capa veredal es una compilación local. Su metadata pública no identifica de forma suficiente productor, escala, licencia ni acto administrativo para cada polígono. El filtro de texto sobre `FUENTE` es una exclusión técnica solicitada para evitar registros que declaren DANE; no certifica que la geometría esté jurídicamente validada, vigente o libre de cualquier insumo externo. La capa se limita al Valle del Cauca y se presenta como referencia.

La capa de corregimientos se limita a Santiago de Cali. El servicio identifica atributos geométricos, pero no aporta por sí solo un acto administrativo, escala, licencia ni productor institucional suficientes para tratarla como límite oficial. Por eso se rotula como referencia SIG3, no oficial.

El visor solo consulta el municipio seleccionado. Si la capa no cubre el municipio, conserva la geometría administrativa UPRA y muestra un aviso; no dibuja polígonos aproximados ni reutiliza la geometría rural de otra selección.

## Estadísticas

EVA, frontera agrícola UPRA e IDEAM se consultan al nivel municipal/departamental. No se distribuyen sus superficies, cultivos, producción o coberturas entre veredas o corregimientos. En las vistas rurales, el panel identifica expresamente que las cifras disponibles siguen siendo municipales.

## Provincias y subregiones

No se activa una capa nacional de provincias. La división provincial/subregional no es uniforme entre departamentos. Cada futura capa debe documentar fuente, acto de creación, municipios integrantes, productor, fecha, escala, licencia y vigencia antes de habilitarse.

## Exclusión de cartografía rural DANE

No se consumen polígonos rurales del DANE en estas vistas. Los códigos DIVIPOLA se usan únicamente para relacionar la selección territorial con los registros; no equivalen a utilizar una geometría rural del DANE.
