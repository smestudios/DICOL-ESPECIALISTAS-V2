# Auditoría de confiabilidad del VISOR DICOL

Última revisión: 15 de diciembre de 2026.

## Criterio general

El VISOR separa cartografía administrativa, estadísticas agropecuarias y registros comerciales internos. No asigna datos a territorios rurales cuando la fuente no contiene ese nivel geográfico. Los datos comerciales proceden del Google Sheets conectado a Apps Script; no se generan ubicaciones ni ventas de respaldo.

## Vistas territoriales

| Vista | Estado | Uso permitido |
|---|---|---|
| Colombia / departamentos | Disponible | Cartografía administrativa UPRA y agregados departamentales de las fuentes conectadas. |
| Departamento / municipios | Disponible | Cartografía UPRA y estadísticas con código municipal/departamental coincidente. |
| Veredas | Referencia parcial | Solo municipios cubiertos por la capa local del Valle del Cauca y registros que pasan el filtro de fuente configurado. No es deslinde oficial ni cobertura nacional. |
| Corregimientos | Referencia parcial | Solo Santiago de Cali. La capa SIG3 se identifica como no oficial y no se extrapola a otros municipios. |
| Provincias / subregiones | Deshabilitada | No existe una división provincial uniforme ni una capa validada para todos los departamentos. Se habilitará únicamente con fuente, productor, acto administrativo, escala, licencia y municipios integrantes documentados. |

No se usan geometrías rurales del DANE. Los códigos DIVIPOLA se mantienen como llaves de relación para vincular registros y estadísticas; no son polígonos rurales.

## Fuentes estadísticas

- **EVA agrícola 2025 (UPRA):** áreas sembradas, cosechadas y producción por municipio, cultivo y periodo. La suma de periodos/ciclos no debe interpretarse como superficie física única; las cifras de los dos últimos años pueden recibir ajustes.
- **Frontera agrícola (UPRA):** capa nacional a escala 1:100.000, versión 4.1. Su superficie se agrega por códigos territoriales publicados por el servicio.
- **Cobertura de la tierra (IDEAM):** capa 100K, periodo 2024. Los códigos 231, 232 y 233 se agrupan como pastos; 242, 243 y 244 se presentan por separado como mosaicos asociados a pastos/cultivos. No se suman en un único indicador de pastos.
- **Base pecuaria UPRA:** pendiente de integración y validación. No se muestran inventarios estimados ni se prorratean cifras departamentales.

## Registros comerciales DICOL

- Ventas, aliados, actividades, demostraciones y certificaciones se leen desde Apps Script / Google Sheets.
- Un registro sin código DIVIPOLA válido no se asigna automáticamente a un municipio.
- Los puntos del mapa requieren coordenadas dentro de rangos válidos. Una ubicación sin coordenadas puede conservar su referencia municipal, pero no aparece como marcador.
- Las coordenadas opcionales de ventas y actividades se validan en el backend: deben venir ambas o ninguna, y deben estar dentro de los rangos geográficos válidos.
- El filtro de cultivo se aplica únicamente cuando el registro comercial tiene un cultivo asociado.
- El conteo de demostraciones respeta cantidades explícitas; un valor cero no se convierte en una demostración adicional.

## Índice de oportunidades

El ranking es exploratorio y sirve para ordenar territorios para revisión comercial. Combina indicadores agropecuarios disponibles con la brecha de aliados georreferenciados. No es una predicción de ventas, demanda, equipos vendibles ni meta comercial. Si no hay al menos una ubicación de aliado visible con coordenadas válidas en la base DICOL, el ranking no se calcula.

## Controles técnicos incorporados

- Consultas geográficas y EVA con límite de espera y validación de respuestas.
- Consultas rurales asociadas a la selección municipal actual; las respuestas de solicitudes anteriores no deben reemplazar la vista vigente.
- Limpieza de geometrías, métricas y leyendas cuando UPRA no devuelve polígonos o falla la consulta.
- Validación de coordenadas antes de crear marcadores comerciales.
- Restablecimiento de filtros, nivel de detalle, capas comerciales y rango temporal.
- Las vistas rurales conservan la estadística municipal como contexto, con aviso explícito; nunca se reparte entre veredas/corregimientos.

## Validación pendiente

La revisión del código y los controles estáticos no sustituyen una prueba funcional en el navegador con la sesión real de Firebase, el Apps Script desplegado y el Google Sheets productivo. Antes de dar por certificada la operación, probar como administrador y como especialista:

1. Abrir Colombia y cada uno de los seis departamentos objetivo.
2. Seleccionar varios municipios y volver a Colombia.
3. Cambiar rápidamente entre municipios y niveles rural/administrativo.
4. Verificar los casos cubiertos y no cubiertos de veredas y corregimientos.
5. Confirmar que los indicadores EVA, UPRA e IDEAM cargan o muestran su error sin sustituir datos.
6. Verificar ventas, demostraciones y aliados con y sin coordenadas.
7. Guardar una actividad, una venta y una ubicación con coordenadas válidas; intentar coordenadas incompletas o fuera de rango y confirmar el rechazo.
8. Repetir la prueba con perfiles administrador y especialista.

La publicación de cambios de `appscript/Code.gs` en GitHub no actualiza por sí sola la implementación de Apps Script. El proyecto desplegado debe recibir el código actualizado y publicarse como una nueva versión de la implementación existente, conservando su URL.
