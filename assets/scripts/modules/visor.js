import { auth } from "../auth/firebase-client.js";
import { DICOL_CONFIG } from "../config/dicol-config.js";

const API_URL = String(DICOL_CONFIG.visorAppsScriptUrl || "").trim();
const API_VERSION = DICOL_CONFIG.visorApiVersion || "1.5";
const UPRA_ROOT = "https://geoservicios.upra.gov.co/arcgis/rest/services/referencia_geografica/referencia_geografica/MapServer";
const DEPT_LAYER = UPRA_ROOT + "/7";

const MUNI_LAYER = UPRA_ROOT + "/8";
const EVA_AGRICULTURE_API = "https://www.datos.gov.co/resource/uejq-wxrr.json";
const EVA_DATA_PAGE = "https://upra.gov.co/es-co/eva/eva-2025";
const EVA_LIVESTOCK_FILE = "https://upra.gov.co/sites/default/files/2026-05/BasePecuaria20192025.xlsx";
const EVA_REFERENCE_YEAR = 2025;
const FRONTIER_LAYER = "https://sig.upra.gov.co/server/rest/services/ordenamiento_productivo/frontera_agricola/MapServer/0";
const IDEAM_COVERAGE_LAYER = "https://visualizador.ideam.gov.co/gisserver/rest/services/Estado_Cobertura_Tierra/MapServer/10";
const CORREGIMIENTO_SOURCES = {
  "76001": {
    endpoint:"https://services7.arcgis.com/fHfQ8qeNWagUQB9e/ArcGIS/rest/services/Corregimientos_Cali/FeatureServer/0/query",
    sourceUrl:"https://services7.arcgis.com/fHfQ8qeNWagUQB9e/ArcGIS/rest/services/Corregimientos_Cali/FeatureServer/0",
    outFields:"FID,id_correg,corregimie", nameField:"corregimie",
    municipality:"Santiago de Cali", department:"Valle del Cauca",
    sourceLabel:"Servicio Corregimientos_Cali · referencia municipal",
    sourceStatus:"El servicio no publica productor, acto administrativo ni escala en sus metadatos."
  },
  "52001": {
    endpoint:"https://services3.arcgis.com/Xz7KwnuStuAtkWz2/ArcGIS/rest/services/Ecosistemas_principales_Pasto_WFL1/FeatureServer/1/query",
    sourceUrl:"https://services3.arcgis.com/Xz7KwnuStuAtkWz2/ArcGIS/rest/services/Ecosistemas_principales_Pasto_WFL1/FeatureServer/1",
    outFields:"FID,Corregimie", nameField:"Corregimie",
    municipality:"Pasto", department:"Nariño",
    sourceLabel:"Secretaría de Planeación municipal · Alcaldía de Pasto",
    sourceStatus:"La capa identifica su dependencia responsable y describe la división rural municipal."
  },
  "73001": {
    endpoint:"https://services7.arcgis.com/dky8sxmuaUSlXW9a/ArcGIS/rest/services/G1__Modelo_Territorial_WFL1/FeatureServer/8/query",
    sourceUrl:"https://services7.arcgis.com/dky8sxmuaUSlXW9a/ArcGIS/rest/services/G1__Modelo_Territorial_WFL1/FeatureServer/8",
    outFields:"OBJECTID,Id,Nombre", nameField:"Nombre",
    municipality:"Ibagué", department:"Tolima",
    sourceLabel:"Servicio del Modelo Territorial municipal de Ibagué",
    sourceStatus:"El servicio describe el modelo territorial municipal; sus metadatos no detallan acto administrativo ni licencia."
  }
};
const ALLY_ICON_URL = "assets/images/visor/aliado-pin.svg";
const $ = (selector) => document.querySelector(selector);
let map, territoryLayer, partnerMarkerLayer, salesMarkerLayer, demoMarkerLayer, allyMarkerIcon, ruralTerritoryLayer;
let activeRuralSource=null;
let activeCoverageCodes = new Set();
let activeMapValues = new Map();
let activeMapMetric = "coverage";
let activeMapScale = {min:0,max:0};
let activeTerritoryLevel = "department";
let departments = [];
let municipalities = [];
let appData = {partners:[],specialists:[],partnerLocations:[],salesDetails:[],territorialActivities:[],territorialPending:[]};
let apiReady = false;
let territoryRequest = 0;
let lastMapExtentKey = "";
let currentTerritoryFeatures = [];
let hoverTerritoryTooltip = null;
let evaDepartmentLoads = new Map();
let evaMunicipalityByDepartment = new Map();
let territorialStats = {
  evaByDepartment: new Map(),
  frontierByMunicipality: new Map(),
  frontierByDepartment: new Map(),
  pastureByMunicipality: new Map(),
  pastureByDepartment: new Map(),
  errors: [],
  loaded: false
};

