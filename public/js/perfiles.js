/**
 * Módulo para gestionar los perfiles de exámenes
 */
window.App = window.App || {};
window.App.perfiles = window.App.perfiles || {};
window.App.examenesNormalesCompuestos = [
    'perfil_secrecion_vaginal',
    'hematologia_completa',
    'bioquimica_preoperatoria',
    'uroanalisis',
    'proteinas_totales_albumina',
    'proteinas_totales_fraccionadas',
    'bilirrubina_total_fraccionada',
    'toxoplasmosis_igm_igg'
];

window.esExamenNormalCompuesto = function(examenId) {
    return window.App.examenesNormalesCompuestos.indexOf(examenId) !== -1;
};



window.App.perfiles.perfil_preoperatorio = {
    id: 'perfil_preoperatorio',
    nombre: 'Perfil Preoperatorio',
    area: 'Perfiles',
    examenes: [
        { id: 'hematologia_completa', nombre: 'Hematología Completa', area: 'Hematología', unidad: '', tipo: 'perfil', grupo: 'Hemograma completo' },
        { id: 'uroanalisis', nombre: 'Examen de Orina', area: 'Uroanálisis', unidad: '', tipo: 'uroanalisis', grupo: 'Examen general de orina' },
        { id: 'tiempo_tromboplastina', nombre: 'Tiempo Parcial de Tromboplastina (T.P.T.)', area: 'Coagulación', unidad: 'seg', refMin: 25, refMax: 35, grupo: 'Coagulación' },
        { id: 'tipo_sanguineo_completo', nombre: 'Grupo Sanguíneo', area: 'Hematología', unidad: '', tipo: 'tipo_sanguineo_completo', grupo: 'Grupo sanguíneo' },
        { id: 'tiempo_protrombina', nombre: 'Tiempo de Protrombina (T.P.)', area: 'Coagulación', unidad: 'seg', refMin: 11, refMax: 13.5, grupo: 'Coagulación' },
        { id: 'creatinina', nombre: 'Creatinina', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 0.6, refMax: 1.2, grupo: 'Bioquímica sanguínea' },
        { id: 'glicemia_basal', nombre: 'Glicemia', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 70, refMax: 100, grupo: 'Bioquímica sanguínea' },
        { id: 'urea', nombre: 'Urea', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 15, refMax: 40, grupo: 'Bioquímica sanguínea' },
        { id: 'hbsag', nombre: 'Antígeno de Superficie', area: 'Inmunología', unidad: '', tipo: 'seleccion_unica', refTexto: 'No reactivo', grupo: 'Serologías' },
        { id: 'hiv', nombre: 'V.I.H.', area: 'Inmunología', unidad: '', tipo: 'seleccion_unica', opciones: ['No reactivo', 'Reactivo', 'Indeterminado'], refTexto: 'No reactivo', grupo: 'Serologías' },
        { id: 'vdrl', nombre: 'V.D.R.L.', area: 'Inmunología', unidad: '', tipo: 'texto', refTexto: 'No reactivo', grupo: 'Serologías' }
    ]
};

