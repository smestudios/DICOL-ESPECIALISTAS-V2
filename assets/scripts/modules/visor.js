import { auth } from "../auth/firebase-client.js";
import { DICOL_CONFIG } from "../config/dicol-config.js";

const API_URL = String(DICOL_CONFIG.visorAppsScriptUrl || "").trim();
const API_VERSION = DICOL_CONFIG.visorApiVersion || "1.5";
const UPRA_ROOT = "https://geoservicios.upra.gov.co/arcgis/rest/services/referencia_geografica/referencia_geografica/MapServer";
const DEPT_LAYER = UPRA_ROOT + "/7";
const MUNI_LAYER = UPRA_ROOT + "/8";
const INITIAL_POINTS = [{"id":"UBI-0003","ally":"SERVIINOVA","name":"SERVIINOVA","dept":"Valle del Cauca","muni":"Tuluá","code":"76834","x":-76.187433,"y":4.076361,"status":"CONFIRMADA"},{"id":"UBI-0004","ally":"AGROETEK","name":"AGROETEK – sede Cartago","dept":"Valle del Cauca","muni":"Cartago","code":"76147","x":-75.91541582446219,"y":4.745597804742245,"status":"CONFIRMADA"},{"id":"UBI-0005","ally":"DRONMAG","name":"DRONMAG","dept":"Antioquia","muni":"Puerto Berrío","code":"05579","x":-74.400914,"y":6.489244,"status":"CONFIRMADA"},{"id":"UBI-0006","ally":"SIATC","name":"SIATC – Yopal","dept":"Casanare","muni":"Yopal","code":"85001","x":-72.40819021942332,"y":5.331208613490684,"status":"CONFIRMADA"},{"id":"UBI-0007","ally":"DRONES PIEDEMONTE","name":"DRONES PIEDEMONTE","dept":"Casanare","muni":"Pore","code":"85263","x":-71.998939,"y":5.72997,"status":"CONFIRMADA"},{"id":"UBI-0008","ally":"ADN AGRICULTURA","name":"ADN AGRICULTURA","dept":"Meta","muni":"Villavicencio","code":"50001","x":-73.66457831099598,"y":4.092875393566258,"status":"CONFIRMADA"},{"id":"UBI-0009","ally":"ACRE","name":"ACRE","dept":"Bogotá D.C.","muni":"Bogotá, D.C.","code":"11001","x":-74.05821649620941,"y":4.688345433658246,"status":"CONFIRMADA"},{"id":"UBI-0010","ally":"AGROPECUARIA AGROUNION","name":"AGROPECUARIA AGROUNION","dept":"Magdalena","muni":"Plato","code":"47555","x":-74.785216,"y":9.788866,"status":"CONFIRMADA"},{"id":"UBI-0011","ally":"DRONTEC","name":"DRONTEC","dept":"Santander","muni":"San Gil","code":"68679","x":-73.12718,"y":6.541716,"status":"CONFIRMADA"},{"id":"UBI-0012","ally":"ELECTRICOS AVAL","name":"ELECTRICOS AVAL","dept":"Casanare","muni":"Villanueva","code":"85440","x":-72.928924,"y":4.586735,"status":"CONFIRMADA"},{"id":"UBI-0013","ally":"ROYAL CONDOR","name":"ROYAL CONDOR","dept":"Meta","muni":"Puerto López","code":"50573","x":-72.961828,"y":4.084466,"status":"CONFIRMADA"},{"id":"UBI-0014","ally":"SAF","name":"SAF","dept":"Meta","muni":"Granada","code":"50313","x":-73.706646,"y":3.546646,"status":"CONFIRMADA"},{"id":"UBI-0019","ally":"SIATC","name":"SIATC – Granada","dept":"Meta","muni":"Granada","code":"50313","x":-73.706619,"y":3.546596,"status":"COORDENADA_DJI_POR_VALIDAR_CON_DIRECCION"},{"id":"UBI-0020","ally":"SIATC","name":"SIATC – Montería","dept":"Córdoba","muni":"Montería","code":"23001","x":-75.86886876737726,"y":8.769432337946958,"status":"COORDENADA_DJI_POR_VALIDAR_CON_DIRECCION"},{"id":"UBI-0025","ally":"MAPAGRO","name":"MAPAGRO – Montería","dept":"Córdoba","muni":"Montería","code":"23001","x":-75.868702,"y":8.769599,"status":"COORDENADA_DJI_POR_VALIDAR_CON_DIRECCION"},{"id":"UBI-0033","ally":"ACRE","name":"ACRE Colombia – Bogotá","dept":"Bogotá D.C.","muni":"Bogotá, D.C.","code":"11001","x":-74.05821649620941,"y":4.688345433658246,"status":"COORDENADA_DJI_POR_VALIDAR_CON_DIRECCION"}];
const FALLBACK_MUNICIPALITIES = [
 ["76111","Valle del Cauca","Guadalajara de Buga"],["76147","Valle del Cauca","Cartago"],["76834","Valle del Cauca","Tuluá"],
 ["76001","Valle del Cauca","Cali"],["85001","Casanare","Yopal"],["85440","Casanare","Villanueva"],["85263","Casanare","Pore"],
 ["68679","Santander","San Gil"],["50001","Meta","Villavicencio"],["50313","Meta","Granada"],["50573","Meta","Puerto López"],
 ["47555","Magdalena","Plato"],["05579","Antioquia","Puerto Berrío"],["81736","Arauca","Saravena"],["11001","Bogotá D.C.","Bogotá, D.C."],
 ["23001","Córdoba","Montería"],["05686","Antioquia","Santa Rosa de Osos"],["81001","Arauca","Arauca"],["15761","Boyacá","Somondoco"],["17380","Caldas","La Dorada"]
];
const $ = (selector) => document.querySelector(selector);
let map, markerLayer, departmentLayer, municipalityLayer;
let departments = [], municipalities = FALLBACK_MUNICIPALITIES.map(([code,dept,muni])=>({code,dept,muni}));
let appData = {partners:[],partnerLocations:[],salesDetails:[],territorialActivities:[],territorialPending:[]};
let mapPoints = [...INITIAL_POINTS];
let apiReady = false;
let filterMode = "all";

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
    type: $("#filterType").value
  };
}
function matchGeo(row,f) {
  const code=clean(row.codigo_divipola || row.divipola);
  const dept=clean(row.departamento || row.dept);
  const muni=clean(row.municipio || row.muni);
  return (!f.dept || (code.startsWith(f.dept) || dept===selectedDepartmentName(f.dept))) &&
    (!f.muni || code===f.muni || muni===selectedMunicipalityName(f.muni));
}
function selectedDepartmentName(code) { return departments.find(d=>d.code===code)?.name || ""; }
function selectedMunicipalityName(code) { return municipalities.find(m=>m.code===code)?.muni || ""; }
function matchPartner(row,f) { return !f.partner || clean(row.aliado_id || row.partnerId)===f.partner || clean(row.aliado || row.nombre || row.ally)===selectedPartnerName(f.partner); }
function selectedPartnerName(id) { return appData.partners.find(p=>p.id===id)?.nombre || INITIAL_POINTS.find(p=>p.partnerId===id || p.ally===id)?.ally || ""; }
function matchPeriod(row,f,dateField) {
  const period=periodOf(row,dateField);
  if (f.year && !period.startsWith(f.year)) return false;
  if (f.quarter && period && !period.endsWith(f.quarter)) return false;
  return true;
}
function filteredLocationPoints() {
  const f=currentFilters();
  return mapPoints.filter(p=>
    (!f.dept || clean(p.divipola||p.code).startsWith(f.dept)) &&
    (!f.muni || clean(p.divipola||p.code)===f.muni) &&
    (!f.partner || clean(p.partnerId)===f.partner || p.ally===selectedPartnerName(f.partner))
  );
}
function filteredSales() {
  const f=currentFilters();
  return (appData.salesDetails||[]).filter(r=>matchGeo(r,f)&&matchPartner(r,f)&&matchPeriod(r,f,"fecha_venta"));
}
function filteredActivities() {
  const f=currentFilters();
  return (appData.territorialActivities||[]).filter(r=>matchGeo(r,f)&&matchPartner(r,f)&&matchPeriod(r,f,"fecha"));
}
function pointFromData(row, kind) {
  const lat=number(row.latitud ?? row.latitud_Y);
  const lon=number(row.longitud ?? row.longitud_X);
  if(lat===null || lon===null || Math.abs(lat)>90 || Math.abs(lon)>180) return null;
  return {
    id:clean(row.id)||Math.random().toString(36).slice(2),
    ally:clean(row.aliado || row.nombre_aliado_origen || row.partnerName || row.cliente || "Registro DICOL"),
    name:kind==="sale"?"Venta "+(clean(row.modelo)||""):(kind==="activity"?clean(row.tipo_actividad||"Actividad"):""),
    dept:clean(row.departamento),muni:clean(row.municipio),code:clean(row.codigo_divipola),
    x:lon,y:lat,status:"CONFIRMADA",kind,details:row
  };
}
function activePoints() {
  const f=currentFilters();
  const type=f.type;
  let points=[];
  if(type==="all" || type==="allies") points.push(...filteredLocationPoints().map(p=>({...p,kind:"ally"})));
  if(apiReady && (type==="all" || type==="sales")) points.push(...filteredSales().map(r=>pointFromData(r,"sale")).filter(Boolean));
  if(apiReady && (type==="all" || type==="activities")) points.push(...filteredActivities().map(r=>pointFromData(r,"activity")).filter(Boolean));
  return points;
}
function addPopup(marker,p) {
  const url=p.x!==undefined && p.y!==undefined ? "https://www.google.com/maps?q="+encodeURIComponent(p.y+","+p.x) : "#";
  const title=p.name||p.ally||"Ubicación";
  const info=[p.muni,p.dept].filter(Boolean).join(", ");
  marker.bindPopup("<strong>"+escapeHtml(title)+"</strong><br>"+escapeHtml(p.ally||"")+"<br>"+escapeHtml(info)+"<br><small>X: "+p.x+" · Y: "+p.y+"</small><br><a href='"+url+"' target='_blank' rel='noopener'>Abrir en Google Maps</a>");
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function drawMap() {
  if(!map || !markerLayer) return;
  markerLayer.clearLayers();
  const points=activePoints();
  points.forEach(p=>{
    const color=p.kind==="sale"?"#58a6ff":p.kind==="activity"?"#f0b74c":"#28e66d";
    const marker=L.circleMarker([Number(p.y),Number(p.x)],{radius:p.kind==="ally"?7:6,color,fillColor:color,fillOpacity:.9,weight:1.5});
    addPopup(marker,p); marker.addTo(markerLayer);
  });
  $("#kpiMapPoints").textContent=String(points.length);
  $("#resultsCount").textContent=points.length+" ubicaciones";
  $("#resultsHeading").textContent=currentFilters().type==="sales"?"Ventas ubicadas":currentFilters().type==="activities"?"Actividades ubicadas":"Puntos visibles";
  renderList(points);
}
function renderList(points) {
  const container=$("#resultsList");
  if(!points.length){container.innerHTML='<p class="empty-state">No hay puntos georreferenciados para esta combinación de filtros. Los registros pendientes siguen visibles en las hojas de trabajo hasta que se complete su ubicación.</p>';return;}
  container.innerHTML=points.map((p,i)=>'<button type="button" class="visor-result" data-point="'+i+'"><span class="visor-result-type">'+(p.kind==="sale"?"VENTA":p.kind==="activity"?"ACTIVIDAD":"ALIADO")+'</span><strong>'+escapeHtml(p.name||p.ally)+'</strong><small>'+escapeHtml([p.ally,p.muni,p.dept].filter(Boolean).join(" · "))+'</small></button>').join("");
  container.querySelectorAll("[data-point]").forEach(btn=>btn.addEventListener("click",()=>{
    const p=points[Number(btn.dataset.point)];
    map.setView([p.y,p.x],13);
    markerLayer.eachLayer(m=>{if(m.getLatLng().lat===p.y&&m.getLatLng().lng===p.x)m.openPopup();});
  }));
}
function updateKpis() {
  const locations=(appData.partnerLocations||[]).filter(r=>bool(r.visible_en_mapa)&&number(r.latitud_Y??r.latitud)!==null&&number(r.longitud_X??r.longitud)!==null);
  const sales=appData.salesDetails||[];
  const activities=appData.territorialActivities||[];
  $("#kpiAllies").textContent=String(apiReady?locations.length:INITIAL_POINTS.length);
  $("#kpiSalesPending").textContent=String(apiReady?sales.filter(r=>!clean(r.departamento)||!clean(r.municipio)||!clean(r.codigo_divipola)).length:459);
  $("#kpiActivitiesPending").textContent=String(apiReady?activities.filter(r=>!clean(r.departamento)||!clean(r.municipio)||!clean(r.codigo_divipola)||!clean(r.fecha)).length:314);
  $("#pendingDetail").textContent=apiReady
    ? "Pendientes detectados: "+$("#kpiSalesPending").textContent+" ventas y "+$("#kpiActivitiesPending").textContent+" actividades. Registra cada municipio y código DIVIPOLA para habilitar los filtros territoriales."
    : "Modo inicial: "+459+" ventas SELL THROUGH y "+314+" demostraciones/certificaciones históricas quedaron en el Excel para completar. El mapa ya permite explorar ubicaciones de aliados.";
}
function renderPartnerOptions() {
  const partners=appData.partners.length?appData.partners:INITIAL_POINTS.map(p=>({id:p.partnerId || p.ally,nombre:p.ally}));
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
function fillDepartmentSelect(select, includeAll=false) {
  const value=select.value;
  select.innerHTML=(includeAll?'<option value="">Todos los departamentos</option>':'<option value="">Selecciona departamento</option>')+
    departments.map(d=>'<option value="'+d.code+'">'+escapeHtml(d.name)+'</option>').join("");
  select.value=value;
}
function fillMunicipalitySelect(select,deptCode,includeAll=false) {
  const value=select.value;
  const list=municipalities.filter(m=>!deptCode||m.code.startsWith(deptCode));
  select.disabled=!deptCode && !includeAll;
  select.innerHTML=(includeAll?'<option value="">Todos los municipios</option>':'<option value="">Selecciona municipio</option>')+
    list.map(m=>'<option value="'+m.code+'">'+escapeHtml(m.muni)+'</option>').join("");
  select.value=list.some(m=>m.code===value)?value:"";
}
function connectLocationSelectors() {
  const filterDept=$("#filterDepartment"), filterMuni=$("#filterMunicipality");
  filterDept.addEventListener("change",()=>{
    fillMunicipalitySelect(filterMuni,filterDept.value,true);
    if(municipalityLayer) municipalityLayer.setWhere(filterDept.value?("cod_dane_mpio LIKE '"+filterDept.value+"%'"):"1=0");
    drawMap();
  });
  filterMuni.addEventListener("change",drawMap);
  document.querySelectorAll(".department-options").forEach(dept=>{
    const form=dept.closest("form"),muni=form.querySelector(".municipality-options"),hidden=form.querySelector('[name="codigo_divipola"]');
    dept.addEventListener("change",()=>{fillMunicipalitySelect(muni,dept.value,false);hidden.value="";});
    muni.addEventListener("change",()=>{hidden.value=muni.value;});
  });
}
async function fetchJson(url) {
  const response=await fetch(url,{mode:"cors",credentials:"omit"});
  if(!response.ok) throw new Error("UPRA respondió "+response.status);
  const data=await response.json();
  if(data.error) throw new Error(data.error.message||"No fue posible consultar UPRA.");
  return data.features||[];
}
async function loadUPRACatalogs() {
  const [deptFeatures,muniFeatures]=await Promise.all([
    fetchJson(DEPT_LAYER+"/query?where=1%3D1&outFields=cod_depart%2Cnombre&returnGeometry=false&orderByFields=nombre&f=json"),
    fetchJson(MUNI_LAYER+"/query?where=1%3D1&outFields=cod_dane_mpio%2Cmunicipio&returnGeometry=false&f=json")
  ]);
  departments=deptFeatures.map(f=>({code:String(f.attributes.cod_depart).padStart(2,"0"),name:f.attributes.nombre})).sort((a,b)=>a.name.localeCompare(b.name));
  municipalities=muniFeatures.map(f=>({code:String(f.attributes.cod_dane_mpio).padStart(5,"0"),dept:String(f.attributes.cod_dane_mpio).padStart(5,"0").slice(0,2),muni:f.attributes.municipio})).sort((a,b)=>a.muni.localeCompare(b.muni));
  fillDepartmentSelect($("#filterDepartment"),true);
  fillMunicipalitySelect($("#filterMunicipality"),"",true);
  document.querySelectorAll(".department-options").forEach(s=>fillDepartmentSelect(s,false));
  return true;
}
async function loadScripts() {
  const load=(src)=>new Promise((resolve,reject)=>{
    const tag=document.createElement("script");tag.src=src;tag.onload=resolve;tag.onerror=()=>reject(new Error("No se pudo cargar "+src));document.head.appendChild(tag);
  });
  await load("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js");
  await load("https://unpkg.com/esri-leaflet@3.0.15/dist/esri-leaflet.js");
}
async function initMap() {
  await loadScripts();
  map=L.map("visorMap",{scrollWheelZoom:true}).setView([4.5,-74.2],5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"}).addTo(map);
  markerLayer=L.layerGroup().addTo(map);
  departmentLayer=L.esri.featureLayer({url:DEPT_LAYER,where:"1=1",style:()=>({color:"#3c9760",weight:1.5,fillColor:"#2b7b4b",fillOpacity:.025})}).addTo(map);
  municipalityLayer=L.esri.featureLayer({url:MUNI_LAYER,where:"1=0",style:()=>({color:"#d0b15b",weight:1.2,fillColor:"#b99b50",fillOpacity:.08})}).addTo(map);
  departmentLayer.bindPopup(layer=>escapeHtml(layer.feature?.properties?.nombre||"Departamento"));
  municipalityLayer.bindPopup(layer=>escapeHtml(layer.feature?.properties?.municipio||"Municipio"));
  drawMap();
}
async function callApi(action,data={}) {
  if(!API_URL) throw new Error("Configura visorAppsScriptUrl en dicol-config.js.");
  const user=auth.currentUser;
  if(!user) throw new Error("La sesión de Firebase no está activa.");
  const token=await user.getIdToken(true);
  const response=await fetch(API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action,data,idToken:token,requestId:crypto.randomUUID?.()||String(Date.now())})});
  if(!response.ok) throw new Error("Apps Script respondió "+response.status);
  const payload=await response.json();
  if(!payload.ok) throw new Error(payload.error||"La solicitud no fue aceptada.");
  return payload.data;
}
async function loadApiData() {
  if(!API_URL) {
    apiReady=false;
    setStatus("Modo inicial · Google Sheets pendiente","Las capas UPRA y los puntos iniciales están activos; ventas y demos detalladas se habilitan al conectar la nueva hoja.","pending");
    document.querySelectorAll(".api-only input,.api-only select,.api-only textarea,.api-only button").forEach(el=>el.disabled=true);
    return;
  }
  try {
    const data=await callApi("getData");
    appData={
      ...appData,
      partners:data.partners||[],
      partnerLocations:data.partnerLocations||[],
      salesDetails:data.salesDetails||[],
      territorialActivities:data.territorialActivities||[],
      territorialPending:data.territorialPending||[]
    };
    apiReady=true;
    mapPoints=appData.partnerLocations.filter(r=>bool(r.visible_en_mapa)).map(r=>({
      id:r.id,partnerId:r.aliado_id,ally:r.aliado||r.nombre_punto,name:r.nombre_punto,type:r.tipo_punto,
      dept:r.departamento,muni:r.municipio,divipola:r.codigo_divipola,x:number(r.longitud_X),y:number(r.latitud_Y),status:r.estado_ubicacion
    })).filter(p=>p.x!==null&&p.y!==null);
    document.querySelectorAll(".api-only input,.api-only select,.api-only textarea,.api-only button").forEach(el=>el.disabled=false);
    setStatus("Conectado al Google Sheets del VISOR","Datos territoriales cargados desde Apps Script · API "+API_VERSION,"ready");
  } catch(error) {
    apiReady=false;
    setStatus("No se pudo conectar al nuevo Sheets",error.message,"error");
  }
  renderPartnerOptions();
  updateKpis();
  drawMap();
}
function formObject(form){return Object.fromEntries(new FormData(form).entries());}
function numericFields(obj,fields){fields.forEach(k=>{if(obj[k]==="")obj[k]="";else if(obj[k]!==undefined)obj[k]=Number(obj[k]);});return obj;}
function wireForm(id,action,fields=[]) {
  const form=$("#"+id);
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!apiReady){setStatus("Google Sheets no conectado","Configura el endpoint nuevo antes de guardar.","error");return;}
    const button=form.querySelector("button[type=submit]");
    const original=button.textContent;button.disabled=true;button.textContent="Guardando…";
    try {
      const data=numericFields(formObject(form),fields);
      await callApi(action,data);
      form.reset();
      await loadApiData();
      setStatus("Registro guardado","La información se actualizó correctamente en el Google Sheets del VISOR.","ready");
    } catch(error){setStatus("No se pudo guardar",error.message,"error");}
    finally{button.disabled=false;button.textContent=original;}
  });
}
function wireFilters() {
  ["#filterPartner","#filterYear","#filterQuarter","#filterType"].forEach(sel=>$(sel).addEventListener("change",drawMap));
  $("#resetFilters").addEventListener("click",()=>{
    $("#filterDepartment").value="";fillMunicipalitySelect($("#filterMunicipality"),"",true);
    $("#filterPartner").value="";$("#filterYear").value="";$("#filterQuarter").value="";$("#filterType").value="all";
    if(municipalityLayer)municipalityLayer.setWhere("1=0");
    drawMap();
  });
}
async function start() {
  try{ await window.dicolAuthReady; }catch(_){ return; }
  renderPartnerOptions();
  wireFilters();
  try { await loadUPRACatalogs(); } catch(error) {
    departments=[{code:"05",name:"Antioquia"},{code:"08",name:"Atlántico"},{code:"11",name:"Bogotá D.C."},{code:"17",name:"Caldas"},{code:"23",name:"Córdoba"},{code:"47",name:"Magdalena"},{code:"50",name:"Meta"},{code:"68",name:"Santander"},{code:"76",name:"Valle del Cauca"},{code:"81",name:"Arauca"},{code:"85",name:"Casanare"}];
    fillDepartmentSelect($("#filterDepartment"),true);
    document.querySelectorAll(".department-options").forEach(s=>fillDepartmentSelect(s,false));
    $("#apiDetail").textContent="Catálogo UPRA no disponible en este momento; usando municipios de referencia. "+error.message;
  }
  connectLocationSelectors();
  try { await initMap(); }
  catch(error) {
    setStatus("Mapa no disponible",error.message,"error");
    $("#visorMap").innerHTML='<div class="empty-state">No fue posible cargar Leaflet o la capa base. Comprueba la conexión a internet.</div>';
  }
  wireForm("activityForm","saveTerritorialActivity",["participantes","pilotos_certificados","latitud","longitud"]);
  wireForm("saleForm","saveSaleDetail",["cantidad","latitud","longitud","valor_unitario_cop","valor_total_cop"]);
  wireForm("locationForm","savePartnerLocation",["latitud_Y","longitud_X"]);
  await loadApiData();
  updateKpis();drawMap();
}
start();