function setStatus(title, detail, state="pending") {
  $("#apiStatus").textContent = title;
  $("#apiDetail").textContent = detail;
  $("#apiDot").classList.toggle("is-ready",state==="ready");
  $("#apiDot").classList.toggle("is-error",state==="error");
}
function bool(value) { return value===true || String(value).toLowerCase()==="true" || value===1 || value==="1"; }
function number(value) { const n=Number(value); return Number.isFinite(n)?n:null; }
function clean(value) { return String(value??"").trim(); }
function periodOf(row, dateField) {
  if (clean(row.periodo)) return clean(row.periodo);
  const date=clean(row[dateField]);
  if (/^\d{4}-\d{2}/.test(date)) return date.slice(0,4)+"-Q"+Math.ceil(Number(date.slice(5,7))/3);
  return "";
}
function currentFilters() {
  return {
    dept: $("#filterDepartment").value,
    muni: $("#filterMunicipality").value,
    partner: $("#filterPartner").value,
    year: $("#filterYear").value,
    quarter: $("#filterQuarter").value,
    type: $("#filterType").value,
    crop: $("#filterCrop")?.value || "",
    specialist: $("#filterSpecialist")?.value || ""
  };
}
function selectedDepartmentName(code) { return departments.find(d=>d.code===code)?.name || ""; }
function selectedMunicipalityName(code) { return municipalities.find(m=>m.code===code)?.muni || ""; }
function selectedPartnerName(id) {
  return appData.partners.find(p=>p.id===id)?.nombre || "";
}
function normalizeText(value) {
  return clean(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().trim();
}

function normalizeDivipola(value) {
  const digits=clean(value).replace(/\D/g,"");
  if(digits.length===1) return digits.padStart(2,"0");
  if(digits.length===4) return digits.padStart(5,"0");
  return digits;
}

function territoryInfo(row) {
  const rawCode=row.codigo_divipola || row.divipola || row.cod_dane_mpio || row.codgeo || row.code || "";
  const code=normalizeDivipola(rawCode);
  const deptName=row.departamento || row.dept || row.nombre_departamento || "";
  const muniName=row.municipio || row.muni || "";
  let deptCode=code.length===5?code.slice(0,2):(code.length===2?code:"");
  let muniCode=code.length===5?code:"";
  if(!deptCode && deptName) {
    deptCode=departments.find(d=>normalizeText(d.name)===normalizeText(deptName))?.code || "";
  }
  if(!muniCode && muniName) {
    const matches=municipalities.filter(m=>
      (!deptCode || m.dept===deptCode) && normalizeText(m.muni)===normalizeText(muniName)
    );
    if(matches.length===1) {
      muniCode=matches[0].code;
      if(!deptCode) deptCode=matches[0].dept;
    }
  }
  return {deptCode,muniCode};
}
function matchCrop(row,f) { return !f.crop || normalizeText(row.cultivo||"")===normalizeText(f.crop); }
function matchGeo(row,f) {
  const info=territoryInfo(row);
  return (!f.dept || info.deptCode===f.dept) &&
    (!f.muni || info.muniCode===f.muni);
}
function matchSpecialist(row,f) { if(!f.specialist)return true;const id=clean(row.especialista_id||appData.partners.find(p=>p.id===clean(row.aliado_id||row.partnerId))?.especialista_id||"");return id===f.specialist; }
function matchPartner(row,f) {
  return !f.partner || clean(row.aliado_id || row.partnerId)===f.partner ||
    normalizeText(row.aliado || row.nombre || row.ally)===normalizeText(selectedPartnerName(f.partner));
}
function matchPeriod(row,f,dateField) {
  const period=periodOf(row,dateField);
  if(f.year && !period.startsWith(f.year)) return false;
  if(f.quarter && !period.endsWith(f.quarter)) return false;
  return true;
}
function filteredLocationRows() {
  const f=currentFilters();
  if(!apiReady || !["all","allies"].includes(f.type)) return [];
  return (appData.partnerLocations||[]).filter(row=>
    bool(row.visible_en_mapa) && matchGeo(row,f) && matchPartner(row,f) && matchSpecialist(row,f)
  );
}
function filteredLocationPoints() {
  return filteredLocationRows().map(row=>({
    id:row.id,partnerId:row.aliado_id,ally:row.aliado||"",
    name:row.nombre_punto||row.aliado||"Aliado DICOL",
    dept:row.departamento,muni:row.municipio,
    x:number(row.longitud_X),y:number(row.latitud_Y),status:row.estado_ubicacion
  })).filter(point=>point.x!==null&&point.y!==null&&point.y>=-90&&point.y<=90&&point.x>=-180&&point.x<=180);
}

function filteredSales() {
  const f=currentFilters();
  if(!["all","sales"].includes(f.type)) return [];
  return (appData.salesDetails||[]).filter(r=>matchGeo(r,f)&&matchPartner(r,f)&&matchSpecialist(r,f)&&matchPeriod(r,f,"fecha_venta")&&matchCrop(r,f));
}
function isSmallDemoActivity(row) {
  const type=normalizeText([row.tipo_actividad,row.subtipo_actividad].join(" "));
  return type.includes("DEMO_PEQUENA") || type.includes("DEMOSTRACION PEQUENA");
}
function isLargeDemoActivity(row) {
  const type=normalizeText([row.tipo_actividad,row.subtipo_actividad].join(" "));
  return type.includes("DEMO_GRANDE") || type.includes("DEMOSTRACION GRANDE");
}
function isDemoActivity(row) {
  return isSmallDemoActivity(row)||isLargeDemoActivity(row);
}
function activityQuantity(row) {
  const quantity=number(row?.cantidad);
  return quantity===null?1:Math.max(0,quantity);
}
function validCoordinates(latitude,longitude) {
  const lat=number(latitude),lon=number(longitude);
  return lat!==null&&lon!==null&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180;
}

function isDjiActivity(row) {
  const type=normalizeText([row.tipo_actividad,row.subtipo_actividad].join(" "));
  return type.includes("DJI_ACADEMY") || type.includes("PILOTO_CERTIFICADO") ||
    type.includes("CERTIFICACION DJI") || number(row.pilotos_certificados)>0;
}
function filteredActivities() {
  const f=currentFilters();
  if(["allies","sales"].includes(f.type)) return [];
  return (appData.territorialActivities||[]).filter(row=>{
    if(!matchGeo(row,f)||!matchPartner(row,f)||!matchSpecialist(row,f)||!matchPeriod(row,f,"fecha")||!matchCrop(row,f)) return false;
    if(f.type==="demos") return isDemoActivity(row);
    if(f.type==="demos_pequenas") return isSmallDemoActivity(row);
    if(f.type==="demos_grandes") return isLargeDemoActivity(row);
    if(f.type==="dji") return isDjiActivity(row);
    return true;
  });
}

function addRowCoverage(codes,row) {
  const info=territoryInfo(row);
  if(info.deptCode) codes.add(info.deptCode);
  if(info.muniCode) codes.add(info.muniCode);
}
function getCoverageCodes() {
  const f=currentFilters();
  const codes=new Set();
  if(f.type==="all" || f.type==="allies") {
    // Las sedes son cobertura permanente; al consultar un periodo concreto
    // no se mezclan con ventas o actividades de ese periodo.
    if(f.type==="allies" || (!f.year&&!f.quarter)) {
      filteredLocationRows().forEach(row=>addRowCoverage(codes,row));
    }
  }
  if(f.type==="all" || f.type==="sales") filteredSales().forEach(row=>addRowCoverage(codes,row));
  if(["all","activities","demos","demos_pequenas","demos_grandes","dji"].includes(f.type)) {
    filteredActivities().forEach(row=>addRowCoverage(codes,row));
  }
  return codes;
}
function featureTerritoryCode(feature,level) {
  const p=feature.properties||{};
  return normalizeDivipola(level==="department"
    ?(p.cod_depart||p.codgeo)
    :(p.cod_dane_mpio||p.codgeo));
}
const MAP_PALETTES = {
  coverage:["#e5e7eb","#cbd5e1","#86efac","#22c55e","#15803d"],
  cultivated:["#fff7bc","#fec44f","#fe9929","#ec7014","#cc4c02"],
  harvested:["#eff3ff","#bdd7e7","#6baed6","#3182bd","#08519c"],
  production:["#f2f0f7","#cbc9e2","#9e9ac8","#756bb1","#54278f"],
  frontier:["#f2f0f7","#dadaeb","#bcbddc","#9e9ac8","#6a51a3"],
  pasture:["#edf8e9","#bae4b3","#74c476","#31a354","#006d2c"],
  sales:["#fff1f2","#fda4af","#fb7185","#e11d48","#9f1239"],
  demos:["#ecfeff","#a5f3fc","#22d3ee","#0891b2","#155e75"],
  allies:["#f0fdfa","#99f6e4","#2dd4bf","#0d9488","#115e59"]
};
const MAP_METRIC_LABELS = {
  coverage:"Cobertura del filtro",cultivated:"Área sembrada EVA",harvested:"Área cosechada EVA",
  production:"Producción agrícola EVA",frontier:"Frontera agrícola UPRA",pasture:"Superficie en pastos IDEAM",
  sales:"Valor de ventas DICOL",demos:"Demostraciones DICOL",allies:"Puntos de aliados"
};
function mapMetricValue(feature) {
  const code=featureTerritoryCode(feature,activeTerritoryLevel);
  if(activeMapMetric==="coverage") return apiReady?(activeCoverageCodes.has(code)?1:0):null;
  if(["sales","demos","allies"].includes(activeMapMetric) && !apiReady) return null;
  const metrics=territoryMetricsFromLayer({feature},activeTerritoryLevel);
  if(activeMapMetric==="cultivated") return metrics.cultivatedHa;
  if(activeMapMetric==="harvested") return metrics.harvestedHa;
  if(activeMapMetric==="production") return metrics.productionT;
  if(activeMapMetric==="frontier") return metrics.frontierHa;
  if(activeMapMetric==="pasture") return metrics.pastureHa;
  if(activeMapMetric==="crop") return (metrics.crops||[]).find(c=>normalizeText(c.name)===normalizeText($("#mapCrop")?.value||""))?.areaSown ?? null;
  const f=currentFilters();
  const rows=activeMapMetric==="sales"?getChartSalesRows():activeMapMetric==="demos"?getChartActivityRows().filter(isDemoActivity):filteredLocationRows().filter(row=>validCoordinates(row.latitud_Y,row.longitud_X));
  return rows.reduce((sum,row)=>{
    const info=territoryInfo(row),rowCode=activeTerritoryLevel==="department"?info.deptCode:info.muniCode;
    if(rowCode!==code) return sum;
    if(activeMapMetric==="sales") {
      const total=number(row.valor_total_cop);
      const unit=number(row.valor_unitario_cop);
      return sum+(total!==null?total:(unit!==null?unit*(number(row.cantidad)||0):0));
    }
    if(activeMapMetric==="demos") return sum+activityQuantity(row);
    return sum+1;
  },0);
}
function prepareMapColorScale(features) {
  const values=new Map();
  features.forEach(feature=>{
    const value=mapMetricValue(feature);
    if(value!==null&&value!==undefined&&Number.isFinite(Number(value))) values.set(featureTerritoryCode(feature,activeTerritoryLevel),Number(value));
  });
  activeMapValues=values;
  const positive=[...values.values()].filter(v=>v>0).sort((a,b)=>a-b);
  activeMapScale={min:positive[0]??0,max:positive[positive.length-1]??0};
}
function mapColorForValue(value) {
  const palette=MAP_PALETTES[activeMapMetric]||MAP_PALETTES.coverage;
  if(value===null||value===undefined||!Number.isFinite(Number(value))) return "#27313a";
  if(Number(value)<=0) return palette[0];
  if(activeMapMetric==="coverage") return palette[4];
  const min=activeMapScale.min,max=activeMapScale.max;
  const ratio=max>min?(Number(value)-min)/(max-min):1;
  return palette[Math.max(0,Math.min(4,Math.floor(ratio*4.999)))];
}
function renderMapLegend() {
  const target=$("#mapLegendContent");
  if(!target) return;
  const label=MAP_METRIC_LABELS[activeMapMetric]||"Indicador";
  const palette=MAP_PALETTES[activeMapMetric]||MAP_PALETTES.coverage;
  const values=[...activeMapValues.values()].filter(v=>v>0);
  const min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):0;
  const fmt=value=>activeMapMetric==="sales"?"$"+formatTerritoryNumber(value/1000000,1)+" M":formatTerritoryNumber(value,activeMapMetric==="production"?0:1);
  if(activeMapMetric==="coverage") {
    const status=apiReady
      ?'<div class="map-legend-range"><span>Sin registros</span><span>Con registros</span><span>Sin dato</span></div>'
      :'<div class="map-legend-range"><span>Conecta Google Sheets para consultar la cobertura comercial DICOL.</span></div>';
    target.innerHTML="<strong>"+escapeHtml(label)+"</strong><div class=\"map-legend-ramp\"><i style=\"background:"+palette[0]+"\"></i><i style=\"background:"+palette[4]+"\"></i><i class=\"map-no-data\"></i></div>"+status;
    return;
  }
  target.innerHTML='<strong>'+escapeHtml(label)+'</strong><div class="map-legend-ramp">'+palette.map(color=>'<i style="background:'+color+'"></i>').join("")+'<i class="map-no-data"></i></div><div class="map-legend-range"><span>'+escapeHtml(fmt(min))+'</span><span>'+escapeHtml(fmt(max))+'</span><span>Sin dato</span></div>';
}
function territoryStyle(feature) {
  const code=featureTerritoryCode(feature,activeTerritoryLevel);
  const value=activeMapValues.has(code)?activeMapValues.get(code):null;
  const f=currentFilters();
  const selected=f.muni?code===f.muni:!!f.dept&&activeTerritoryLevel==="department"&&code===f.dept;
  const color=mapColorForValue(value);
  return {
    color:selected?"#ffffff":"#64748b",
    weight:selected?2.8:1.05,
    opacity:1,
    fillColor:color,
    fillOpacity:value===null?0.38:(value>0?0.78:0.28),
    lineJoin:"round"
  };
}