window.App.perfiles.perfil_hepatico = {
    id: 'perfil_hepatico',
    nombre: 'Perfil Hepático',
    area: 'Perfiles',
    examenes: [
        { id: 'ggt', nombre: 'G.G.T.', area: 'Química Sanguínea', unidad: 'U/L', refMin: 0, refMax: 50 },
        { id: 'proteinas_totales_albumina', nombre: 'Proteínas Totales y Albúmina', area: 'Química Sanguínea', unidad: '', tipo: 'perfil' },
        { id: 'bilirrubina_total_fraccionada', nombre: 'Bilirrubina Total y Fraccionada', area: 'Química Sanguínea', unidad: '', tipo: 'perfil' },
        { id: 'fosfatasa_alcalina', nombre: 'Fosfatasa Alcalina', area: 'Química Sanguínea', unidad: 'U/L', refMin: 30, refMax: 120 },
        { id: 'tgo', nombre: 'Transaminasas TGO', area: 'Química Sanguínea', unidad: 'U/L', refMin: 5, refMax: 40 },
        { id: 'hematologia_completa', nombre: 'Hematología Completa', area: 'Hematología', unidad: '', tipo: 'perfil' },
        { id: 'tgp', nombre: 'Transaminasas TGP', area: 'Química Sanguínea', unidad: 'U/L', refMin: 7, refMax: 56 },
        { id: 'tiempo_protrombina', nombre: 'Tiempo de Protrombina (T.P.)', area: 'Coagulación', unidad: 'seg', refMin: 11, refMax: 13.5 },
        { id: 'trigliceridos', nombre: 'Triglicéridos', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 0, refMax: 160 },
        { id: 'ldh', nombre: 'Deshidrogenasa Láctica', area: 'Química Sanguínea', unidad: 'U/L', refMin: 200, refMax: 480 }
    ]
};
window.App.perfiles.perfil_prenatal = {
    id: 'perfil_prenatal',
    nombre: 'Perfil Pre-Natal',
    area: 'Perfiles',
    examenes: [
        { id: 'hematologia_completa', nombre: 'Hematología Completa', area: 'Hematología', unidad: '', tipo: 'perfil' },
        { id: 'tipo_sanguineo_completo', nombre: 'Grupo Sanguíneo y Factor Rh', area: 'Hematología', unidad: '', tipo: 'tipo_sanguineo_completo' },
        { id: 'glicemia_basal', nombre: 'Glicemia', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 70, refMax: 100 },
        { id: 'vdrl', nombre: 'V.D.R.L.', area: 'Inmunología', unidad: '', tipo: 'texto' },
        { id: 'examen_orina', nombre: 'Examen de Orina', area: 'Uroanálisis', unidad: '', tipo: 'uroanalisis' },
        { id: 'toxoplasmosis_igm_igg', nombre: 'Toxoplasmosis (IgG/IgM)', area: 'Inmunología', unidad: '', tipo: 'perfil' },
        { id: 'hiv', nombre: 'H.I.V.', area: 'Inmunología', unidad: '', tipo: 'texto' },
        { id: 'creatinina', nombre: 'Creatinina', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 0.6, refMax: 1.2 },
        { id: 'urea', nombre: 'Urea', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 15, refMax: 40 },
        { id: 'hbsag', nombre: 'Antígeno de Superficie', area: 'Inmunología', unidad: '', tipo: 'texto' }
    ]
};
window.App.perfiles.perfil_pediatrico = {
    id: 'perfil_pediatrico',
    nombre: 'Perfil Pediátrico',
    area: 'Perfiles',
    examenes: [
        { id: 'hematologia_completa', nombre: 'Hematología Completa', area: 'Hematología', unidad: '', tipo: 'perfil', grupo: 'Hematología' },
        { id: 'creatinina', nombre: 'Creatinina', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 0.6, refMax: 1.2, grupo: 'Química Sanguínea' },
        { id: 'glicemia_basal', nombre: 'Glicemia', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 70, refMax: 100, grupo: 'Química Sanguínea' },
        { id: 'tipo_sanguineo_completo', nombre: 'Grupo Sanguíneo y Factor Rh', area: 'Hematología', unidad: '', tipo: 'tipo_sanguineo_completo', grupo: 'Grupo Sanguíneo y Factor Rh' },
        { id: 'asto', nombre: 'ASTO', area: 'Inmunología', unidad: 'UI/mL', refMin: 0, refMax: 200, grupo: 'Inmunología' },
        { id: 'examen_heces', nombre: 'Heces', area: 'Coproanálisis', unidad: '', tipo: 'heces', grupo: 'Coproanálisis' },
        { id: 'examen_orina', nombre: 'Orina', area: 'Uroanálisis', unidad: '', tipo: 'uroanalisis', grupo: 'Uroanálisis' },
        { id: 'urea', nombre: 'Urea', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 15, refMax: 40, grupo: 'Química Sanguínea' }
    ]
};
window.App.perfiles.perfil_reumatoide = {
    id: 'perfil_reumatoide',
    nombre: 'Perfil Reumatoide',
    area: 'Perfiles',
    examenes: [
        { id: 'hematologia_completa', nombre: 'Hematología Completa', area: 'Hematología', unidad: '', tipo: 'perfil' },
        { id: 'factor_reumatoide', nombre: 'R.A. Test', area: 'Inmunología', unidad: 'UI/mL', refMin: 0, refMax: 14 },
        { id: 'vsg', nombre: 'V.S.G.', area: 'Hematología', unidad: 'mm/h', refMin: 0, refMax: 20 },
        { id: 'vdrl', nombre: 'V.D.R.L.', area: 'Inmunología', unidad: '', tipo: 'texto' },
        { id: 'proteina_c_reactiva', nombre: 'Proteína C Reactiva', area: 'Inmunología', unidad: 'mg/L', refMin: 0, refMax: 5 },
        { id: 'asto', nombre: 'ASTO', area: 'Inmunología', unidad: 'UI/mL', refMin: 0, refMax: 200 },
        { id: 'acido_urico', nombre: 'Ácido Úrico', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 3.5, refMax: 6.5 }
    ]
};
window.App.perfiles.perfil_febril = {
    id: 'perfil_febril',
    nombre: 'Perfil Febril',
    area: 'Perfiles',
    examenes: [
        { id: 'hematologia_completa', nombre: 'Hematología Completa', area: 'Hematología', unidad: '', tipo: 'perfil' },
        { id: 'mono_test', nombre: 'Mono Test', area: 'Inmunología', unidad: '', tipo: 'seleccion_unica', opciones: ['Positivo', 'Negativo'] },
        { id: 'antigenos_febriles', nombre: 'Antígenos Febriles (Widal)', area: 'Inmunología', unidad: '', tipo: 'texto' },
        { id: 'vsg', nombre: 'V.S.G.', area: 'Hematología', unidad: 'mm/h', refMin: 3, refMax: 20 },
        { id: 'asto', nombre: 'ASTO', area: 'Inmunología', unidad: 'UI/mL', refMin: 0, refMax: 200 },
        { id: 'examen_orina', nombre: 'Orina', area: 'Uroanálisis', unidad: '', tipo: 'uroanalisis' },
        { id: 'proteina_c_reactiva', nombre: 'Proteína C Reactiva', area: 'Inmunología', unidad: 'mg/L', refMin: 0, refMax: 5 }
    ]
};
window.App.perfiles.perfil_veinte = {
    id: 'perfil_veinte',
    nombre: 'Perfil Veinte',
    area: 'Perfiles',
    examenes: [
        { id: 'hematologia_completa', nombre: 'Hematología Completa', area: 'Hematología', unidad: '', tipo: 'perfil', grupo: 'Hematología Completa' },
        { id: 'trigliceridos', nombre: 'Triglicéridos', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 0, refMax: 160, grupo: 'Triglicéridos' },
        { id: 'colesterol_total', nombre: 'Colesterol Total', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 0, refMax: 200, grupo: 'Colesterol Total y Fraccionado' },
        { id: 'colesterol_hdl', nombre: 'Colesterol HDL', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 40, refMax: 60, grupo: 'Colesterol Total y Fraccionado' },
        { id: 'colesterol_ldl', nombre: 'Colesterol LDL', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 0, refMax: 120, grupo: 'Colesterol Total y Fraccionado' },
        { id: 'glicemia_basal', nombre: 'Glicemia', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 70, refMax: 100, grupo: 'Glicemia' },
        { id: 'calcio', nombre: 'Calcio', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 8.5, refMax: 10.5, grupo: 'Calcio - Fósforo' },
        { id: 'fosforo', nombre: 'Fósforo', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 2.9, refMax: 4.7, grupo: 'Calcio - Fósforo' },
        { id: 'acido_urico', nombre: 'Ácido Úrico', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 3.5, refMax: 6.5, grupo: 'Ácido Úrico' },
        { id: 'creatinina', nombre: 'Creatinina', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 0.6, refMax: 1.2, grupo: 'Creatinina' },
        { id: 'urea', nombre: 'Urea', area: 'Química Sanguínea', unidad: 'mg/dL', refMin: 15, refMax: 40, grupo: 'Urea' },
        { id: 'tgo', nombre: 'TGO', area: 'Química Sanguínea', unidad: 'U/L', refMin: 5, refMax: 40, grupo: 'TGO y TGP' },
        { id: 'tgp', nombre: 'TGP', area: 'Química Sanguínea', unidad: 'U/L', refMin: 7, refMax: 56, grupo: 'TGO y TGP' },
        { id: 'examen_orina', nombre: 'Orina', area: 'Uroanálisis', unidad: '', tipo: 'uroanalisis', grupo: 'Orina y Heces' },
        { id: 'examen_heces', nombre: 'Heces', area: 'Coproanálisis', unidad: '', tipo: 'heces', grupo: 'Orina y Heces' }
    ]
};

