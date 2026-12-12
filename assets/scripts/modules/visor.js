import { auth } from "../auth/firebase-client.js";
import { DICOL_CONFIG } from "../config/dicol-config.js";

const API_URL = String(DICOL_CONFIG.visorAppsScriptUrl || "").trim();
const API_VERSION = DICOL_CONFIG.visorApiVersion || "1.5";
const UPRA_ROOT = "https://geoservicios.upra.gov.co/arcgis/rest/services/referencia_geografica/referencia_geografica/MapServer";
const DEPT_LAYER = UPRA_ROOT + "/7";
const MUNI_LAYER = UPRA_ROOT + "/8";
const INITIAL_POINTS = [{"id":"UBI-0003","ally":"SERVIINOVA","name":"SERVIINOVA","dept":"Valle del Cauca","muni":"Tuluá","code":"76834","x":-76.187433,"y":4.076361,"status":"CONFIRMADA"},{"id":"UBI-0004","ally":"AGROETEK","name":"AGROETEK – sede Cartago","dept":"Valle del Cauca","muni":"Cartago","code":"76147","x":-75.91541582446219,"y":4.745597804742245,"status":"CONFIRMADA"},{"id":"UBI-0005","ally":"DRONMAG","name":"DRONMAG","dept":"Antioquia","muni":"Puerto Berrío","code":"05579","x":-74.400914,"y":6.489244,"status":"CONFIRMADA"},{"id":"UBI-0006","ally":"SIATC","name":"SIATC – Yopal","dept":"Casanare","muni":"Yopal","code":"85001","x":-72.40819021942332,"y":5.331208613490684,"status":"CONFIRMADA"},{"id":"UBI-0007","ally":"DRONES PIEDEMONTE","name":"DRONES PIEDEMONTE","dept":"Casanare","muni":"Pore","code":"85263","x":-71.998939,"y":5.72997,"status":"CONFIRMADA"},{"id":"UBI-0008","ally":"ADN AGRICULTURA","name":"ADN AGRICULTURA","dept":"Meta","muni":"Villavicencio","code":"50001","x":-73.66457831099598,"y":4.092875393566258,"status":"CONFIRMADA"},{"id":"UBI-0009","ally":"ACRE","name":"ACRE","dept":"Bogotá D.C.","muni":"Bogotá, D.C.","code":"11001","x":-74.05821649620941,"y":4.688345433658246,"status":"CONFIRMADA"},{"id":"UBI-0010","ally":"AGROPECUARIA AGROUNION","name":"AGROPECUARIA AGROUNION","dept":"Magdalena","muni":"Plato","code":"47555","x":-74.785216,"y":9.788866,"status":"CONFIRMADA"},{"id":"UBI-0011","ally":"DRONTEC","name":"DRONTEC","dept":"Santander","muni":"San Gil","code":"68679","x":-73.12718,"y":6.541716,"status":"CONFIRMADA"},{"id":"UBI-0013","ally":"ROYAL CONDOR","name":"ROYAL CONDOR","dept":"Meta","muni":"Puerto López","code":"50573","x":-72.961828,"y":4.084466,"status":"CONFIRMADA"},{"id":"UBI-0014","ally":"SAF","name":"SAF","dept":"Meta","muni":"Granada","code":"50313","x":-73.706646,"y":3.546646,"status":"CONFIRMADA"},{"id":"UBI-0019","ally":"SIATC","name":"SIATC – Granada","dept":"Meta","muni":"Granada","code":"50313","x":-73.706619,"y":3.546596,"status":"COORDENADA_DJI_POR_VALIDAR_CON_DIRECCION"},{"id":"UBI-0020","ally":"SIATC","name":"SIATC – Montería","dept":"Córdoba","muni":"Montería","code":"23001","x":-75.86886876737726,"y":8.769432337946958,"status":"COORDENADA_DJI_POR_VALIDAR_CON_DIRECCION"},{"id":"UBI-0025","ally":"MAPAGRO","name":"MAPAGRO – Montería","dept":"Córdoba","muni":"Montería","code":"23001","x":-75.868702,"y":8.769599,"status":"COORDENADA_DJI_POR_VALIDAR_CON_DIRECCION"},{"id":"UBI-0033","ally":"ACRE","name":"ACRE Colombia – Bogotá","dept":"Bogotá D.C.","muni":"Bogotá, D.C.","code":"11001","x":-74.05821649620941,"y":4.688345433658246,"status":"COORDENADA_DJI_POR_VALIDAR_CON_DIRECCION"}];