function fillDepartmentSelect(select, includeAll=false) {
  const value=select.value;
  select.innerHTML=(includeAll?'<option value="">Todos los departamentos</option>':'<option value="">Selecciona departamento</option>')+
    departments.map(d=>'<option value="'+escapeHtml(d.code)+'">'+escapeHtml(d.name)+'</option>').join("");
  select.value=value;
}
function fillMunicipalitySelect(select,deptCode,includeAll=false) {
  const value=select.value;
  const list=deptCode?municipalities.filter(m=>m.dept===deptCode):[];
  select.disabled=!deptCode;
  const placeholder=deptCode
    ?(includeAll?"Todos los municipios":"Selecciona municipio")
    :"Selecciona primero un departamento";
  select.innerHTML='<option value="">'+placeholder+'</option>'+
    list.map(m=>'<option value="'+escapeHtml(m.code)+'">'+escapeHtml(m.muni)+'</option>').join("");
  select.value=list.some(m=>m.code===value)?value:"";
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

async function fetchJson(url) {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),30000);
  try {
    const response=await fetch(url,{mode:"cors",credentials:"omit",signal:controller.signal});
    if(!response.ok) throw new Error("El servicio geográfico respondió "+response.status+".");
    let data;
    try { data=await response.json(); }
    catch(_) { throw new Error("El servicio geográfico no devolvió JSON válido."); }
    if(!data || typeof data!=="object") throw new Error("La respuesta geográfica está vacía o tiene un formato inesperado.");
    if(data.error) throw new Error(data.error.message||"El servicio geográfico no pudo completar la consulta.");
    return data;
  } catch(error) {
    if(error.name==="AbortError") throw new Error("La consulta geográfica superó el tiempo límite de 30 segundos.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
async function loadUPRACatalogs() {
  const deptParams=new URLSearchParams({where:"1=1",outFields:"cod_depart,nombre",returnGeometry:"false",orderByFields:"nombre",f:"json"});
  const muniParams=new URLSearchParams({where:"1=1",outFields:"cod_dane_mpio,municipio,cod_depart",returnGeometry:"false",orderByFields:"municipio",f:"json"});
  const [deptData,muniData]=await Promise.all([
    fetchJson(DEPT_LAYER+"/query?"+deptParams.toString()),
    fetchJson(MUNI_LAYER+"/query?"+muniParams.toString())
  ]);
  departments=(deptData.features||[]).map(f=>({code:String(f.attributes.cod_depart).padStart(2,"0"),name:f.attributes.nombre})).sort((a,b)=>a.name.localeCompare(b.name));
  municipalities=(muniData.features||[]).map(f=>({
    code:String(f.attributes.cod_dane_mpio).padStart(5,"0"),
    dept:String(f.attributes.cod_depart).padStart(2,"0"),
    muni:f.attributes.municipio
  })).sort((a,b)=>a.muni.localeCompare(b.muni));
  fillDepartmentSelect($("#filterDepartment"),true);
  fillMunicipalitySelect($("#filterMunicipality"),"",true);
  document.querySelectorAll(".department-options").forEach(s=>fillDepartmentSelect(s,false));
}
async function loadScripts() {
  const loadOne=src=>new Promise((resolve,reject)=>{
    const tag=document.createElement("script");tag.src=src;tag.onload=()=>resolve();
    tag.onerror=()=>{tag.remove();reject(new Error("No se pudo cargar "+src));};
    document.head.appendChild(tag);
  });
  const loadWithFallback=async urls=>{
    let lastError;
    for(const url of urls){try{await loadOne(url);return;}catch(error){lastError=error;}}
    throw lastError||new Error("No fue posible cargar una dependencia del mapa.");
  };
  await loadWithFallback(["https://unpkg.com/leaflet@1.9.4/dist/leaflet.js","https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"]);
  await loadWithFallback(["https://unpkg.com/esri-leaflet@3.0.15/dist/esri-leaflet.js","https://cdn.jsdelivr.net/npm/esri-leaflet@3.0.15/dist/esri-leaflet.js"]);
}
async function queryTerritory() {
  const f=currentFilters();
  let layer,where,outFields,level;
  if(!f.dept) {
    layer=DEPT_LAYER; where="1=1"; outFields="cod_depart,nombre"; level="department";
  } else {
    layer=MUNI_LAYER;
    where="cod_depart='"+f.dept+"'";
    outFields="cod_dane_mpio,municipio,nombre,cod_depart,codgeo";
    level="municipality";
    if(f.muni) where="cod_dane_mpio='"+f.muni+"'";
  }
  const params=new URLSearchParams({
    where,
    outFields,
    returnGeometry:"true",
    outSR:"4326",
    returnExceededLimitFeatures:"true",
    f:"json"
  });
  const data=await fetchJson(layer+"/query?"+params.toString());
  return {features:data.features||[],level};
}
function territoryNameForFilters() {
  const f=currentFilters();
  if(f.muni) return selectedMunicipalityName(f.muni)+", "+selectedDepartmentName(f.dept);
  if(f.dept) return selectedDepartmentName(f.dept);
  return "Colombia";
}
function updateSummary() {
  const f=currentFilters(),mode=$("#mapDetailLevel")?.value||"auto";
  $("#territoryName").textContent=territoryNameForFilters();
  $("#territoryScope").textContent=f.muni?"1 municipio":f.dept?municipalities.filter(m=>m.dept===f.dept).length+" municipios":departments.length+" departamentos";
  $("#territoryScopeDetail").textContent=f.muni?"Las cifras disponibles corresponden al municipio seleccionado.":f.dept?"El mapa muestra los municipios del departamento seleccionado.":"El mapa muestra los departamentos de Colombia.";
  if(mode==="auto"){
    $("#territoryHint").textContent=f.muni?"Vista delimitada del municipio seleccionado.":f.dept?"Municipios del departamento seleccionado. Los polígonos resaltan los registros del filtro activo.":"Selecciona un departamento para explorar sus municipios. Los polígonos resaltan los registros del filtro activo.";
    $("#mapLevelTag").textContent=f.muni?"Vista municipal · 1 polígono":f.dept?"Vista municipal · "+$("#territoryScope").textContent:"Vista nacional · "+departments.length+" departamentos";
  }else{
    $("#territoryHint").textContent=!f.muni?"Selecciona un municipio para consultar el detalle rural.":mode==="vereda"&&f.dept==="76"?"Consultando veredas disponibles para el municipio seleccionado.":mode==="corregimiento"&&f.muni==="76001"?"Consultando corregimientos de Santiago de Cali.":"No hay una capa rural disponible para esta selección; se conserva la cartografía administrativa.";
    $("#mapLevelTag").textContent="Detalle rural · "+(mode==="vereda"?"veredas":"corregimientos");
  }
  const allies=filteredLocationPoints().length,sales=filteredSales().length,activities=filteredActivities().length;
  $("#kpiAllies").textContent=apiReady?String(allies):"—";$("#kpiSalesPending").textContent=apiReady?String(sales):"—";
  $("#kpiActivitiesPending").textContent=apiReady?String(activities):"—";$("#kpiMapPoints").textContent=apiReady?String(allies+sales+activities):"—";
  if(apiReady){
    const pendingSales=(appData.salesDetails||[]).filter(r=>!clean(r.departamento)||!clean(r.municipio)||!clean(r.codigo_divipola)).length;
    const pendingActivities=(appData.territorialActivities||[]).filter(r=>!clean(r.departamento)||!clean(r.municipio)||!clean(r.codigo_divipola)||!clean(r.fecha)).length;
    $("#pendingDetail").textContent="Pendientes de ubicación: "+pendingSales+" ventas y "+pendingActivities+" actividades. No se asignan registros sin código territorial verificado.";
  }else $("#pendingDetail").textContent="Google Sheets no está conectado. No se muestran ubicaciones comerciales de respaldo ni cifras DICOL simuladas.";
}

function pointInRing(point,ring) {
  const x=point.lng,y=point.lat; let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];
    if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi+Number.EPSILON)+xi)) inside=!inside;
  }
  return inside;
}
function pointInGeometry(point,geometry) {
  if(!geometry) return false;
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.type==='MultiPolygon'?geometry.coordinates:[];
  return polygons.some(poly=>poly.length&&pointInRing(point,poly[0])&&!poly.slice(1).some(hole=>pointInRing(point,hole)));
}
function territoryLabelAnchor(layer) {
  const bounds=layer.getBounds(); if(!bounds.isValid()) return null;
  const sw=bounds.getSouthWest(),ne=bounds.getNorthEast(),candidates=[];
  for(let yi=1;yi<=7;yi++) for(let xi=1;xi<=7;xi++) {
    const p=L.latLng(sw.lat+(ne.lat-sw.lat)*yi/8,sw.lng+(ne.lng-sw.lng)*xi/8);
    if(pointInGeometry(p,layer.feature.geometry)) candidates.push(p);
  }
  if(!candidates.length) return null;
  const center=bounds.getCenter(); candidates.sort((a,b)=>map.distance(b,center)-map.distance(a,center));
  return candidates[0];
}
function drawTerritoryLabels() {
  if(!map||!territoryLayer) return;
  territoryLayer.eachLayer(layer=>{if(layer.getTooltip()) layer.unbindTooltip();});
  const zoom=map.getZoom(),level=activeTerritoryLevel;
  if((level==='department'&&zoom<4.5)||(level==='municipality'&&zoom<6.5)) return;
  const markerPixels=filteredLocationPoints().map(p=>map.latLngToLayerPoint([Number(p.y),Number(p.x)])),accepted=[];
  territoryLayer.eachLayer(layer=>{
    const b=layer.getBounds(),nw=map.latLngToLayerPoint(b.getNorthWest()),se=map.latLngToLayerPoint(b.getSouthEast());
    const w=Math.abs(se.x-nw.x),h=Math.abs(se.y-nw.y); if(w<42||h<22) return;
    const anchor=territoryLabelAnchor(layer); if(!anchor) return;
    const pixel=map.latLngToLayerPoint(anchor);
    if(markerPixels.some(p=>p.distanceTo(pixel)<38)||accepted.some(p=>p.distanceTo(pixel)<58)) return;
    accepted.push(pixel);
    const props=layer.feature.properties||{},name=level==='department'?(props.nombre||'Departamento'):(props.municipio||props.nombre||'Municipio');
    const size=level==='department'?(w<85?9:11):(w<75?8:10);
    layer.bindTooltip(name,{permanent:true,direction:'center',className:'territory-label',opacity:1,interactive:false}).openTooltip(anchor);
    const tip=layer.getTooltip(); if(tip&&tip.getElement()) tip.getElement().style.setProperty('--territory-label-size',size+'px');
  });
}

