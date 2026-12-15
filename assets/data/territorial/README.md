# Capas territoriales rurales del VISOR DICOL

## Fuentes conectadas
- **Veredas del Valle del Cauca:** servicio ArcGIS CARTOGRAFIA_BASE/FeatureServer/4. El visor filtra por código municipal y excluye registros cuyo campo FUENTE contenga DANE. Conserva los atributos FUENTE, VIGENCIA, NOMBRE_VER y AREA_HA cuando estén disponibles.
- **Corregimientos de Santiago de Cali:** servicio ArcGIS Sig3_Angelica_WFL1/FeatureServer/6.

## Cobertura
La capa veredal del Valle es una compilación local con procedencias registradas por polígono; no implica cobertura homogénea ni vigencia idéntica en todos los municipios. El visor solo muestra el municipio seleccionado y no extrapola límites a otros municipios o departamentos.

La capa de corregimientos corresponde a Santiago de Cali. Para ampliar a otros municipios se deben validar POT, PBOT, EOT o acuerdos municipales y registrar productor, fecha, escala, licencia y atributos.

## Estadísticas
Los datos municipales de EVA, UPRA e IDEAM no se distribuyen entre veredas o corregimientos. La capa rural muestra geometrías y atributos cartográficos; las estadísticas se activarán cuando exista información medida a ese nivel.

## Provincias y subregiones
No se activa una capa nacional de provincias porque la división provincial/subregional no es uniforme entre departamentos. Cada capa futura debe documentar acto de creación, municipios integrantes y vigencia.