window.App.perfiles.perfil_secrecion_vaginal = {
    id: 'perfil_secrecion_vaginal',
    nombre: 'Secreción Vaginal',
    area: 'Perfiles',
    examenes: [
        { id: 'trofozoitos_trichomonas', nombre: 'Trofozoitos de Trichomonas vaginalis', area: 'Secreción Vaginal', tipo: 'seleccion_unica', grupo: 'Examen Directo' },
        { id: 'elementos_micoticos_directo', nombre: 'Elementos Micóticos', area: 'Secreción Vaginal', tipo: 'seleccion_unica', grupo: 'Examen Directo' },
        { id: 'pmn_directo', nombre: 'Polimorfonucleares (PMN)', area: 'Secreción Vaginal', tipo: 'seleccion_unica', grupo: 'Examen Directo' },
        { id: 'celulas_clave_directo', nombre: 'Células Clave', area: 'Secreción Vaginal', tipo: 'seleccion_unica', grupo: 'Examen Directo' },
        { id: 'hematies_directo', nombre: 'Hematíes', area: 'Secreción Vaginal', tipo: 'seleccion_unica', grupo: 'Examen Directo' },
        { id: 'bacterias_gram', nombre: 'Bacterias (Gram)', area: 'Secreción Vaginal', tipo: 'multiselect_cantidad', grupo: 'Coloración de Gram' },
        { id: 'elementos_micoticos_gram', nombre: 'Elementos Micóticos', area: 'Secreción Vaginal', tipo: 'multiselect_cantidad', grupo: 'Coloración de Gram' },
        { id: 'pmn_gram', nombre: 'Polimorfonucleares (PMN)', area: 'Secreción Vaginal', tipo: 'seleccion_unica', grupo: 'Coloración de Gram' },
        { id: 'celulas_clave_gram', nombre: 'Células Clave', area: 'Secreción Vaginal', tipo: 'seleccion_unica', grupo: 'Coloración de Gram' },
        { id: 'interpretacion_nugent', nombre: 'Interpretación según Criterios de Nugent', area: 'Secreción Vaginal', tipo: 'seleccion_unica', grupo: 'Coloración de Gram' },
        { id: 'notas_frotis', nombre: 'Notas y Observaciones (Frotis)', area: 'Secreción Vaginal', tipo: 'texto' }
    ]
};

