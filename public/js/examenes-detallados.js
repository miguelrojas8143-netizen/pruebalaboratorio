// --- IGNORE ---
// se usa "Hemograma" para referirse a "Complete Blood Count" (CBC) y "Examen General de Orina" para "Urinalysis".
/**
 * Módulo para gestionar los exámenes detallados
 * 
 */

window.App = window.App || {};
window.App.examenesDetallados = window.App.examenesDetallados || {};
window.App.examenesDetallados.hematologia_completa = {
    nombre: 'Hematología Completa',
    items: [
        { id: 'globulos_blancos', nombre: 'Glóbulos Blancos', unidad: 'x10³/µL', refMin: 4.0, refMax: 10.0, grupo: 'Hemograma'},
        { id: 'neutrofilos_num', nombre: 'Neutrófilos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 2.0, refMax: 7.0, tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'linfocitos_num', nombre: 'Linfocitos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 1.0, refMax: 7.0, refTexto: 'A: 1.0-4.0; N: <7.0', tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'eosinofilos_num', nombre: 'Eosinófilos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 0.0, refMax: 0.85, refTexto: 'A <0.45 ; N: <0.85', tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'monocitos_num', nombre: 'Monocitos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 0.0, refMax: 0.8, refTexto: '<0.8', tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'basofilos_num', nombre: 'Basófilos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 0.0, refMax: 0.15, refTexto: '<0.15', tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'neutrofilos_por', nombre: 'Neutrófilos %', unidad: '%', refTexto: '-', tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'linfocitos_por', nombre: 'Linfocitos %', unidad: '%', refTexto: '-', tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'eosinofilos_por', nombre: 'Eosinófilos %', unidad: '%', refTexto: '-', tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'monocitos_por', nombre: 'Monocitos %', unidad: '%', refTexto: '-', tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'basofilos_por', nombre: 'Basófilos %', unidad: '%', refTexto: '-', tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'globulos_rojos', nombre: 'Glóbulos Rojos', unidad: 'x10⁶/µL', refMin: 4.5, refMax: 5.5, grupo: 'Hemograma' },
        { id: 'hemoglobina', nombre: 'Hemoglobina', unidad: 'g/dL', refMin: 12.0, refMax: 18.0, refTexto: 'F: 12.0-16.0; M: 13.0-18.0', grupo: 'Hemograma' },
        { id: 'hematocrito', nombre: 'Hematocrito', unidad: '%', refMin: 38.0, refMax: 54.0, grupo: 'Hemograma' },
        { id: 'vcm', nombre: 'V.C.M.', unidad: 'fL', refMin: 80, refMax: 100, grupo: 'Hemograma' },
        { id: 'hcm', nombre: 'H.C.M.', unidad: 'pg', refMin: 26, refMax: 34, grupo: 'Hemograma' },
        { id: 'chcm', nombre: 'C.H.C.M.', unidad: 'g/dL', refMin: 32, refMax: 36, grupo: 'Hemograma' },
        { id: 'rdw_cv', nombre: 'RDW-CV', unidad: '%', refMin: 0, refMax: 15.1, refTexto: '<15.1', grupo: 'Hemograma'},
        { id: 'plaquetas', nombre: 'Plaquetas', unidad: 'x10³/µL', refMin: 150, refMax: 450, grupo: 'Hemograma' },
        { id: 'vpm', nombre: 'V.P.M.', unidad: 'fL', refMin: 6.5, refMax: 13.5, grupo: 'Hemograma' },
        { id: 'pdw', nombre: 'P.D.W.', unidad: '%', refMin: 0, refMax: 16.8, refTexto: '<16.8', grupo: 'Hemograma' },
        { id: 'plcr', nombre: 'P.LCR', unidad: '%', refMin: 0, refMax: 42.3, refTexto: '<42.3', grupo: 'Hemograma' }
    ]
};
window.App.examenesDetallados.proteinas_totales_fraccionadas = {
    nombre: 'Proteínas Totales y Fraccionadas',
    items: [
        { id: 'proteinas_totales', nombre: 'Proteínas Totales', unidad: 'g/dL', refMin: 6.5, refMax: 8.5, grupo: 'Proteínas' },
        { id: 'albumina', nombre: 'Albúmina', unidad: 'g/dL', refMin: 3.5, refMax: 5.5, grupo: 'Proteínas' },
        { id: 'globulinas', nombre: 'Globulinas', unidad: 'g/dL', tipo: 'calculado', grupo: 'Proteínas' },
        { id: 'relacion_ag', nombre: 'Relación Albúmina/Globulina (A/G)', unidad: '', tipo: 'calculado_texto', grupo: 'Proteínas' }
    ]
};
window.App.examenesDetallados.proteinas_totales_albumina = {
    nombre: 'Proteínas Totales y Albúmina',
    items: [
        { id: 'proteinas_totales', nombre: 'Proteínas Totales', unidad: 'g/dL', refMin: 6.5, refMax: 8.5, grupo: 'Proteínas' },
        { id: 'albumina', nombre: 'Albúmina', unidad: 'g/dL', refMin: 3.5, refMax: 5.5, grupo: 'Proteínas' },
        { id: 'globulinas', nombre: 'Globulinas', unidad: 'g/dL', tipo: 'calculado', grupo: 'Proteínas' },
        { id: 'relacion_ag', nombre: 'Relación Albúmina/Globulina (A/G)', unidad: '', tipo: 'calculado_texto', grupo: 'Proteínas' }
    ]
};
window.App.examenesDetallados.bilirrubina_total_fraccionada = {
    nombre: 'Bilirrubina Total y Fraccionada',
    items: [
        { id: 'bilirrubina_total', nombre: 'Bilirrubina Total', unidad: 'mg/dL', refMin: 0, refMax: 1.3, grupo: 'Bilirrubinas' },
        { id: 'bilirrubina_directa', nombre: 'Bilirrubina Directa', unidad: 'mg/dL', refMin: 0, refMax: 0.2, grupo: 'Bilirrubinas' },
        { id: 'bilirrubina_indirecta', nombre: 'Bilirrubina Indirecta', unidad: 'mg/dL', tipo: 'calculado', grupo: 'Bilirrubinas' }
    ]
};
window.App.examenesDetallados.bioquimica_preoperatoria = {
    nombre: 'Bioquímica y Coagulación Preoperatoria',
    items: [
        { id: 'glicemia_basal', nombre: 'Glicemia', unidad: 'mg/dL', refMin: 70, refMax: 100, grupo: 'Bioquímica sanguínea' },
        { id: 'urea', nombre: 'Urea', unidad: 'mg/dL', refMin: 15, refMax: 40, grupo: 'Bioquímica sanguínea' },
        { id: 'creatinina', nombre: 'Creatinina', unidad: 'mg/dL', refMin: 0.6, refMax: 1.2, grupo: 'Bioquímica sanguínea' },
        { id: 'tiempo_protrombina', nombre: 'Tiempo de Protrombina (T.P.)', unidad: 'seg', refMin: 11, refMax: 13.5, grupo: 'Coagulación' },
        { id: 'tiempo_tromboplastina', nombre: 'Tiempo Parcial de Tromboplastina (T.P.T.)', unidad: 'seg', refMin: 25, refMax: 35, grupo: 'Coagulación' }
    ]
};
window.App.examenesDetallados.quimica_sanguinea_perfil_veinte = {
    nombre: 'Química Sanguínea',
    items: [
        { id: 'trigliceridos', nombre: 'Triglicéridos', unidad: 'mg/dL', refMin: 0, refMax: 160, grupo: 'Triglicéridos' },
        { id: 'colesterol_total', nombre: 'Colesterol Total', unidad: 'mg/dL', refMin: 0, refMax: 200, grupo: 'Colesterol Total y Fraccionado' },
        { id: 'colesterol_hdl', nombre: 'Colesterol HDL', unidad: 'mg/dL', refMin: 40, refMax: 60, grupo: 'Colesterol Total y Fraccionado' },
        { id: 'colesterol_ldl', nombre: 'Colesterol LDL', unidad: 'mg/dL', refMin: 0, refMax: 120, grupo: 'Colesterol Total y Fraccionado' },
        { id: 'glicemia_basal', nombre: 'Glicemia', unidad: 'mg/dL', refMin: 70, refMax: 100, grupo: 'Glicemia' },
        { id: 'calcio', nombre: 'Calcio', unidad: 'mg/dL', refMin: 8.5, refMax: 10.5, grupo: 'Calcio - Fósforo' },
        { id: 'fosforo', nombre: 'Fósforo', unidad: 'mg/dL', refMin: 2.9, refMax: 4.7, grupo: 'Calcio - Fósforo' },
        { id: 'acido_urico', nombre: 'Ácido Úrico', unidad: 'mg/dL', refMin: 3.5, refMax: 6.5, grupo: 'Ácido Úrico' },
        { id: 'creatinina', nombre: 'Creatinina', unidad: 'mg/dL', refMin: 0.6, refMax: 1.2, grupo: 'Creatinina' },
        { id: 'urea', nombre: 'Urea', unidad: 'mg/dL', refMin: 15, refMax: 40, grupo: 'Urea' },
        { id: 'tgo', nombre: 'TGO', unidad: 'U/L', refMin: 5, refMax: 40, grupo: 'TGO y TGP' },
        { id: 'tgp', nombre: 'TGP', unidad: 'U/L', refMin: 7, refMax: 56, grupo: 'TGO y TGP' }
    ]
};
window.App.examenesDetallados.toxoplasmosis_igm_igg = {
    nombre: 'Toxoplasmosis (IgG/IgM)',
    items: [
        { id: 'toxoplasmosis_igg', nombre: 'Toxoplasmosis IgG', unidad: 'UI/mL', tipo: 'numerico', grupo: 'Toxoplasmosis', refMin: 0, refMax: 7.2, refTexto: '< 7.2 negativo / 7.2–8.7 dudoso / ≥ 8.8 positivo', obligatorio: true },
        { id: 'toxoplasmosis_igm', nombre: 'Toxoplasmosis IgM', unidad: 'AU/mL', tipo: 'numerico', grupo: 'Toxoplasmosis', refMin: 0, refMax: 8.0, refTexto: '< 8.0 negativo / 8.0–9.9 dudoso / ≥ 10 positivo', obligatorio: true }
    ]
};
window.App.examenesDetallados.dengue_igm_igg = {
    nombre: 'Dengue (IgM/IgG)',
    items: [
        { id: 'dengue_igm', nombre: 'Dengue IgM', unidad: '', tipo: 'seleccion_unica', grupo: 'Dengue', opciones: ['Positivo', 'Negativo'], obligatorio: true },
        { id: 'dengue_igg', nombre: 'Dengue IgG', unidad: '', tipo: 'seleccion_unica', grupo: 'Dengue', opciones: ['Positivo', 'Negativo'], obligatorio: true }
    ]
};
// Hemograma Completo (CBC)Los elementos se definen arriba. A continuación se presentan exámenes detallados adicionales.

// A continuación se presentan exámenes detallados adicionales.
window.App.examenesDetallados.examen_orina = {
    nombre: 'Examen General de Orina',
    items: [
        { id: 'ur_color', nombre: 'Color', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Físico', refTexto: 'Incoloro / Amarillo', opciones: ['Incoloro', 'Amarillo', 'Ámbar', 'Rosado', 'Rojo', 'Naranja', 'Verde', 'Marrón'] },
        { id: 'ur_olor', nombre: 'Olor', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Físico', opciones: ['Característico', 'Amoniacal', 'Medicamento'] },
        { id: 'ur_leucocitos_tira', nombre: 'Esterasa Leucocitaria', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: 'Negativo', opciones: ['Negativo', 'Positivo 1+', 'Positivo 2+', 'Positivo 3+'] },
        { id: 'ur_nitritos', nombre: 'Nitritos', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: 'Negativo', opciones: ['Negativo', 'Positivo'] },
        { id: 'ur_urobilinogeno', nombre: 'Urobilinógeno', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: 'Normal', opciones: ['Negativo', 'Positivo 1+', 'Positivo 2+', 'Positivo 3+'] },
        { id: 'ur_bilirrubina', nombre: 'Bilirrubina', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: 'Negativo', opciones: ['Negativo', 'Positivo 1+', 'Positivo 2+', 'Positivo 3+'] },
        { id: 'ur_proteinas', nombre: 'Proteínas', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: 'Negativo', opciones: ['Negativo', 'Positivo 1+', 'Positivo 2+', 'Positivo 3+'] },
        { id: 'ur_ph', nombre: 'pH', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: '6.0 - 7.0', opciones: ['5', '6', '6,5', '7', '8', '9'] },
        { id: 'ur_reaccion', nombre: 'Reacción', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', opciones: ['Ácida', 'Neutra', 'Alcalina'] },
        { id: 'ur_hemoglobina', nombre: 'Hemoglobina', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: 'Negativo', opciones: ['Negativo', '1+', '2+', '3+'] },
        { id: 'ur_densidad', nombre: 'Densidad', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: '1.015 - 1.020', opciones: ['1,000', '1,005', '1,010', '1,015', '1,020', '1,025', '1,030'] },
        { id: 'ur_cetonas', nombre: 'Cuerpos cetónicos', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: 'Negativo', opciones: ['Negativo', '1+', '2+', '3+'] },
        { id: 'ur_glucosa', nombre: 'Glucosa', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Químico', refTexto: 'Negativo', opciones: ['Negativo', 'Positivo 1+', 'Positivo 2+', 'Positivo 3+'] },
        { id: 'ur_celulas_epiteliales', nombre: 'Células epiteliales', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Microscópico', refTexto: 'Escasas / Moderadas', opciones: ['0-1', '1-3', '3-5'] },
        { id: 'ur_leucocitos_micro', nombre: 'Leucocitos', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Microscópico', refTexto: '0 - 5 X CGA', opciones: ['0-1', '1-3', '3-5', '5-10', '10-15', '20-30', '30-40', '40-50', '50-100'] },
        { id: 'ur_eritrocitos', nombre: 'Eritrocitos dismórficos', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Microscópico', refTexto: '0 - 3 X CGA', opciones: ['0-1', '1-3', '3-5', '5-10', '10-15', '20-30', '30-40', '40-50', '50-100', '> 100'] },
        { id: 'ur_eritrocitos_isomorfos', nombre: 'Eritrocitos isomórficos', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Microscópico', refTexto: '0 - 3 X CGA', opciones: ['0-1', '1-3', '3-5', '5-10', '10-15', '20-30', '30-40', '40-50', '50-100', '> 100'] },
        { id: 'ur_bacterias', nombre: 'Bacterias', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Microscópico', refTexto: 'Ausente / Escasas', opciones: ['Escasas', 'Moderadas', 'Abundantes'] },
        { id: 'ur_cristales', nombre: 'Cristales', unidad: '', tipo: 'seleccion_unica', grupo: 'Examen Microscópico', refTexto: 'Ausente / Variable', opciones: ['0-1', '1-3', '3-5', '5-10', '10-15', '15-20'] },
        { id: 'ur_cilindros', nombre: 'Cilindros', unidad: '', tipo: 'texto', grupo: 'Examen Microscópico', refTexto: 'Ausente XCBA' },
        { id: 'ur_otros', nombre: 'Otros', unidad: '', tipo: 'texto', grupo: 'Examen Microscópico' }
    ]
};


// A continuación se presentan exámenes detallados adicionales.
window.App.examenesDetallados.hemoglobina_hematocrito = {
    nombre: 'Hemoglobina + Hematocrito',
    items: [
        { id: 'hemoglobina', nombre: 'Hemoglobina', unidad: 'g/dL', refMin: 12.0, refMax: 17.0, grupo: 'Hemograma' },
        { id: 'hematocrito', nombre: 'Hematocrito', unidad: '%', refMin: 36, refMax: 54, grupo: 'Hemograma' }
    ]
};
window.App.examenesDetallados.psa_total_fraccionada = {
    nombre: 'PSA T y L (Antígeno Prostático Total y Libre)',
    items: [
        { id: 'psa_total', nombre: 'PSA Total', unidad: 'ng/mL', refMin: 0, refMax: 4.0, grupo: 'Antígeno Prostático' },
        { id: 'psa_libre', nombre: 'PSA Libre', unidad: 'ng/mL', refMin: 0.10, refMax: 0.90, grupo: 'Antígeno Prostático' },
        { id: 'psa_relacion', nombre: 'Relación Libre/Total', unidad: '%', tipo: 'calculado', grupo: 'Antígeno Prostático' }
    ]
};
/**
 * Examen de Heces Seriado.
 *
 * Incluye dos campos especiales al inicio (Número de muestras y Método de concentración)
 * y hereda todos los campos del Examen Directo de Heces.
 */
window.App.examenesDetallados.examen_heces_seriado = {
    nombre: 'Examen Directo de Heces Seriados',
    items: [
        { id: 'numeroMuestras', nombre: 'Número de muestras', area: 'Coproanálisis', unidad: '', tipo: 'texto', placeholder: 'Ej: 3 muestras', grupo: 'Datos Iniciales' },
        { id: 'metodoConcentracion', nombre: 'Método de concentración', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Formol-éter', 'Sedimentación espontánea', 'Sheather', 'Otros'], grupo: 'Datos Iniciales' },
        { id: 'colorHeces', nombre: 'Color', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Marrón', 'Amarillo', 'Rojo', 'Negro', 'Verde'], grupo: 'Examen Macroscópico' },
        { id: 'aspectoHeces', nombre: 'Aspecto', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Homogéneo', 'Heterogéneo'], grupo: 'Examen Macroscópico' },
        { id: 'consistencia', nombre: 'Consistencia', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Líquidas', 'Blandas', 'Pastosa', 'Duras'], refTexto: 'Blandas/Pastosas', grupo: 'Examen Macroscópico' },
        { id: 'restosAlimentos', nombre: 'Restos de Alimentos', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], grupo: 'Examen Macroscópico' },
        { id: 'mocoFecal', nombre: 'Moco', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], refTexto: 'Ausente', grupo: 'Examen Macroscópico' },
        { id: 'sangreHeces', nombre: 'Sangre', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], refTexto: 'Ausente', grupo: 'Examen Macroscópico' },
        { id: 'reaccion', nombre: 'Reacción', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Ácida', 'Alcalina', 'Neutra'], grupo: 'Examen Macroscópico' },
        { id: 'eritrocitosHeces', nombre: 'Eritrocitos', area: 'Coproanálisis', unidad: '', tipo: 'texto', refTexto: '0 xcpo', grupo: 'Examen Microscópico' },
        { id: 'leucocitosHeces', nombre: 'Leucocitos', area: 'Coproanálisis', unidad: '', tipo: 'texto', refTexto: '0 xcpo', grupo: 'Examen Microscópico' },
        { id: 'cantidadParasitos', nombre: 'Cantidad de parásitos', area: 'Coproanálisis', unidad: '', tipo: 'texto', placeholder: 'Ej. 1-2 xcpo', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'helmintosParasitos', nombre: 'Helmintos', area: 'Coproanálisis', unidad: '', tipo: 'lista', placeholder: 'Ej. Ascaris lumbricoides', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'protozoariosParasitos', nombre: 'Protozoarios', area: 'Coproanálisis', unidad: '', tipo: 'lista', placeholder: 'Ej. Giardia lamblia', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'otrosHeces', nombre: 'Otros', area: 'Coproanálisis', unidad: '', tipo: 'texto', grupo: 'Examen Microscópico' }
    ]
};
// A continuación se presentan exámenes detallados adicionales.
window.App.examenesDetallados.depuracion_creatinina = {
    nombre: 'Depuración de Creatinina',
    items: [
        { id: 'creatinina_orina_24h', nombre: 'Creatinina en Orina 24h', unidad: 'mg/24h', tipo: 'texto', grupo: 'Orina 24h' },
        { id: 'acido_urico_orina_24h', nombre: 'Ácido Úrico en Orina 24h', unidad: 'mg/24h', tipo: 'texto', grupo: 'Orina 24h' },
        { id: 'fosforo_orina_24h', nombre: 'Fósforo en Orina 24h', unidad: 'mg/24h', tipo: 'texto', grupo: 'Orina 24h' },
        { id: 'calcio_orina_24h', nombre: 'Calcio en Orina 24h', unidad: 'mg/24h', tipo: 'texto', grupo: 'Orina 24h' },
        { id: 'creatinina_sangre', nombre: 'Creatinina en Sangre', unidad: 'mg/dL', refMin: 0.7, refMax: 1.3, grupo: 'Sangre' },
        { id: 'depuracion_valor', nombre: 'Depuración (Calculada)', unidad: 'mL/min/1.73m²', tipo: 'texto', grupo: 'Resultado' }
    ]
};

/**
 * Examen Directo de Heces.
 *
 * Los ids son las claves que escribe `forms/heces-form.js` en el formulario, por eso
 * deben mantenerse alineados con ese módulo. `grupo` genera los subtítulos
 * Macroscópico / Microscópico del reporte.
 * `area` fija la categoría en SQLite; el examen ya existe en `catalogo-base.js`
 * con tipo `heces`, así que la fila de `examenes` no se duplica.
 */
window.App.examenesDetallados.examen_heces = {
    nombre: 'Examen Directo de Heces',
    items: [
        { id: 'colorHeces', nombre: 'Color', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Marrón', 'Amarillo', 'Rojo', 'Negro', 'Verde'], grupo: 'Examen Macroscópico' },
        { id: 'aspectoHeces', nombre: 'Aspecto', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Homogéneo', 'Heterogéneo'], grupo: 'Examen Macroscópico' },
        { id: 'consistencia', nombre: 'Consistencia', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Líquidas', 'Blandas', 'Pastosa', 'Duras'], refTexto: 'Blandas/Pastosas', grupo: 'Examen Macroscópico' },
        { id: 'restosAlimentos', nombre: 'Restos de Alimentos', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], grupo: 'Examen Macroscópico' },
        { id: 'mocoFecal', nombre: 'Moco', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], refTexto: 'Ausente', grupo: 'Examen Macroscópico' },
        { id: 'sangreHeces', nombre: 'Sangre', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], refTexto: 'Ausente', grupo: 'Examen Macroscópico' },
        { id: 'reaccion', nombre: 'Reacción', area: 'Coproanálisis', unidad: '', tipo: 'seleccion_unica', opciones: ['Ácida', 'Alcalina', 'Neutra'], grupo: 'Examen Macroscópico' },
        { id: 'eritrocitosHeces', nombre: 'Eritrocitos', area: 'Coproanálisis', unidad: '', tipo: 'texto', refTexto: '0 xcpo', grupo: 'Examen Microscópico' },
        { id: 'leucocitosHeces', nombre: 'Leucocitos', area: 'Coproanálisis', unidad: '', tipo: 'texto', refTexto: '0 xcpo', grupo: 'Examen Microscópico' },
        { id: 'cantidadParasitos', nombre: 'Cantidad de parásitos', area: 'Coproanálisis', unidad: '', tipo: 'texto', placeholder: 'Ej. 1-2 xcpo', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'helmintosParasitos', nombre: 'Helmintos', area: 'Coproanálisis', unidad: '', tipo: 'lista', placeholder: 'Ej. Ascaris lumbricoides', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'protozoariosParasitos', nombre: 'Protozoarios', area: 'Coproanálisis', unidad: '', tipo: 'lista', placeholder: 'Ej. Giardia lamblia', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'otrosHeces', nombre: 'Otros', area: 'Coproanálisis', unidad: '', tipo: 'texto', grupo: 'Examen Microscópico' }
    ]
};

/**
 * Antibiograma: panel de antibióticos y sus opciones de lectura.
 *
 * El examen ya existe en `catalogo-base.js` con tipo `antibiograma`, y como
 * `catalogo-base.js` se procesa antes que este archivo, la fila de `examenes`
 * conserva su tipo y su `tipo_formulario`. Cada antibiótico es un parámetro de
 * `parametros_examen`, así que el panel se edita desde el administrador del
 * catálogo sin tocar el frontend. La CMI es un valor que captura el laboratorio
 * en el formulario, por lo que no se siembra aquí.
 */
window.App.examenesDetallados.antibiograma = {
    nombre: 'Antibiograma',
    items: [
        { id: 'ampicilina', nombre: 'Ampicilina', area: 'Bacteriología', tipo: 'seleccion_unica', grupo: 'Antibióticos', opciones: ['Sensible', 'Resistente', 'Intermedio'], valorDefecto: 'Resistente' },
        { id: 'amoxicilina_acido_clavulanico', nombre: 'Amoxicilina/Ácido Clavulánico', area: 'Bacteriología', tipo: 'seleccion_unica', grupo: 'Antibióticos', opciones: ['Sensible', 'Resistente', 'Intermedio'], valorDefecto: 'Sensible' },
        { id: 'cefazolina', nombre: 'Cefazolina', area: 'Bacteriología', tipo: 'seleccion_unica', grupo: 'Antibióticos', opciones: ['Sensible', 'Resistente', 'Intermedio'], valorDefecto: 'Sensible' },
        { id: 'ceftriaxona', nombre: 'Ceftriaxona', area: 'Bacteriología', tipo: 'seleccion_unica', grupo: 'Antibióticos', opciones: ['Sensible', 'Resistente', 'Intermedio'], valorDefecto: 'Sensible' },
        { id: 'ciprofloxacina', nombre: 'Ciprofloxacina', area: 'Bacteriología', tipo: 'seleccion_unica', grupo: 'Antibióticos', opciones: ['Sensible', 'Resistente', 'Intermedio'], valorDefecto: 'Resistente' },
        { id: 'nitrofurantoina', nombre: 'Nitrofurantoína', area: 'Bacteriología', tipo: 'seleccion_unica', grupo: 'Antibióticos', opciones: ['Sensible', 'Resistente', 'Intermedio'], valorDefecto: 'Sensible' },
        { id: 'fosfomicina', nombre: 'Fosfomicina', area: 'Bacteriología', tipo: 'seleccion_unica', grupo: 'Antibióticos', opciones: ['Sensible', 'Resistente', 'Intermedio'], valorDefecto: 'Sensible' },
        { id: 'trimetoprima_sulfametoxazol', nombre: 'Trimetoprima/Sulfametoxazol', area: 'Bacteriología', tipo: 'seleccion_unica', grupo: 'Antibióticos', opciones: ['Sensible', 'Resistente', 'Intermedio'], valorDefecto: 'Resistente' }
    ]
};
