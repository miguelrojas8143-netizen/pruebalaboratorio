/**
 * Módulo para cálculos automáticos del perfil lipídico
 *
 * Calcula: VLDL, LDL (Friedewald), No HDL, Relación CT/HDL
 * Rastrea el origen de cada valor (manual vs automático)
 * Genera advertencias cuando el cálculo de LDL no es válido (TG > 400)
 */
(function() {
    'use strict';

    var ORIGEN_MAP = {};      // examenId -> 'manual' | 'automatico'
    var ADVERTENCIAS = [];    // lista de advertencias actuales

    var CAMPOS_CALCULADOS = ['c_vldl', 'colesterol_ldl', 'c_no_hdl', 'relacion_ct_hdl'];
    var CAMPOS_ENTRADA = ['colesterol_total', 'colesterol_hdl', 'trigliceridos'];
    var LIMITE_TRIGLICERIDOS = 400;

    function obtenerValorNumerico(examenesOrden, examenId) {
        var v = obtenerValorSeguro(examenesOrden, examenId);
        if (v === null || v === undefined || v === '') return NaN;
        var num = parseFloat(String(v).replace(',', '.'));
        return isNaN(num) ? NaN : num;
    }

    function obtenerValorSeguro(examenesOrden, examenId) {
        if (typeof window.obtenerValor === 'function') {
            var val = window.obtenerValor(examenesOrden, examenId);
            return isNaN(val) ? null : val;
        }
        var examen = examenesOrden.find(function(e) { return e.id === examenId; });
        if (!examen) return null;
        var resultado = examen.resultado;
        if (resultado === undefined || resultado === null || resultado === '') return null;
        var datos = datosCompuestosDeSeguro(resultado);
        if (datos && datos[examenId] !== undefined) resultado = datos[examenId];
        return resultado;
    }

    function datosCompuestosDeSeguro(resultado) {
        if (resultado && typeof resultado === 'object' && !Array.isArray(resultado)) return resultado;
        if (typeof resultado !== 'string' || resultado.trim().charAt(0) !== '{') return null;
        try {
            var datos = JSON.parse(resultado);
            return datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : null;
        } catch (e) {
            return null;
        }
    }

    function calcularLipidico(examenesOrden) {
        var ct = obtenerValorNumerico(examenesOrden, 'colesterol_total');
        var hdl = obtenerValorNumerico(examenesOrden, 'colesterol_hdl');
        var tg = obtenerValorNumerico(examenesOrden, 'trigliceridos');

        var resultados = {};
        var advertencias = [];

        // VLDL = TG / 5
        if (!isNaN(tg)) {
            resultados['c_vldl'] = (tg / 5).toFixed(2);
        }

        // No HDL = CT - HDL
        if (!isNaN(ct) && !isNaN(hdl)) {
            resultados['c_no_hdl'] = (ct - hdl).toFixed(2);
        }

        // Relación CT/HDL = CT / HDL
        if (!isNaN(ct) && !isNaN(hdl) && hdl > 0) {
            resultados['relacion_ct_hdl'] = (ct / hdl).toFixed(2);
        }

        // LDL = CT - HDL - VLDL (Friedewald, solo si TG <= 400)
        if (!isNaN(ct) && !isNaN(hdl) && !isNaN(tg)) {
            if (tg <= LIMITE_TRIGLICERIDOS) {
                var vdl = tg / 5;
                resultados['colesterol_ldl'] = (ct - hdl - vdl).toFixed(2);
            } else {
                advertencias.push(
                    'Triglicéridos > 400 mg/dL: el LDL calculado por Friedewald no es válido.'
                );
            }
        }

        ADVERTENCIAS = advertencias;
        return { resultados: resultados, advertencias: advertencias };
    }

    window.CalculosLipidico = {
        calcular: calcularLipidico,

        marcarValorManual: function(examenId) {
            ORIGEN_MAP[examenId] = 'manual';
        },

        restaurarValorAutomatico: function(examenId) {
            ORIGEN_MAP[examenId] = 'automatico';
        },

        obtenerOrigen: function(examenId) {
            return ORIGEN_MAP[examenId] || 'automatico';
        },

        obtenerAdvertencias: function() {
            return ADVERTENCIAS.slice();
        },

        esCampoCalculado: function(examenId) {
            return CAMPOS_CALCULADOS.indexOf(examenId) !== -1;
        },

        esCampoEntrada: function(examenId) {
            return CAMPOS_ENTRADA.indexOf(examenId) !== -1;
        }
    };
})();