window.App.perfiles.hematologia_completa = {
    id: 'hematologia_completa',
    nombre: 'Hematología Completa',
    area: 'Hematología',
    examenes: [
        { id: 'globulos_blancos', nombre: 'Glóbulos Blancos', area: 'Hematología', unidad: 'x10³/µL', refMin: 4.0, refMax: 10.0, grupo: 'Absolutos' },
        { id: 'neutrofilos_num', nombre: 'Neutrófilos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 2.0, refMax: 7.0, tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'linfocitos_num', nombre: 'Linfocitos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 1.0, refMax: 7.0, refTexto: 'A: 1.0-4.0; N: <7.0', tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'eosinofilos_num', nombre: 'Eosinófilos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 0.0, refMax: 0.85, refTexto: 'A <0.45 ; N: <0.85', tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'monocitos_num', nombre: 'Monocitos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 0.0, refMax: 0.8, refTexto: '<0.8', tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'basofilos_num', nombre: 'Basófilos #', area: 'Hematología', unidad: 'x10³/µL', refMin: 0.0, refMax: 0.15, refTexto: '<0.15', tipo: 'calculado', grupo: 'Absolutos' },
        { id: 'neutrofilos_por', nombre: 'Neutrófilos %', area: 'Hematología', unidad: '%', refMin: 0, refMax: 0, tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'linfocitos_por', nombre: 'Linfocitos %', area: 'Hematología', unidad: '%', refMin: 0, refMax: 0, tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'eosinofilos_por', nombre: 'Eosinófilos %', area: 'Hematología', unidad: '%', refMin: 0, refMax: 0, tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'monocitos_por', nombre: 'Monocitos %', area: 'Hematología', unidad: '%', refMin: 0, refMax: 0, tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'basofilos_por', nombre: 'Basófilos %', area: 'Hematología', unidad: '%', refMin: 0, refMax: 0, tipo: 'texto', grupo: 'Porcentuales' },
        { id: 'globulos_rojos', nombre: 'Glóbulos Rojos', area: 'Hematología', unidad: 'x10⁶/µL', refMin: 4.5, refMax: 5.5, grupo: 'Hemograma' },
        { id: 'hemoglobina', nombre: 'Hemoglobina', area: 'Hematología', unidad: 'g/dL', refMin: 12.0, refMax: 18.0, refTexto: 'F: 12.0-16.0; M: 13.0-18.0', grupo: 'Hemograma' },
        { id: 'hematocrito', nombre: 'Hematocrito', area: 'Hematología', unidad: '%', refMin: 38.0, refMax: 54.0, grupo: 'Hemograma' },
        { id: 'vcm', nombre: 'V.C.M.', area: 'Hematología', unidad: 'fL', refMin: 80, refMax: 100, grupo: 'Hemograma' },
        { id: 'hcm', nombre: 'H.C.M.', area: 'Hematología', unidad: 'pg', refMin: 26, refMax: 34, grupo: 'Hemograma' },
        { id: 'chcm', nombre: 'C.H.C.M.', area: 'Hematología', unidad: 'g/dL', refMin: 32, refMax: 36, grupo: 'Hemograma' },
        { id: 'rdw_cv', nombre: 'RDW-CV', area: 'Hematología', unidad: '%', refMin: 0, refMax: 15.1, refTexto: '<15.1', grupo: 'Hemograma' },
        { id: 'plaquetas', nombre: 'Plaquetas', area: 'Hematología', unidad: 'x10³/µL', refMin: 150, refMax: 450, grupo: 'Hemograma' },
        { id: 'vpm', nombre: 'V.P.M.', area: 'Hematología', unidad: 'fL', refMin: 6.5, refMax: 13.5, grupo: 'Hemograma' },
        { id: 'pdw', nombre: 'P.D.W.', area: 'Hematología', unidad: '%', refMin: 0, refMax: 16.8, refTexto: '<16.8', grupo: 'Hemograma' },
        { id: 'plcr', nombre: 'P.LCR', area: 'Hematología', unidad: '%', refMin: 0, refMax: 42.3, refTexto: '<42.3', grupo: 'Hemograma' }
    ]
};


// Sección de perfiles de Uroanálisis

window.App.perfiles.uroanalisis = {
    id: 'uroanalisis',
    nombre: 'Uroanálisis',
    area: 'Uroanálisis',
    examenes: [
        { id: 'uroanalisis', nombre: 'Uroanálisis', area: 'Uroanálisis', unidad: '', tipo: 'uroanalisis' }
    ]
};