const $ = (selector) => document.querySelector(selector);
let map, territoryLayer;
let departments = [];
let municipalities = [];
let appData = {partners:[],partnerLocations:[],salesDetails:[],territorialActivities:[],territorialPending:[]};
let mapPoints = [...INITIAL_POINTS];
let apiReady = false;
let territoryRequest = 0;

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
function selectedDepartmentName(code) { return departments.find(d=>d.code===code)?.name || ""; }
function selectedMunicipalityName(code) { return municipalities.find(m=>m.code===code)?.muni || ""; }
function selectedPartnerName(id) {
  return appData.partners.find(p=>p.id===id)?.nombre ||
    mapPoints.find(p=>p.partnerId===id || p.ally===id)?.ally || "";
}
function matchGeo(row,f) {
  const code=clean(row.codigo_divipola || row.divipola || row.code);
  const dept=clean(row.departamento || row.dept);
  const muni=clean(row.municipio || row.muni);
  return (!f.dept || code.startsWith(f.dept) || dept===selectedDepartmentName(f.dept)) &&
    (!f.muni || code===f.muni || muni===selectedMunicipalityName(f.muni));
}
function matchPartner(row,f) {
  return !f.partner || clean(row.aliado_id || row.partnerId)===f.partner ||
    clean(row.aliado || row.nombre || row.ally)===selectedPartnerName(f.partner);
}
function matchPeriod(row,f,dateField) {
  const period=periodOf(row,dateField);
  if (f.year && !period.startsWith(f.year)) return false;
  if (f.quarter && !period.endsWith(f.quarter)) return false;
  return true;
}
function filteredLocationPoints() {
  const f=currentFilters();
  return mapPoints.filter(p=>{
    const code=clean(p.divipola||p.code);
    const dept=clean(p.departamento||p.dept);
    const muni=clean(p.municipio||p.muni);
    return (!f.dept || code.startsWith(f.dept) || dept===selectedDepartmentName(f.dept)) &&
      (!f.muni || code===f.muni || muni===selectedMunicipalityName(f.muni)) &&
      (!f.partner || clean(p.partnerId)===f.partner || p.ally===selectedPartnerName(f.partner));
  });
}
function filteredSales() {
  const f=currentFilters();
  return (appData.salesDetails||[]).filter(r=>matchGeo(r,f)&&matchPartner(r,f)&&matchPeriod(r,f,"fecha_venta"));
}
function filteredActivities() {
  const f=currentFilters();
  return (appData.territorialActivities||[]).filter(r=>matchGeo(r,f)&&matchPartner(r,f)&&matchPeriod(r,f,"fecha"));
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
  const response=await fetch(url,{mode:"cors",credentials:"omit"});
  if(!response.ok) throw new Error("UPRA respondió "+response.status);
  const data=await response.json();
  if(data.error) throw new Error(data.error.message||"No fue posible consultar UPRA.");
  return data;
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
  const load=(src)=>new Promise((resolve,reject)=>{
    const tag=document.createElement("script");tag.src=src;tag.onload=resolve;tag.onerror=()=>reject(new Error("No se pudo cargar "+src));document.head.appendChild(tag);
  });
  await load("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js");
  await load("https://unpkg.com/esri-leaflet@3.0.15/dist/esri-leaflet.js");
}
async function queryTerritory() {
  const f=currentFilters();
  let layer,where,outFields,level;
  if(!f.dept) {
    layer=DEPT_LAYER; where="1=1"; outFields="cod_depart,nombre"; level="department";
  } else {
    layer=MUNI_LAYER;
    where="cod_depart='"+f.dept+"'";
    outFields="cod_dane_mpio,municipio,nombre,cod_depart";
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
  const f=currentFilters();
  const name=territoryNameForFilters();
  $("#territoryName").textContent=name;
  $("#territoryHint").textContent=f.muni
    ?"Vista delimitada del municipio seleccionado."
    :f.dept?"Municipios que pertenecen al departamento seleccionado."
    :"Selecciona o haz clic en un departamento para consultar sus municipios.";
  $("#territoryScope").textContent=f.muni
    ?"1 municipio":f.dept
    ?municipalities.filter(m=>m.dept===f.dept).length+" municipios"
    :departments.length+" departamentos";
  $("#territoryScopeDetail").textContent=f.muni
    ?"La selección mantiene el contexto departamental."
    :f.dept?"El mapa muestra únicamente los polígonos municipales de este departamento."
    :"El mapa muestra únicamente los polígonos departamentales de Colombia.";
  const type=f.type;
  const allies=(type==="all"||type==="allies")?filteredLocationPoints().length:0;
  const sales=(apiReady&&(type==="all"||type==="sales"))?filteredSales().length:0;
  const activities=(apiReady&&(type==="all"||type==="activities"))?filteredActivities().length:0;
  $("#kpiAllies").textContent=String(allies);
  $("#kpiSalesPending").textContent=apiReady?String(sales):"—";
  $("#kpiActivitiesPending").textContent=apiReady?String(activities):"—";
  $("#kpiMapPoints").textContent=apiReady?String(allies+sales+activities):String(allies);
  $("#mapLevelTag").textContent=f.muni?"Vista municipal · 1 polígono":f.dept?"Vista municipal · "+$("#territoryScope").textContent:"Vista nacional · "+departments.length+" departamentos";
  if(apiReady) {
    const pendingSales=(appData.salesDetails||[]).filter(r=>!clean(r.departamento)||!clean(r.municipio)||!clean(r.codigo_divipola)).length;
    const pendingActivities=(appData.territorialActivities||[]).filter(r=>!clean(r.departamento)||!clean(r.municipio)||!clean(r.codigo_divipola)||!clean(r.fecha)).length;
    $("#pendingDetail").textContent="Aún faltan datos territoriales en "+pendingSales+" ventas y "+pendingActivities+" actividades. Esos registros no se asignan a este polígono hasta completar su departamento y municipio.";
  } else {
    $("#pendingDetail").textContent="El mapa territorial está disponible. Para ver las cifras comerciales, conecta el Google Sheets del VISOR. Los registros sin departamento y municipio no se asignan automáticamente.";
  }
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
async function drawTerritory() {
  if(!map||!territoryLayer) return;
  const request=++territoryRequest;
  try {
    const {features,level}=await queryTerritory();
    if(request!==territoryRequest) return;
    territoryLayer.clearLayers();
    if(!features.length) {
      $("#territoryHint").textContent="UPRA no devolvió polígonos para esta selección.";
      updateSummary();
      return;
    }
    const geoFeatures=features.map(feature=>L.esri.Util.arcgisToGeoJSON(feature));
    territoryLayer.addData({type:"FeatureCollection",features:geoFeatures});
    territoryLayer.eachLayer(layer=>{
      const props=layer.feature.properties||{};
      const name=level==="department"?(props.nombre||"Departamento"):(props.municipio||props.nombre||"Municipio");
      layer.bindTooltip(name,{
        permanent:true,
        direction:"center",
        className:"territory-label",
        opacity:1
      });
      layer.on("click",()=>applyPolygonSelection(layer.feature,level));
    });
    const bounds=territoryLayer.getBounds();
    if(bounds.isValid()) {
      const maxZoom=currentFilters().muni?10:currentFilters().dept?8:5;
      map.fitBounds(bounds.pad(0.06),{maxZoom});
    }
    updateSummary();
  } catch(error) {
    if(request!==territoryRequest) return;
    $("#territoryHint").textContent="No se pudo cargar la cartografía de UPRA: "+error.message;
    updateSummary();
  }
}
function refreshTerritory() {
  updateSummary();
  drawTerritory();
}
function initMap() {
  map=L.map("visorMap",{scrollWheelZoom:true,zoomControl:true,attributionControl:true}).setView([4.5,-74.2],5);
  map.attributionControl.setPrefix("");
  map.attributionControl.addAttribution("Límites administrativos: UPRA");
  territoryLayer=L.geoJSON([] ,{
    style:feature=>{
      const f=currentFilters();
      const isSelected=f.muni && String(feature.properties?.cod_dane_mpio||"")===f.muni;
      return {
        color:isSelected?"#1d6b3b":"#537b5d",
        weight:isSelected?2.8:1.15,
        opacity:1,
        fillColor:isSelected?"#78b985":"#c8d9c5",
        fillOpacity:isSelected?0.72:0.58
      };
    }
  }).addTo(map);
  drawTerritory();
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
  if(!API_URL) {
    apiReady=false;
    setStatus("Modo inicial · Google Sheets pendiente","La cartografía UPRA está activa; conecta el Sheets para consultar las cifras comerciales.","pending");
    document.querySelectorAll(".api-only input,.api-only select,.api-only textarea,.api-only button").forEach(el=>el.disabled=true);
    updateSummary();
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
      id:r.id,partnerId:r.aliado_id,ally:r.aliado||r.nombre_punto,name:r.nombre_punto,
      dept:r.departamento,muni:r.municipio,divipola:r.codigo_divipola,
      x:number(r.longitud_X),y:number(r.latitud_Y),status:r.estado_ubicacion
    })).filter(p=>p.x!==null&&p.y!==null);
    document.querySelectorAll(".api-only input,.api-only select,.api-only textarea,.api-only button").forEach(el=>el.disabled=false);
    setStatus("Conectado al Google Sheets del VISOR","Datos territoriales cargados desde Apps Script · API "+API_VERSION,"ready");
  } catch(error) {
    apiReady=false;
    setStatus("No se pudo conectar al nuevo Sheets",error.message,"error");
  }
  renderPartnerOptions();
  updateSummary();
}
function renderPartnerOptions() {
  const partners=appData.partners.length?appData.partners:INITIAL_POINTS.map(p=>({id:p.ally,nombre:p.ally}));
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
      $("#dataManagerDialog").close();
      setStatus("Registro guardado","La información se actualizó correctamente en el Google Sheets del VISOR.","ready");
    } catch(error){setStatus("No se pudo guardar",error.message,"error");}
    finally{button.disabled=false;button.textContent=original;}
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
  ["#filterPartner","#filterYear","#filterQuarter","#filterType"].forEach(sel=>$(sel).addEventListener("change",updateSummary));
  $("#resetFilters").addEventListener("click",()=>{
    $("#filterDepartment").value="";
    fillMunicipalitySelect($("#filterMunicipality"),"",true);
    $("#filterPartner").value="";
    $("#filterYear").value="";
    $("#filterQuarter").value="";
    $("#filterType").value="all";
    refreshTerritory();
  });
}
async function start() {
  try{ await window.dicolAuthReady; }catch(_){ return; }
  renderPartnerOptions();
  wireFilters();
  wireDataManager();
  try {
    await loadUPRACatalogs();
  } catch(error) {
    setStatus("Catálogo UPRA no disponible","No fue posible cargar los departamentos y municipios: "+error.message,"error");
    return;
  }
  connectLocationSelectors();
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
  await loadApiData();
  updateSummary();
  if(map) drawTerritory();
}
start();