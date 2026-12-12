// Configuración de integración. Mantenga esta URL estable actualizando la
// versión de la implementación existente de Apps Script, no creando otra.
export const DICOL_CONFIG = Object.freeze({
  appsScriptUrl:
    "https://script.google.com/macros/s/AKfycbyxEKQfHQ_39AcIjS69B-5xRyleIsL4w25LJTGMmwyKMgp9uLucsNWFfHwuyWBOtUjVjQ/exec",
  apiVersion: "1.3",
  // URL /exec del Apps Script unido al nuevo Google Sheets del VISOR.
  // Pegue aquí la URL de la implementación una vez creado el libro nuevo.
  visorAppsScriptUrl: "https://script.google.com/macros/s/AKfycbyjdTjiI9m3Vr13ASuUxxRuuSBIp2YvmiPqBLClJxEeF3PIyjHZle6OwA6KSugHGJl4/exec",
  visorApiVersion: "1.5",
  // URL /exec del proyecto independiente "LEGALIZACIONES DE GASTOS".
  legalizacionesAppsScriptUrl:
    "https://script.google.com/macros/s/AKfycbydkFOAU-yiUujArmoRiHTav4tjMp0B3iCJamjm6FA_jjhuYp5POH4XMaq40n2O_-sB8w/exec",
});