function formatTerritoryNumber(value, decimals=0) {
  if(value===null || value===undefined || !Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("es-CO",{maximumFractionDigits:decimals,minimumFractionDigits:0}).format(Number(value));
}
function formatTerritoryArea(value) {
  return value===null || value===undefined ? "—" : formatTerritoryNumber(value)+" ha";
}
function sphericalRingAreaHa(ring) {
  if(!Array.isArray(ring)||ring.length<4) return 0;
  const radius=6371008.8;
  let total=0;
  for(let i=0;i<ring.length;i++) {
    const current=ring[i],next=ring[(i+1)%ring.length];
    const lon1=Number(current[0])*Math.PI/180,lat1=Number(current[1])*Math.PI/180;
    const lon2=Number(next[0])*Math.PI/180,lat2=Number(next[1])*Math.PI/180;
    total+=(lon2-lon1)*(2+Math.sin(lat1)+Math.sin(lat2));
  }
  return Math.abs(total*radius*radius/2)/10000;
}
function geoJSONAreaHa(geometry) {
  if(!geometry) return null;
  const polygons=geometry.type==="Polygon"?[geometry.coordinates]:
    geometry.type==="MultiPolygon"?geometry.coordinates:[];
  if(!polygons.length) return null;
  let total=0;
  polygons.forEach(poly=>{
    if(!poly.length) return;
    total+=sphericalRingAreaHa(poly[0]);
    poly.slice(1).forEach(hole=>{total-=sphericalRingAreaHa(hole);});
  });
  return Math.max(0,total);
}
function cropSummary(rows) {
  const byCrop=new Map();
  (rows||[]).forEach(row=>{
    const name=clean(row.cultivo);
    if(!name) return;
    if(!byCrop.has(name)) byCrop.set(name,{name,areaSown:0,areaHarvested:0,production:0});
    const item=byCrop.get(name);
    item.areaSown+=number(row.area_sembrada)??0;
    item.areaHarvested+=number(row.area_cosechada)??0;
    item.production+=number(row.produccion)??0;
  });
  return [...byCrop.values()].map(item=>({...item,yieldTPerHa:item.areaHarvested>0?item.production/item.areaHarvested:null})).sort((a,b)=>b.areaSown-a.areaSown);
}
function groupEVAByCode(rows,codeField) {
  const grouped=new Map();
  (rows||[]).forEach(row=>{
    const code=normalizeDivipola(row[codeField]);
    if(!code) return;
    if(!grouped.has(code)) grouped.set(code,[]);
    grouped.get(code).push(row);
  });
  const result=new Map();
  grouped.forEach((items,code)=>result.set(code,cropSummary(items)));
  return result;
}
async function fetchEVAQuery(query) {
  const params=new URLSearchParams(query);
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),30000);
  try {
    const response=await fetch(EVA_AGRICULTURE_API+"?"+params.toString(),{mode:"cors",credentials:"omit",signal:controller.signal});
    if(!response.ok) throw new Error("Base EVA respondió "+response.status);
    let data;
    try { data=await response.json(); }
    catch(_) { throw new Error("La base EVA no devolvió JSON válido."); }
    if(!Array.isArray(data)) throw new Error(data.message||"La base EVA no devolvió registros válidos.");
    return data;
  } catch(error) {
    if(error.name==="AbortError") throw new Error("La consulta EVA superó el tiempo límite de 30 segundos.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
async function loadEVADepartmentSummary() {
  const query={
    "$select":"c_digo_dane_departamento,departamento,cultivo,sum(rea_sembrada) as area_sembrada,sum(rea_cosechada) as area_cosechada,sum(producci_n) as produccion",
    "$where":"a_o="+EVA_REFERENCE_YEAR,
    "$group":"c_digo_dane_departamento,departamento,cultivo",
    "$limit":"50000"
  };
  const rows=await fetchEVAQuery(query);
  territorialStats.evaByDepartment=groupEVAByCode(rows,"c_digo_dane_departamento");
}
async function loadEVAMunicipalitySummary(departmentCode) {
  const code=normalizeDivipola(departmentCode);
  if(!code) return;
  if(evaDepartmentLoads.has(code)) return evaDepartmentLoads.get(code);
  const request=(async()=>{
    const query={
      "$select":"c_digo_dane_municipio,municipio,cultivo,sum(rea_sembrada) as area_sembrada,sum(rea_cosechada) as area_cosechada,sum(producci_n) as produccion",
      "$where":"a_o="+EVA_REFERENCE_YEAR+" AND c_digo_dane_departamento='"+code+"'",
      "$group":"c_digo_dane_municipio,municipio,cultivo",
      "$limit":"50000"
    };
    const rows=await fetchEVAQuery(query);
    evaMunicipalityByDepartment.set(code,groupEVAByCode(rows,"c_digo_dane_municipio"));
  })();
  evaDepartmentLoads.set(code,request);
  try { await request; }
  catch(error) { evaDepartmentLoads.delete(code); throw error; }
}
function accumulateAreaMap(target,code,value,field) {
  if(!code || value===null || value===undefined) return;
  if(!target.has(code)) target.set(code,{});
  const item=target.get(code);
  item[field]=(item[field]||0)+Number(value);
}
async function loadFrontierTerritorialStats() {
  const params=new URLSearchParams({
    where:"1=1",
    outStatistics:JSON.stringify([{statisticType:"sum",onStatisticField:"area_ha",outStatisticFieldName:"area_ha_total"}]),
    groupByFieldsForStatistics:"cod_dane_mpio,municipio,cod_depart,departamen",
    returnGeometry:"false",
    resultRecordCount:"5000",
    f:"json"
  });
  const data=await fetchJson(FRONTIER_LAYER+"/query?"+params.toString());
  (data.features||[]).forEach(feature=>{
    const a=feature.attributes||{};
    const muni=normalizeDivipola(a.cod_dane_mpio);
    const dept=normalizeDivipola(a.cod_depart);
    const value=number(a.area_ha_total??a.sum_area_ha??a.area_ha);
    if(value===null) return;
    accumulateAreaMap(territorialStats.frontierByMunicipality,muni,value,"areaHa");
    accumulateAreaMap(territorialStats.frontierByDepartment,dept,value,"areaHa");
  });
}
async function loadIDEAMPastureStats() {
  const params=new URLSearchParams({
    where:"codigo IN (231,232,233,242,243,244)",
    outStatistics:JSON.stringify([{statisticType:"sum",onStatisticField:"area_ha",outStatisticFieldName:"area_ha_total"}]),
    groupByFieldsForStatistics:"cod_dane_mpio,nom_mpio,cod_dane_dpto,nom_dpto,codigo",
    returnGeometry:"false",
    resultRecordCount:"20000",
    f:"json"
  });
  const data=await fetchJson(IDEAM_COVERAGE_LAYER+"/query?"+params.toString());
  (data.features||[]).forEach(feature=>{
    const a=feature.attributes||{};
    const muni=normalizeDivipola(a.cod_dane_mpio);
    const dept=normalizeDivipola(a.cod_dane_dpto);
    const category=Number(a.codigo);
    const value=number(a.area_ha_total??a.sum_area_ha??a.area_ha);
    if(value===null) return;
    const field=[231,232,233].includes(category)?"pastureHa":"pastureMosaicHa";
    accumulateAreaMap(territorialStats.pastureByMunicipality,muni,value,field);
    accumulateAreaMap(territorialStats.pastureByDepartment,dept,value,field);
    if(category===231) {
      accumulateAreaMap(territorialStats.pastureByMunicipality,muni,value,"cleanPastureHa");
      accumulateAreaMap(territorialStats.pastureByDepartment,dept,value,"cleanPastureHa");
    } else if(category===232) {
      accumulateAreaMap(territorialStats.pastureByMunicipality,muni,value,"treePastureHa");
      accumulateAreaMap(territorialStats.pastureByDepartment,dept,value,"treePastureHa");
    } else if(category===233) {
      accumulateAreaMap(territorialStats.pastureByMunicipality,muni,value,"weedyPastureHa");
      accumulateAreaMap(territorialStats.pastureByDepartment,dept,value,"weedyPastureHa");
    }
  });
}
async function loadTerritorialBaseStats() {
  const jobs=[
    ["EVA agrícola",loadEVADepartmentSummary],
    ["Frontera agrícola UPRA",loadFrontierTerritorialStats],
    ["Cobertura IDEAM",loadIDEAMPastureStats]
  ];
  const results=await Promise.allSettled(jobs.map(item=>item[1]()));
  territorialStats.errors=[];
  results.forEach((result,index)=>{
    if(result.status==="rejected") territorialStats.errors.push(jobs[index][0]+": "+result.reason.message);
  });
  territorialStats.loaded=true;
  updateTerritoryAnalytics();
  refreshMapTheme();
}
function sumCropLists(cropLists) {
  const combined=new Map();
  (cropLists||[]).forEach(list=>(list||[]).forEach(crop=>{
    if(!combined.has(crop.name)) combined.set(crop.name,{name:crop.name,areaSown:0,areaHarvested:0,production:0});
    const item=combined.get(crop.name);
    item.areaSown+=crop.areaSown||0;
    item.areaHarvested+=crop.areaHarvested||0;
    item.production+=crop.production||0;
  }));
  return [...combined.values()].map(item=>({...item,yieldTPerHa:item.areaHarvested>0?item.production/item.areaHarvested:null})).sort((a,b)=>b.areaSown-a.areaSown);
}
function territoryMetricsFromLayer(layer,level) {
  const feature=layer.feature||{},properties=feature.properties||{};
  const code=featureTerritoryCode(feature,level);
  const deptCode=level==="department"?code:normalizeDivipola(properties.cod_depart);
  const areaMap=level==="department"?territorialStats.frontierByDepartment:territorialStats.frontierByMunicipality;
  const pastureMap=level==="department"?territorialStats.pastureByDepartment:territorialStats.pastureByMunicipality;
  const evaMap=level==="department"?territorialStats.evaByDepartment:(evaMunicipalityByDepartment.get(deptCode)||new Map());
  const frontier=areaMap.get(code)||{};
  const pasture=pastureMap.get(code)||{};
  const allCrops=evaMap.get(code)||[];
  const selectedCrop=currentFilters().crop;
  const crops=selectedCrop?allCrops.filter(c=>normalizeText(c.name)===normalizeText(selectedCrop)):allCrops;
  return {
    code,deptCode,
    areaTotalHa:number(properties.areaha)??geoJSONAreaHa(feature.geometry),
    frontierHa:number(frontier.areaHa),
    cultivatedHa:evaMap.has(code)?crops.reduce((sum,c)=>sum+(c.areaSown||0),0):null,
    harvestedHa:evaMap.has(code)?crops.reduce((sum,c)=>sum+(c.areaHarvested||0),0):null,
    productionT:evaMap.has(code)?crops.reduce((sum,c)=>sum+(c.production||0),0):null,
    pastureHa:number(pasture.pastureHa),
    pastureMosaicHa:number(pasture.pastureMosaicHa),
    cleanPastureHa:number(pasture.cleanPastureHa),
    treePastureHa:number(pasture.treePastureHa),
    weedyPastureHa:number(pasture.weedyPastureHa),
    crops
  };
}
function aggregateTerritoryMetrics(records) {
  const sumField=field=>{
    const values=records.map(item=>item[field]).filter(value=>value!==null&&value!==undefined&&Number.isFinite(Number(value)));
    return values.length?values.reduce((sum,value)=>sum+Number(value),0):null;
  };
  return {
    areaTotalHa:sumField("areaTotalHa"),
    frontierHa:sumField("frontierHa"),
    cultivatedHa:sumField("cultivatedHa"),
    harvestedHa:sumField("harvestedHa"),
    productionT:sumField("productionT"),
    pastureHa:sumField("pastureHa"),
    pastureMosaicHa:sumField("pastureMosaicHa"),
    cleanPastureHa:sumField("cleanPastureHa"),
    treePastureHa:sumField("treePastureHa"),
    weedyPastureHa:sumField("weedyPastureHa"),
    crops:sumCropLists(records.map(item=>item.crops))
  };
}
function currentTerritoryMetrics() {
  const f=currentFilters(),records=[];
  if(!territoryLayer) return null;
  territoryLayer.eachLayer(layer=>{
    const properties=layer.feature?.properties||{};
    if(f.muni && featureTerritoryCode(layer.feature,activeTerritoryLevel)!==f.muni) return;
    if(f.dept) {
      const deptCode=activeTerritoryLevel==="department"
        ?featureTerritoryCode(layer.feature,activeTerritoryLevel)
        :normalizeDivipola(properties.cod_depart);
      if(deptCode!==f.dept) return;
    }
    records.push(territoryMetricsFromLayer(layer,activeTerritoryLevel));
  });
  return records.length?aggregateTerritoryMetrics(records):null;
}
function renderCropList(crops,limit=10) {
  if(!crops||!crops.length) return '<p class="territory-empty">No hay registros EVA disponibles para esta selección.</p>';
  return '<ol class="territory-crop-list">'+crops.slice(0,limit).map(crop=>
    '<li><span>'+escapeHtml(crop.name)+'</span><strong>'+formatTerritoryNumber(crop.areaSown)+' ha</strong><small>Cosechada: '+formatTerritoryNumber(crop.areaHarvested)+' ha · Producción: '+formatTerritoryNumber(crop.production)+' t · Rendimiento: '+(crop.yieldTPerHa===null?'—':formatTerritoryNumber(crop.yieldTPerHa,2)+' t/ha')+'</small></li>'
  ).join("")+'</ol>';
}

function visibleTerritoryRecords() {
  const f=currentFilters(),records=[];
  if(!territoryLayer) return records;
  territoryLayer.eachLayer(layer=>{
    const props=layer.feature?.properties||{};
    const code=featureTerritoryCode(layer.feature,activeTerritoryLevel);
    const deptCode=activeTerritoryLevel==="department"?code:normalizeDivipola(props.cod_depart);
    if(f.dept && deptCode!==f.dept) return;
    if(f.muni && code!==f.muni) return;
    const metrics=territoryMetricsFromLayer(layer,activeTerritoryLevel);
    const name=activeTerritoryLevel==="department"
      ?(props.nombre||selectedDepartmentName(code)||"Departamento")
      :(props.municipio||props.nombre||selectedMunicipalityName(code)||"Municipio");
    records.push({...metrics,name});
  });
  return records;
}
function renderHorizontalChart(targetId,items,unit="ha",emptyText="No hay datos disponibles para graficar.") {
  const target=$("#"+targetId);
  if(!target) return;
  const valid=(items||[]).filter(item=>item.value!==null&&item.value!==undefined&&Number.isFinite(Number(item.value))&&Number(item.value)>=0);
  if(!valid.length) {
    target.innerHTML='<p class="territory-empty">'+escapeHtml(emptyText)+'</p>';
    return;
  }
  const ordered=valid.slice().sort((a,b)=>Number(b.value)-Number(a.value)).slice(0,10);
  const max=Math.max(...ordered.map(item=>Number(item.value)),1);
  target.innerHTML=ordered.map(item=>{
    const width=Math.max(0,Math.min(100,Number(item.value)/max*100));
    return '<div class="dicol-chart-row">'+
      '<div class="dicol-chart-row-head"><span>'+escapeHtml(item.label)+'</span><strong>'+escapeHtml(item.display??(formatTerritoryNumber(item.value)+' '+unit))+'</strong></div>'+
      '<div class="dicol-chart-track"><i style="width:'+width.toFixed(2)+'%"></i></div>'+
      (item.detail?'<small>'+escapeHtml(item.detail)+'</small>':"")+
    '</div>';
  }).join("");
}
function renderDualBarChart(targetId,items) {
  const target=$("#"+targetId);
  if(!target) return;
  const valid=(items||[]).filter(item=>(item.demos||0)+(item.pilots||0)>0);
  if(!valid.length) {
    target.innerHTML='<p class="territory-empty">No hay demostraciones o certificaciones registradas para los filtros actuales.</p>';
    return;
  }
  const max=Math.max(1,...valid.flatMap(item=>[item.demos||0,item.pilots||0]));
  const rows=valid.slice().sort((a,b)=>(b.demos||0)-(a.demos||0)).slice(0,8);
  target.innerHTML='<div class="dicol-chart-legend"><span><i class="legend-demo"></i> Demostraciones</span><span><i class="legend-pilot"></i> Pilotos certificados</span></div>'+
    rows.map(item=>{
      const demoWidth=Math.max(0,Math.min(100,(item.demos||0)/max*100));
      const pilotWidth=Math.max(0,Math.min(100,(item.pilots||0)/max*100));
      return '<div class="dicol-dual-row"><strong>'+escapeHtml(item.label)+'</strong>'+
        '<div class="dicol-dual-line"><span>Demos · '+formatTerritoryNumber(item.demos||0)+'</span><div class="dicol-chart-track"><i class="demo-bar" style="width:'+demoWidth.toFixed(2)+'%"></i></div></div>'+
        '<div class="dicol-dual-line"><span>Pilotos · '+formatTerritoryNumber(item.pilots||0)+'</span><div class="dicol-chart-track"><i class="pilot-bar" style="width:'+pilotWidth.toFixed(2)+'%"></i></div></div>'+
      '</div>';
    }).join("");
}
function getChartSalesRows() { return filteredSales(); }
function getChartActivityRows() { return filteredActivities(); }
function chartSalesByPartner() {
  const grouped=new Map();
  getChartSalesRows().forEach(row=>{
    const id=clean(row.aliado_id)||clean(row.nombre_aliado_origen)||clean(row.aliado)||"Sin aliado identificado";
    if(!grouped.has(id)) grouped.set(id,{label:selectedPartnerName(id)||clean(row.nombre_aliado_origen)||clean(row.aliado)||id,value:0,units:0,records:0});
    const item=grouped.get(id);
    const qty=number(row.cantidad)||0;
    let amount=number(row.valor_total_cop);
    if(amount===null) {
      const unit=number(row.valor_unitario_cop);
      amount=unit===null?null:unit*qty;
    }
    if(amount!==null) item.value+=amount;
    item.units+=qty;item.records+=1;
  });
  return [...grouped.values()].map(item=>({
    label:item.label,value:item.value,
    display:item.value>0?"$"+formatTerritoryNumber(item.value/1000000,1)+" M":"Sin valor registrado",
    detail:formatTerritoryNumber(item.units)+" equipos · "+formatTerritoryNumber(item.records)+" registros"
  })).filter(item=>item.value>0);
}
function chartActivitiesByPartner() {
  const grouped=new Map();
  getChartActivityRows().forEach(row=>{
    const id=clean(row.aliado_id)||clean(row.aliado)||"Sin aliado identificado";
    if(!grouped.has(id)) grouped.set(id,{label:selectedPartnerName(id)||clean(row.aliado)||id,demos:0,pilots:0});
    const item=grouped.get(id);
    if(isDemoActivity(row)) item.demos+=activityQuantity(row);
    const certified=number(row.pilotos_certificados);
    if(certified!==null) item.pilots+=certified;
    else if(normalizeText(row.tipo_actividad).includes("PILOTO_CERTIFICADO")) item.pilots+=number(row.cantidad)||1;
  });
  return [...grouped.values()];
}
function renderTerritoryCharts(metrics) {
  if(!metrics) {
    ["territoryCompareChart","cropAreaChart","cropProductionChart","landUseChart","partnerRevenueChart","allyActivityChart"].forEach(id=>renderHorizontalChart(id,[]));
    return;
  }
  const f=currentFilters(),territories=visibleTerritoryRecords();
  const compareTitle=$("#territoryCompareTitle"),compareNote=$("#territoryCompareNote");
  let compareItems=[];
  if(f.muni) {
    if(compareTitle) compareTitle.textContent="Superficies del municipio seleccionado";
    if(compareNote) compareNote.textContent="Porcentaje de referencia respecto al área total. Los indicadores pueden superponerse y no se suman entre sí.";
    const total=metrics.areaTotalHa||0;
    compareItems=[
      {label:"Frontera agrícola",value:total>0&&metrics.frontierHa!==null?metrics.frontierHa/total*100:null,display:metrics.frontierHa===null?"Sin dato":formatTerritoryNumber(metrics.frontierHa/Math.max(total,1)*100,1)+" %"},
      {label:"Área sembrada EVA",value:total>0&&metrics.cultivatedHa!==null?metrics.cultivatedHa/total*100:null,display:metrics.cultivatedHa===null?"Sin dato":formatTerritoryNumber(metrics.cultivatedHa/Math.max(total,1)*100,1)+" %"},
      {label:"Pastos IDEAM",value:total>0&&metrics.pastureHa!==null?metrics.pastureHa/total*100:null,display:metrics.pastureHa===null?"Sin dato":formatTerritoryNumber(metrics.pastureHa/Math.max(total,1)*100,1)+" %"}
    ];
  } else {
    if(compareTitle) compareTitle.textContent=f.dept?"Área cultivada por municipio":"Área cultivada por departamento";
    if(compareNote) compareNote.textContent="Comparación de superficie reportada por EVA para los territorios visibles.";
    compareItems=territories.map(item=>({label:item.name,value:item.cultivatedHa,display:formatTerritoryArea(item.cultivatedHa),detail:"Frontera agrícola: "+formatTerritoryArea(item.frontierHa)}));
  }
  renderHorizontalChart("territoryCompareChart",compareItems,"%", "UPRA/EVA aún no tiene cifras suficientes para esta comparación.");
  const cropArea=metrics.crops.map(crop=>({
    label:crop.name,value:crop.areaSown,display:formatTerritoryArea(crop.areaSown),
    detail:"Cosechada: "+formatTerritoryArea(crop.areaHarvested)+" · Producción: "+formatTerritoryNumber(crop.production)+" t"
  }));
  renderHorizontalChart("cropAreaChart",cropArea,"ha","No hay cultivos registrados para esta selección.");
  const cropProduction=metrics.crops.map(crop=>({
    label:crop.name,value:crop.production,display:formatTerritoryNumber(crop.production)+" t",
    detail:"Área sembrada: "+formatTerritoryArea(crop.areaSown)+" · Rendimiento: "+(crop.yieldTPerHa===null?"—":formatTerritoryNumber(crop.yieldTPerHa,2)+" t/ha")
  }));
  renderHorizontalChart("cropProductionChart",cropProduction,"t","No hay datos de producción disponibles para esta selección.");
  const pastureItems=[
    {label:"Pastos limpios",value:metrics.cleanPastureHa,display:formatTerritoryArea(metrics.cleanPastureHa)},
    {label:"Pastos arbolados",value:metrics.treePastureHa,display:formatTerritoryArea(metrics.treePastureHa)},
    {label:"Pastos enmalezados",value:metrics.weedyPastureHa,display:formatTerritoryArea(metrics.weedyPastureHa)},
    {label:"Mosaicos con pastos y cultivos",value:metrics.pastureMosaicHa,display:formatTerritoryArea(metrics.pastureMosaicHa)}
  ];
  renderHorizontalChart("landUseChart",pastureItems,"ha","La capa de coberturas no devolvió superficies de pastos.");
  const revenue=chartSalesByPartner();
  renderHorizontalChart("partnerRevenueChart",revenue,"COP","Conecta Google Sheets o selecciona un periodo con ventas registradas.");
  renderDualBarChart("allyActivityChart",chartActivitiesByPartner());
}

function renderTerritoryAnalytics() {
  const panel=$("#territoryAnalytics");
  if(!panel) return;
  const f=currentFilters(),metrics=currentTerritoryMetrics();
  if(!metrics) {
    $("#statTotalArea").textContent="—";
    $("#statFrontierArea").textContent="—";
    $("#statCultivatedArea").textContent="—";
    $("#statPastureArea").textContent="—";
    $("#statPastureMosaic").textContent="—";
    $("#statPastureBreakdown").textContent="Pastos limpios · arbolados · enmalezados";
    $("#statDataStatus").textContent=($("#mapDetailLevel")?.value||"auto")!=="auto"?"La vista rural no tiene indicadores propios. Las cifras municipales no se distribuyen entre veredas o corregimientos.":"Esperando la cartografía territorial para calcular estadísticas.";
    $("#statCropList").innerHTML='<p class="territory-empty">Selecciona un departamento o municipio para consultar sus estadísticas. Pasa el mouse sobre cualquier polígono para ver su resumen.</p>';
    $("#statAnimalSpecies").innerHTML='La base pecuaria municipal de UPRA requiere una conexión independiente; no se muestran cantidades estimadas.';
    renderTerritoryCharts(null);
    return;
  }
  $("#statTotalArea").textContent=formatTerritoryArea(metrics.areaTotalHa);
  $("#statFrontierArea").textContent=formatTerritoryArea(metrics.frontierHa);
  $("#statCultivatedArea").textContent=formatTerritoryArea(metrics.cultivatedHa);
  $("#statPastureArea").textContent=formatTerritoryArea(metrics.pastureHa);
  $("#statPastureMosaic").textContent=formatTerritoryArea(metrics.pastureMosaicHa);
  const pastureParts=[["Limpios",metrics.cleanPastureHa],["Arbolados",metrics.treePastureHa],["Enmalezados",metrics.weedyPastureHa]]
    .filter(item=>item[1]!==null&&item[1]!==undefined);
  $("#statPastureBreakdown").textContent=pastureParts.length
    ?pastureParts.map(item=>item[0]+": "+formatTerritoryArea(item[1])).join(" · ")
    :"Desglose de coberturas no disponible";
  $("#statCropList").innerHTML=renderCropList(metrics.crops,10);
  renderTerritoryCharts(metrics);
  const stateText=territorialStats.errors.length
    ?"Algunas fuentes no respondieron: "+territorialStats.errors.join(" · ")
    :"EVA "+EVA_REFERENCE_YEAR+" · frontera agrícola UPRA · coberturas IDEAM 2024.";
  const detailMode=($("#mapDetailLevel")?.value||"auto")!=="auto";
  const parentScope=f.muni?"Los indicadores corresponden al municipio seleccionado; no se distribuyen entre unidades rurales."
    :f.dept?"Los indicadores corresponden al agregado del departamento seleccionado; no se distribuyen entre unidades rurales."
    :"Los indicadores corresponden al agregado nacional; no se distribuyen entre unidades rurales.";
  $("#statDataStatus").textContent=detailMode?parentScope+" "+stateText:stateText;
  if(f.muni) $("#statAnimalSpecies").innerHTML='Inventario pecuario por especie: consulta pendiente de conectar la <a href="'+EVA_LIVESTOCK_FILE+'" target="_blank" rel="noopener">Base Pecuaria UPRA 2019–2025</a>.';
  else $("#statAnimalSpecies").innerHTML='La base pecuaria municipal de UPRA se publicará aquí al conectar la <a href="'+EVA_LIVESTOCK_FILE+'" target="_blank" rel="noopener">Base Pecuaria 2019–2025</a>. No se asignan inventarios departamentales a municipios.';
}
function renderTerritoryHoverCard(layer,level) {
  const metrics=territoryMetricsFromLayer(layer,level);
  const props=layer.feature.properties||{};
  const name=level==="department"?(props.nombre||"Departamento"):(props.municipio||props.nombre||"Municipio");
  const crops=metrics.crops.slice(0,3);
  const cropsHtml=crops.length
    ?crops.map(crop=>'<li><span>'+escapeHtml(crop.name)+'</span><b>'+formatTerritoryNumber(crop.areaSown)+' ha</b></li>').join("")
    :'<li><span>Sin registro EVA</span><b>—</b></li>';
  return '<div class="territory-hover-content">'+
    '<strong class="territory-hover-title">'+escapeHtml(name)+'</strong>'+
    '<div class="territory-hover-grid">'+
      '<div><span>Área total</span><b>'+formatTerritoryArea(metrics.areaTotalHa)+'</b></div>'+
      '<div><span>Frontera agrícola</span><b>'+formatTerritoryArea(metrics.frontierHa)+'</b></div>'+
      '<div><span>Área sembrada EVA '+EVA_REFERENCE_YEAR+'</span><b>'+formatTerritoryArea(metrics.cultivatedHa)+'</b></div>'+
      '<div><span>Pastos IDEAM 2024</span><b>'+formatTerritoryArea(metrics.pastureHa)+'</b></div>'+
    '</div>'+
    '<div class="territory-hover-section"><span>Principales cultivos</span><ol>'+cropsHtml+'</ol></div>'+
    '<div class="territory-hover-foot">Pastos: limpios '+formatTerritoryArea(metrics.cleanPastureHa)+' · arbolados '+formatTerritoryArea(metrics.treePastureHa)+' · enmalezados '+formatTerritoryArea(metrics.weedyPastureHa)+'. Inventario de especies pecuarias: base UPRA pendiente de integrar.</div>'+
  '</div>';
}
function bindTerritoryHover(layer,level) {
  layer.on("mouseover",event=>{
    if(hoverTerritoryTooltip&&map) map.removeLayer(hoverTerritoryTooltip);
    hoverTerritoryTooltip=L.tooltip({
      direction:"top",opacity:1,sticky:true,className:"territory-hover-card",offset:[0,-8]
    }).setLatLng(event.latlng).setContent(renderTerritoryHoverCard(layer,level)).addTo(map);
    layer.setStyle({color:"#5CF18C",weight:2.8,fillOpacity:0.7});
    layer.bringToFront();
  });
  layer.on("mousemove",event=>{
    if(hoverTerritoryTooltip) hoverTerritoryTooltip.setLatLng(event.latlng);
  });
  layer.on("mouseout",()=>{
    if(hoverTerritoryTooltip&&map) map.removeLayer(hoverTerritoryTooltip);
    hoverTerritoryTooltip=null;
    if(territoryLayer) territoryLayer.resetStyle(layer);
  });
}
async function loadMunicipalityStatsForCurrentDepartment(departmentCode) {
  try {
    await loadEVAMunicipalitySummary(departmentCode);
    updateTerritoryAnalytics();
    refreshMapTheme();
  } catch(error) {
    if(!territorialStats.errors.some(item=>item.startsWith("EVA municipal"))) {
      territorialStats.errors.push("EVA municipal: "+error.message);
    }
    updateTerritoryAnalytics();
  }
}
function refreshMapTheme() {
  if(!territoryLayer) return;
  if(!currentTerritoryFeatures.length) {
    activeMapValues.clear();
    activeMapScale={min:0,max:0};
    renderMapLegend();
    return;
  }
  const features=currentTerritoryFeatures.map(feature=>L.esri.Util.arcgisToGeoJSON(feature));
  prepareMapColorScale(features);
  territoryLayer.setStyle(feature=>territoryStyle(feature));
  if(($("#mapDetailLevel")?.value||"auto")==="auto") renderMapLegend();
}
function renderSpecialistOptions(){const select=$("#filterSpecialist");if(!select)return;const current=select.value;const people=(appData.specialists||[]).slice().sort((a,b)=>clean(a.nombre).localeCompare(clean(b.nombre),"es"));select.innerHTML='<option value="">Todos los especialistas</option>'+people.map(p=>'<option value="'+escapeHtml(p.id)+'">'+escapeHtml(p.nombre)+'</option>').join("");if(people.some(p=>p.id===current))select.value=current;}
function populateCropFilters(){
 const names=new Set();territorialStats.evaByDepartment.forEach(rows=>(rows||[]).forEach(c=>names.add(c.name)));
 evaMunicipalityByDepartment.forEach(group=>group.forEach(rows=>(rows||[]).forEach(c=>names.add(c.name))));
 [$("#filterCrop"),$("#mapCrop")].filter(Boolean).forEach(select=>{const current=select.value;const first=select.id==="filterCrop"?'<option value="">Todos los cultivos</option>':'<option value="">Selecciona cultivo</option>';select.innerHTML=first+[...names].sort((a,b)=>a.localeCompare(b,"es")).map(name=>'<option value="'+escapeHtml(name)+'">'+escapeHtml(name)+'</option>').join("");if([...names].includes(current))select.value=current;});
}
function drawCommercialMarkers(){
  if(!map||!salesMarkerLayer||!demoMarkerLayer)return;
  salesMarkerLayer.clearLayers();
  demoMarkerLayer.clearLayers();
  if($("#toggleSalesLayer")?.checked){
    getChartSalesRows().forEach(row=>{
      if(!validCoordinates(row.latitud,row.longitud))return;
      const lat=Number(row.latitud),lon=Number(row.longitud),quantity=number(row.cantidad);
      L.circleMarker([lat,lon],{radius:6,color:"#fff1f2",weight:1.5,fillColor:"#e11d48",fillOpacity:.9})
        .bindPopup("<strong>Venta DICOL</strong><br>"+escapeHtml(row.modelo||"Modelo sin dato")+" · "+escapeHtml(quantity===null?"Cantidad sin dato":quantity+" unidad(es)")+"<br>"+escapeHtml(row.municipio||"")+" · "+escapeHtml(row.fecha_venta||""))
        .addTo(salesMarkerLayer);
    });
  }
  if($("#toggleDemosLayer")?.checked){
    getChartActivityRows().filter(isDemoActivity).forEach(row=>{
      if(!validCoordinates(row.latitud,row.longitud))return;
      const lat=Number(row.latitud),lon=Number(row.longitud);
      L.circleMarker([lat,lon],{radius:6,color:"#ecfeff",weight:1.5,fillColor:"#0891b2",fillOpacity:.9})
        .bindPopup("<strong>Demostración DICOL</strong><br>"+escapeHtml(row.tipo_actividad||"Actividad")+" · "+formatTerritoryNumber(activityQuantity(row))+" registro(s)<br>"+escapeHtml(row.municipio||"")+" · "+escapeHtml(row.fecha||""))
        .addTo(demoMarkerLayer);
    });
  }
}
function renderOpportunityRanking(){
  const target=$("#opportunityRanking");if(!target)return;
  if(!apiReady){target.innerHTML='<p class="territory-empty">Conecta Google Sheets para calcular la brecha de cobertura DICOL. No se usa una cartera de aliados de respaldo.</p>';return;}
  const records=visibleTerritoryRecords();if(!records.length){target.innerHTML='<p class="territory-empty">No hay territorios visibles para calcular oportunidades.</p>';return;}
  const available={cultivated:records.some(r=>r.cultivatedHa!==null&&r.cultivatedHa!==undefined),frontier:records.some(r=>r.frontierHa!==null&&r.frontierHa!==undefined),pasture:records.some(r=>r.pastureHa!==null&&r.pastureHa!==undefined)};
  if(!available.cultivated&&!available.frontier&&!available.pasture){target.innerHTML='<p class="territory-empty">No hay indicadores agropecuarios disponibles para calcular un índice. Revisa EVA, UPRA e IDEAM.</p>';return;}
  const georeferencedLocations=(appData.partnerLocations||[]).filter(row=>bool(row.visible_en_mapa)&&validCoordinates(row.latitud_Y,row.longitud_X));
  if(!georeferencedLocations.length){target.innerHTML='<p class="territory-empty">No se calcula la brecha de cobertura: Google Sheets no contiene ubicaciones de aliados visibles con coordenadas válidas. Registra y valida al menos una ubicación georreferenciada.</p>';return;}
  const f=currentFilters(),locations=georeferencedLocations.filter(row=>matchGeo(row,f)&&matchPartner(row,f)&&matchSpecialist(row,f)),specs=[{key:"cultivatedHa",weight:40,available:available.cultivated,label:"EVA"},{key:"frontierHa",weight:30,available:available.frontier,label:"frontera UPRA"},{key:"pastureHa",weight:15,available:available.pasture,label:"pastos IDEAM"}];
  const maxima={};specs.forEach(spec=>{maxima[spec.key]=Math.max(0,...records.map(r=>Number(r[spec.key])||0));});
  const weightTotal=specs.filter(spec=>spec.available).reduce((sum,spec)=>sum+spec.weight,0)+15;
  const ranked=records.map(record=>{
    const hasAlly=locations.some(row=>{const info=territoryInfo(row);return(activeTerritoryLevel==="department"?info.deptCode:info.muniCode)===record.code;});
    let weighted=hasAlly?0:15;
    specs.forEach(spec=>{const value=record[spec.key];if(!spec.available||value===null||value===undefined||!Number.isFinite(Number(value)))return;const max=maxima[spec.key];weighted+=(max>0?Math.max(0,Math.min(1,Number(value)/max)):0)*spec.weight;});
    return {...record,score:weightTotal?weighted/weightTotal*100:0,hasAlly};
  }).sort((a,b)=>b.score-a.score).slice(0,10);
  const sources=specs.filter(spec=>spec.available).map(spec=>spec.label);
  target.innerHTML=ranked.map((record,index)=>'<div class="opportunity-row"><div class="opportunity-rank">'+(index+1)+'</div><div class="opportunity-main"><strong>'+escapeHtml(record.name)+'</strong><small>'+(record.hasAlly?'Con aliado georreferenciado':'Sin aliado georreferenciado')+'</small><div class="dicol-chart-track"><i style="width:'+Math.max(0,Math.min(100,record.score))+'%"></i></div></div><b>'+formatTerritoryNumber(record.score,1)+'/100</b></div>').join("")+'<p class="territory-empty">Índice exploratorio de brecha de cobertura DICOL. No estima ventas, demanda ni potencial real de equipos. Fuentes disponibles: '+escapeHtml(sources.join(" · "))+'. Los pesos se normalizan solo entre fuentes disponibles; la cobertura se basa en aliados con coordenadas válidas.</p>';
}
function renderTimeline(){
  const target=$("#timelineChart");if(!target)return;
  const from=$("#timelineFrom")?.value||"",to=$("#timelineTo")?.value||"",groups=new Map();
  const add=(date,key,value)=>{
    const month=clean(date).slice(0,7);
    if(!/^\\d{4}-\\d{2}$/.test(month)||(from&&month<from.slice(0,7))||(to&&month>to.slice(0,7)))return;
    if(!groups.has(month))groups.set(month,{month,sales:0,demos:0});
    groups.get(month)[key]+=value;
  };
  getChartSalesRows().forEach(row=>add(row.fecha_venta,"sales",number(row.cantidad)||0));
  getChartActivityRows().filter(isDemoActivity).forEach(row=>add(row.fecha,"demos",activityQuantity(row)));
  const rows=[...groups.values()].sort((a,b)=>a.month.localeCompare(b.month));
  if(!rows.length){target.innerHTML='<p class="territory-empty">No hay ventas o demostraciones con fecha para los filtros actuales.</p>';return;}
  const max=Math.max(1,...rows.flatMap(row=>[row.sales,row.demos]));
  target.innerHTML=rows.map(row=>'<div class="timeline-row"><span>'+escapeHtml(row.month)+'</span><div class="timeline-bars"><i class="timeline-sales-bar" style="width:'+Math.max(1,row.sales/max*100)+'%"></i><i class="timeline-demos-bar" style="width:'+Math.max(1,row.demos/max*100)+'%"></i></div><b>'+formatTerritoryNumber(row.sales)+' / '+formatTerritoryNumber(row.demos)+'</b></div>').join("");
}
function wireTimeline(){["#timelineFrom","#timelineTo"].forEach(id=>$(id)?.addEventListener("change",renderTimeline));$("#timelineAll")?.addEventListener("click",()=>{$("#timelineFrom").value="";$("#timelineTo").value="";renderTimeline();});}
function updateTerritoryAnalytics() {
  renderTerritoryAnalytics();renderTimeline();renderOpportunityRanking();
}

function applyPolygonSelection(feature,level) {
  const props=feature.properties||{};
  if(level==="department") {
    const code=String(props.cod_depart||"").padStart(2,"0");
    $("#filterDepartment").value=code;
    fillMunicipalitySelect($("#filterMunicipality"),code,true);
    $("#filterMunicipality").value="";
  } else {
    const code=String(props.cod_dane_mpio||"").padStart(5,"0");
    $("#filterMunicipality").value=code;
  }
  refreshTerritory();
}
async function drawPartnerMarkers() {
  if(!partnerMarkerLayer) return;
  partnerMarkerLayer.clearLayers();
  const points=filteredLocationPoints();
  points.forEach(p=>{
    const marker=L.marker([Number(p.y),Number(p.x)],{
      icon:allyMarkerIcon,
      title:p.name||p.ally||"Aliado DICOL",
      alt:"Punto de aliado DICOL",
      riseOnHover:true
    });
    const info=[p.muni||p.municipio,p.dept||p.departamento].filter(Boolean).join(", ");
    const status=p.status||p.estado_ubicacion||"Ubicación registrada";
    marker.bindPopup(
      "<div class='ally-popup'><strong>"+escapeHtml(p.name||p.nombre_punto||p.ally||"Aliado DICOL")+
      "</strong><span>"+escapeHtml(p.ally||p.aliado||"")+" </span><small>"+
      escapeHtml(info)+"</small><em>"+escapeHtml(status)+"</em></div>"
    );
    marker.addTo(partnerMarkerLayer);
  });
}
async function drawTerritory(){
  if(!map||!territoryLayer)return;
  const request=++territoryRequest,mode=$("#mapDetailLevel")?.value||"auto",filters=currentFilters();
  const viewKey=[mode,filters.dept,filters.muni].join("|"),fitMap=viewKey!==lastMapExtentKey;
  if(ruralTerritoryLayer){ruralTerritoryLayer.clearLayers();if(map.hasLayer(ruralTerritoryLayer))map.removeLayer(ruralTerritoryLayer);}
  if(hoverTerritoryTooltip)map.removeLayer(hoverTerritoryTooltip);hoverTerritoryTooltip=null;
  try{
    const {features,level}=await queryTerritory();if(request!==territoryRequest)return;
    lastMapExtentKey=viewKey;
    activeTerritoryLevel=level;activeCoverageCodes=getCoverageCodes();territoryLayer.clearLayers();currentTerritoryFeatures=features;
    if(!features.length){
      territoryLayer.clearLayers();
      currentTerritoryFeatures=[];
      activeMapValues.clear();
      activeMapScale={min:0,max:0};
      if(map.hasLayer(territoryLayer))territoryLayer.remove();
      if(map.hasLayer(ruralTerritoryLayer))ruralTerritoryLayer.remove();
      renderMapLegend();
      $("#mapLevelTag").textContent="Sin geometría para la selección";
      $("#territoryHint").textContent="UPRA no devolvió polígonos para esta selección. No se conservan límites de una consulta anterior.";
      await drawPartnerMarkers();drawCommercialMarkers();updateSummary();updateTerritoryAnalytics();return;
    }
    const geoFeatures=features.map(feature=>L.esri.Util.arcgisToGeoJSON(feature));
    territoryLayer.addData({type:"FeatureCollection",features:geoFeatures});prepareMapColorScale(geoFeatures);territoryLayer.setStyle(feature=>territoryStyle(feature));renderMapLegend();
    territoryLayer.eachLayer(layer=>{layer.on("click",()=>applyPolygonSelection(layer.feature,level));bindTerritoryHover(layer,level);});
    if(level==="municipality"&&currentFilters().dept)loadMunicipalityStatsForCurrentDepartment(currentFilters().dept);
    await drawPartnerMarkers();drawCommercialMarkers();populateCropFilters();updateSummary();updateTerritoryAnalytics();
    if(request!==territoryRequest)return;
    if(mode==="auto"){
      if(!map.hasLayer(territoryLayer))territoryLayer.addTo(map);
      const bounds=territoryLayer.getBounds();if(fitMap&&bounds.isValid())map.fitBounds(bounds.pad(.06),{maxZoom:currentFilters().muni?10:currentFilters().dept?8:5});
      drawTerritoryLabels();
    }else{
      if(map.hasLayer(territoryLayer))map.removeLayer(territoryLayer);
      await drawRuralTerritoryLayer(request,mode,fitMap);
    }
  }catch(error){
    if(request!==territoryRequest)return;
    territoryLayer.clearLayers();currentTerritoryFeatures=[];activeMapValues.clear();activeMapScale={min:0,max:0};
    if(map.hasLayer(territoryLayer))territoryLayer.remove();
    if(ruralTerritoryLayer&&map.hasLayer(ruralTerritoryLayer))map.removeLayer(ruralTerritoryLayer);
    renderMapLegend();
    $("#mapLevelTag").textContent="Cartografía no disponible";
    $("#territoryHint").textContent="No se pudo cargar la cartografía administrativa de UPRA: "+error.message+" No se conserva la geometría de una selección anterior.";
    await drawPartnerMarkers();drawCommercialMarkers();updateSummary();updateTerritoryAnalytics();
  }
}
function refreshTerritory(){updateSummary();drawTerritory();}
function initMap() {
  map=L.map("visorMap",{scrollWheelZoom:true,zoomControl:true,attributionControl:true}).setView([4.5,-74.2],5);
  map.attributionControl.setPrefix("");
  map.attributionControl.addAttribution("Límites administrativos: UPRA");
  allyMarkerIcon=L.icon({
    iconUrl:ALLY_ICON_URL,
    iconSize:[30,45],
    iconAnchor:[15,44],
    popupAnchor:[0,-40],
    className:"dicol-ally-map-pin"
  });
  territoryLayer=L.geoJSON([],{
    style:feature=>territoryStyle(feature)
  }).addTo(map);
  partnerMarkerLayer=L.layerGroup().addTo(map);
  ruralTerritoryLayer=L.layerGroup();
  map.on('zoomend',drawTerritoryLabels);
  salesMarkerLayer=L.layerGroup().addTo(map);demoMarkerLayer=L.layerGroup().addTo(map);
  const metricSelect=$("#mapMetric"),cropSelect=$("#mapCrop");
  metricSelect?.addEventListener("change",()=>{activeMapMetric=metricSelect.value;if(cropSelect)cropSelect.hidden=activeMapMetric!=="crop";refreshMapTheme();});
  cropSelect?.addEventListener("change",refreshMapTheme);
  $("#toggleSalesLayer")?.addEventListener("change",drawCommercialMarkers);
  $("#toggleDemosLayer")?.addEventListener("change",drawCommercialMarkers);
  $("#mapDetailLevel")?.addEventListener("change",refreshTerritory);
  drawTerritory();
}

async function drawRuralTerritoryLayer(request=territoryRequest,mode=$("#mapDetailLevel")?.value||"auto",fitMap=true){
  if(!map||!ruralTerritoryLayer||request!==territoryRequest)return;
  ruralTerritoryLayer.clearLayers();activeRuralSource=null;const f=currentFilters();
  const fallback=()=>{if(map.hasLayer(ruralTerritoryLayer))map.removeLayer(ruralTerritoryLayer);if(!map.hasLayer(territoryLayer))territoryLayer.addTo(map);const bounds=territoryLayer.getBounds();if(fitMap&&bounds.isValid())map.fitBounds(bounds.pad(.06),{maxZoom:currentFilters().muni?10:currentFilters().dept?8:5});drawTerritoryLabels();renderMapLegend();};
  if(mode==="auto"){fallback();return;}
  if(!f.muni){fallback();$("#territoryHint").textContent="Selecciona primero un municipio para consultar el detalle rural.";$("#mapLevelTag").textContent="Detalle rural · selecciona municipio";$("#mapLegendContent").innerHTML="<strong>Selecciona un municipio</strong><div class='map-legend-range'><span>El detalle rural requiere una selección municipal.</span></div>";return;}
  let endpoint,where,label,sourceUrl,outFields;
  if(mode==="vereda"&&f.dept==="76"){
    endpoint="https://services5.arcgis.com/l23kE3b7uPnZIuaB/arcgis/rest/services/CARTOGRAFIA_BASE/FeatureServer/4/query";
    where="DPTOMPIO='"+f.muni+"' AND FUENTE IS NOT NULL AND FUENTE NOT LIKE '%DANE%' AND (FUENTE LIKE '%POT%' OR FUENTE LIKE '%PBOT%' OR FUENTE LIKE '%EOT%' OR FUENTE LIKE '%ACUERDO%' OR FUENTE LIKE '%ALCALD%')";
    label="Veredas · cartografía local del Valle del Cauca";sourceUrl="https://services5.arcgis.com/l23kE3b7uPnZIuaB/arcgis/rest/services/CARTOGRAFIA_BASE/FeatureServer/4";
    outFields="DPTOMPIO,CODIGO_VER,NOM_DEP,NOMB_MPIO,NOMBRE_VER,VIGENCIA,FUENTE,DESCRIPCIO,AREA_HA";
  }else if(mode==="corregimiento"&&CORREGIMIENTO_SOURCES[f.muni]){
    const source=CORREGIMIENTO_SOURCES[f.muni];
    endpoint=source.endpoint;where="1=1";label="Corregimientos · "+source.municipality+", "+source.department;
    sourceUrl=source.sourceUrl;outFields=source.outFields;
  }else{
    fallback();
    const selectedName=selectedMunicipalityName(f.muni)||f.muni;
    $("#territoryHint").textContent=mode==="vereda"
      ?"No hay una capa veredal documentada para este municipio. La cobertura local disponible corresponde a municipios del Valle del Cauca."
      :"Todavía no hay una fuente municipal documentada para los corregimientos de "+selectedName+". La cobertura nacional se construye progresivamente con cartografía municipal publicada; no se dibujan límites aproximados ni se usa una geometría de otro municipio.";
    $("#mapLevelTag").textContent="Corregimientos · fuente pendiente";
    $("#mapLegendContent").innerHTML="<strong>Sin capa municipal documentada</strong><div class='map-legend-range'><span>Se conserva el límite administrativo UPRA.</span></div><div class='map-legend-range'><span>Fuentes identificadas actualmente: Cali, Pasto e Ibagué.</span></div>";
    return;
  }
  const params=new URLSearchParams({where,outFields,returnGeometry:"true",outSR:"4326",returnExceededLimitFeatures:"true",f:"json"});
  try{
    const data=await fetchJson(endpoint+"?"+params.toString());if(request!==territoryRequest)return;
    const features=(data.features||[]).filter(feature=>{const a=feature.attributes||{};return mode!=="vereda"||(!/DANE/i.test(clean(a.FUENTE))&&/(POT|PBOT|EOT|ACUERDO|ALCALD)/i.test(clean(a.FUENTE)));});
    if(!features.length)throw new Error("La capa no devolvió polígonos para el municipio seleccionado.");
    const corregimientoSource=mode==="corregimiento"?CORREGIMIENTO_SOURCES[f.muni]:null;
    activeRuralSource={label,url:sourceUrl,mode};const palette=["#e6a23c","#5aa9e6","#b28bd7","#e879a9","#69b78a","#d18d55","#7f9de0","#b6a34b"];
    features.forEach((feature,index)=>{
      const geo=L.esri.Util.arcgisToGeoJSON(feature),a=feature.attributes||{};
      const name=corregimientoSource?clean(a[corregimientoSource.nameField]):(a.NOMBRE_VER||a.corregimie||"Unidad rural");
      const source=corregimientoSource?corregimientoSource.sourceLabel:(a.FUENTE||"Fuente/autoría no informada en atributos");
      const year=corregimientoSource?"Metadato de servicio · revisar fuente":(a.VIGENCIA||"No informada");
      const municipality=corregimientoSource?corregimientoSource.municipality:(a.NOMB_MPIO||"Municipio seleccionado");
      const sourceStatus=corregimientoSource?corregimientoSource.sourceStatus:"Cartografía local de referencia; verificar acto y vigencia.";
      if(!name)return;
      L.geoJSON(geo,{style:{color:"#dce8df",weight:1.1,fillColor:palette[index%palette.length],fillOpacity:.58}})
        .bindTooltip(name,{permanent:true,direction:"center",className:"territory-label"})
        .bindPopup("<strong>"+escapeHtml(name)+"</strong><br>Municipio: "+escapeHtml(municipality)+"<br>Fuente: "+escapeHtml(source)+"<br>Vigencia: "+escapeHtml(year)+"<br>"+escapeHtml(sourceStatus)).addTo(ruralTerritoryLayer);
    });
    if(request!==territoryRequest)return;if(map.hasLayer(territoryLayer))map.removeLayer(territoryLayer);ruralTerritoryLayer.addTo(map);
    const bounds=ruralTerritoryLayer.getBounds();if(fitMap&&bounds.isValid())map.fitBounds(bounds.pad(.05),{maxZoom:11});
    $("#mapLevelTag").textContent="Vista rural · "+features.length+" polígonos";
    $("#territoryHint").textContent=mode==="corregimiento"
      ?"Corregimientos municipales consultados desde una fuente local identificada. La cobertura nacional aún es parcial: solo se dibujan municipios con servicio documentado. Los indicadores estadísticos siguen siendo municipales y no se distribuyen entre corregimientos."
      :"Cartografía veredal de referencia. No equivale a un deslinde oficial ni acredita vigencia jurídica. Los indicadores del panel siguen siendo municipales; no se distribuyen entre veredas.";
    $("#mapLegendContent").innerHTML="<strong>"+escapeHtml(label)+"</strong><div class='rural-map-legend'>"+palette.slice(0,6).map(color=>"<i style='background:"+color+"'></i>").join("")+"</div><div class='map-legend-range'><span>Polígonos rurales diferenciados por color</span></div><div class='map-legend-range'><a href='"+escapeHtml(sourceUrl)+"' target='_blank' rel='noopener'>Consultar servicio de origen</a></div>";
  }catch(error){
    if(request!==territoryRequest)return;fallback();$("#mapLevelTag").textContent="Detalle rural · consulta no disponible";
    $("#mapLegendContent").innerHTML="<strong>No fue posible cargar la capa rural</strong><div class='map-legend-range'><span>"+escapeHtml(error.message)+"</span></div>";
    $("#territoryHint").textContent=error.message+" Se conserva la vista administrativa para evitar mostrar geometrías anteriores.";
  }
}

async function callApi(action,data={}) {
  if(!API_URL) throw new Error("Configura visorAppsScriptUrl en dicol-config.js.");
  const user=auth.currentUser;
  if(!user) throw new Error("La sesión de Firebase no está activa.");
  const token=await user.getIdToken(true);
  const response=await fetch(API_URL,{
    method:"POST",
    headers:{"Content-Type":"text/plain;charset=utf-8"},
    body:JSON.stringify({action,data,idToken:token,requestId:crypto.randomUUID?.()||String(Date.now())})
  });
  if(!response.ok) throw new Error("Apps Script respondió "+response.status);
  const payload=await response.json();
  if(!payload.ok) throw new Error(payload.error||"La solicitud no fue aceptada.");
  return payload.data;
}
async function loadApiData() {
  const emptyData={partners:[],specialists:[],partnerLocations:[],salesDetails:[],territorialActivities:[],territorialPending:[]};
  if(!API_URL) {
    apiReady=false;appData=emptyData;
    setStatus("Modo lectura · Google Sheets pendiente","La cartografía pública está activa; los datos comerciales no se simulan ni se sustituyen por ubicaciones antiguas.","pending");
    document.querySelectorAll(".api-only input,.api-only select,.api-only textarea,.api-only button").forEach(el=>el.disabled=true);
    renderPartnerOptions();renderSpecialistOptions();updateSummary();updateTerritoryAnalytics();
    if(map) await drawPartnerMarkers();drawCommercialMarkers();return;
  }
  try {
    const data=await callApi("getData");
    appData={...emptyData,partners:data.partners||[],specialists:data.specialists||[],partnerLocations:data.partnerLocations||[],salesDetails:data.salesDetails||[],territorialActivities:data.territorialActivities||[],territorialPending:data.territorialPending||[]};
    apiReady=true;
    document.querySelectorAll(".api-only input,.api-only select,.api-only textarea,.api-only button").forEach(el=>el.disabled=false);
    setStatus("Conectado al Google Sheets del VISOR","Datos territoriales cargados desde Apps Script · API "+API_VERSION,"ready");
  } catch(error) {
    apiReady=false;appData=emptyData;
    document.querySelectorAll(".api-only input,.api-only select,.api-only textarea,.api-only button").forEach(el=>el.disabled=true);
    setStatus("No se pudo conectar al nuevo Sheets",error.message,"error");
  }
  renderPartnerOptions();renderSpecialistOptions();populateCropFilters();
  if(map) await drawPartnerMarkers();drawCommercialMarkers();updateSummary();updateTerritoryAnalytics();
}
function renderPartnerOptions() {
  const partners=appData.partners||[];
  const unique=[...new Map(partners.map(p=>[p.id,p])).values()].sort((a,b)=>clean(a.nombre).localeCompare(clean(b.nombre)));
  ["#filterPartner",".partner-options"].forEach(sel=>{
    document.querySelectorAll(sel).forEach(el=>{
      const value=el.value;
      el.innerHTML=(sel==="#filterPartner"?'<option value="">Todos los aliados</option>':'<option value="">Selecciona aliado</option>')+
        unique.map(p=>'<option value="'+escapeHtml(p.id)+'">'+escapeHtml(p.nombre)+'</option>').join("");
      el.value=value;
    });
  });
}
function connectLocationSelectors() {
  document.querySelectorAll(".department-options").forEach(dept=>{
    const form=dept.closest("form"),muni=form.querySelector(".municipality-options"),hidden=form.querySelector('[name="codigo_divipola"]');
    dept.addEventListener("change",()=>{
      fillMunicipalitySelect(muni,dept.value,false);
      hidden.value="";
    });
    muni.addEventListener("change",()=>{hidden.value=muni.value;});
  });
  const filterDept=$("#filterDepartment"),filterMuni=$("#filterMunicipality");
  filterDept.addEventListener("change",()=>{
    fillMunicipalitySelect(filterMuni,filterDept.value,true);
    refreshTerritory();
  });
  filterMuni.addEventListener("change",refreshTerritory);
}
function formObject(form){return Object.fromEntries(new FormData(form).entries());}
function numericFields(obj,fields){fields.forEach(k=>{if(obj[k]==="")obj[k]="";else if(obj[k]!==undefined)obj[k]=Number(obj[k]);});return obj;}
function wireForm(id,action,fields=[]) {
  const form=$("#"+id);
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!apiReady){setStatus("Google Sheets no conectado","Conecta el endpoint nuevo antes de guardar.","error");return;}
    const button=form.querySelector("button[type=submit]");
    const original=button.textContent;
    button.disabled=true;button.textContent="Guardando…";
    try {
      const data=numericFields(formObject(form),fields);
      await callApi(action,data);
      form.reset();
      await loadApiData();
      if(map) await drawTerritory();
      $("#dataManagerDialog").close();
      setStatus("Registro guardado","La información se actualizó correctamente en el Google Sheets del VISOR.","ready");
    } catch(error){setStatus("No se pudo guardar",error.message,"error");}
    finally{button.disabled=!apiReady;button.textContent=original;}
  });
}
function wireDataManager() {
  const dialog=$("#dataManagerDialog");
  $("#openDataManager").addEventListener("click",()=>{
    dialog.showModal();
    if(!apiReady) $("#apiFormNotice").textContent="El formulario está disponible para consulta, pero los campos de guardado se habilitarán cuando la conexión al Google Sheets esté activa.";
  });
  dialog.querySelector("[data-close-dialog]").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
  document.querySelectorAll("[data-form-target]").forEach(tab=>{
    tab.addEventListener("click",()=>{
      const target=tab.dataset.formTarget;
      document.querySelectorAll("[data-form-target]").forEach(item=>{
        const active=item===tab;
        item.classList.toggle("is-active",active);
        item.setAttribute("aria-selected",String(active));
      });
      document.querySelectorAll(".visor-form").forEach(form=>form.classList.toggle("is-active",form.id===target));
    });
  });
}
function wireFilters() {
  ["#filterPartner","#filterSpecialist","#filterYear","#filterQuarter","#filterType","#filterCrop"].forEach(sel=>
    $(sel).addEventListener("change",refreshTerritory)
  );
  $("#resetFilters").addEventListener("click",()=>{
    $("#filterDepartment").value="";
    fillMunicipalitySelect($("#filterMunicipality"),"",true);
    $("#filterPartner").value="";$("#filterSpecialist").value="";
    $("#filterYear").value="";$("#filterQuarter").value="";$("#filterType").value="all";$("#filterCrop").value="";
    $("#mapDetailLevel").value="auto";$("#mapMetric").value="coverage";$("#mapCrop").value="";$("#mapCrop").hidden=true;
    $("#toggleSalesLayer").checked=false;$("#toggleDemosLayer").checked=false;activeMapMetric="coverage";
    if($("#timelineFrom"))$("#timelineFrom").value="";
    if($("#timelineTo"))$("#timelineTo").value="";
    refreshTerritory();
  });
}

async function start() {
  try{ await window.dicolAuthReady; }catch(_){ return; }
  renderPartnerOptions();
  wireFilters();wireTimeline();
  wireDataManager();
  try {
    await loadUPRACatalogs();
  } catch(error) {
    setStatus("Catálogo UPRA no disponible","No fue posible cargar los departamentos y municipios: "+error.message,"error");
    return;
  }
  connectLocationSelectors();
  const statsLoad = loadTerritorialBaseStats();
  try {
    await loadScripts();
    initMap();
  } catch(error) {
    setStatus("Mapa no disponible",error.message,"error");
    $("#visorMap").innerHTML='<div class="empty-state">No fue posible cargar la cartografía de UPRA. Comprueba la conexión a internet.</div>';
  }
  wireForm("activityForm","saveTerritorialActivity",["participantes","pilotos_certificados","latitud","longitud"]);
  wireForm("saleForm","saveSaleDetail",["cantidad","latitud","longitud","valor_unitario_cop","valor_total_cop"]);
  wireForm("locationForm","savePartnerLocation",["latitud_Y","longitud_X"]);
  await statsLoad;
  await loadApiData();
  updateSummary();
  if(map) drawTerritory();
}
start();