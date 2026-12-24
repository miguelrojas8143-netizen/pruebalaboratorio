/**
 * Módulo para realizar cálculos automáticos de exámenes de laboratorio
 * 
 * Este módulo contiene funciones para calcular automáticamente los resultados de ciertos exámenes
 * de laboratorio basándose en los valores de entrada proporcionados por otros exámenes.
 */
(function() {
    'use strict';

    var GRUPOS_CALCULO = {};
    var CAMPOS_ENTRADA_LIPIDICO = ['colesterol_total', 'colesterol_hdl', 'trigliceridos'];

    if (window.App && window.App.calculos) {
        Object.keys(window.App.calculos).forEach(function(key) {
            if (key !== 'examenes') {
                GRUPOS_CALCULO[key] = window.App.calculos[key];
            }
        });
    }

    if (!GRUPOS_CALCULO.hematologia_absolutos) {
        GRUPOS_CALCULO.hematologia_absolutos = {
            nombre: 'Hematología - Valores Absolutos',
            entradas: ['globulos_blancos', 'neutrofilos_por', 'linfocitos_por', 'eosinofilos_por', 'monocitos_por', 'basofilos_por'],
            salidas: ['neutrofilos_num', 'linfocitos_num', 'eosinofilos_num', 'monocitos_num', 'basofilos_num'],
            calcular: function(examenesOrden) {
                var gb = obtenerValor(examenesOrden, 'globulos_blancos');
                if (isNaN(gb) || gb === 0) return null;
                var porcentajes = ['neutrofilos', 'linfocitos', 'eosinofilos', 'monocitos', 'basofilos'];
                var resultados = {};
                porcentajes.forEach(function(nombre) {
                    var porcentaje = obtenerValor(examenesOrden, nombre + '_por');
                    if (!isNaN(porcentaje)) {
                        resultados[nombre + '_num'] = (gb * porcentaje) / 100;
                    }
                });
                return Object.keys(resultados).length > 0 ? resultados : null;
            }
        };
    }

    if (!GRUPOS_CALCULO.psa) {
        GRUPOS_CALCULO.psa = {
            nombre: 'PSA',
            entradas: ['psa_total', 'psa_libre'],
            salidas: ['psa_relacion'],
            calcular: function(examenesOrden) {
                var total = obtenerValor(examenesOrden, 'psa_total');
                var libre = obtenerValor(examenesOrden, 'psa_libre');
                if (isNaN(total) || isNaN(libre) || total <= 0) return null;
                var relacion = (libre / total) * 100;
                return { psa_relacion: relacion };
            }
        };
    }
// Función para obtener el valor de un examen
 // Si el examen no tiene un resultado directo, busca en el perfil correspondiente
    function datosCompuestosDe(resultado) {
        if (resultado && typeof resultado === 'object' && !Array.isArray(resultado)) {
            return resultado;
        }
        if (typeof resultado !== 'string' || resultado.trim().charAt(0) !== '{') return null;
        try {
            var datos = JSON.parse(resultado);
            return datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : null;
        } catch (e) {
            return null;
        }
    }

    function obtenerValor(examenesOrden, examenId) {
        var examen = examenesOrden.find(function(e) { return e.id === examenId; });
        var resultado = examen && examen.resultado;
        var datosCompuestos = datosCompuestosDe(resultado);
        if (datosCompuestos) {
            resultado = datosCompuestos[examenId];
        } else if (resultado === undefined || resultado === null || resultado === '') {
            var perfil = examenesOrden.find(function(e) {
                return e.tipo === 'perfil' && datosCompuestosDe(e.resultado) &&
                    datosCompuestosDe(e.resultado)[examenId] !== undefined;
            });
            if (perfil) resultado = datosCompuestosDe(perfil.resultado)[examenId];
        }
        if (resultado === undefined || resultado === null || resultado === '') return NaN;
        var valor = parseFloat(String(resultado).replace(',', '.'));
        return isNaN(valor) ? NaN : valor;
    }
//  Función para guardar el valor calculado de un examen
    function guardarValor(examenesOrden, examenId, valorFormateado, entradas) {
        var examen = examenesOrden.find(function(e) { return e.id === examenId; });
        if (examen) {
            var datosCompuestos = datosCompuestosDe(examen.resultado);
            if (examen.tipo === 'perfil' || datosCompuestos) {
                datosCompuestos = datosCompuestos || {};
                datosCompuestos[examenId] = valorFormateado;
                examen.resultado = JSON.stringify(datosCompuestos);
            } else {
                examen.resultado = valorFormateado;
            }
            examen.esCalculado = true;
            return true;
        }

        var perfil = examenesOrden.find(function(e) {
            var datos = datosCompuestosDe(e.resultado);
            return e.tipo === 'perfil' && datos && (entradas || []).some(function(entradaId) {
                return datos[entradaId] !== undefined;
            });
        });
        if (!perfil) return false;
        var valoresPerfil = datosCompuestosDe(perfil.resultado);
        valoresPerfil[examenId] = valorFormateado;
        perfil.resultado = JSON.stringify(valoresPerfil);
        perfil.esCalculado = true;
        return true;
    }
 // Función para ejecutar los cálculos automáticos de todos los grupos definidos
   // Compara los resultados calculados con los valores actuales y actualiza si hay cambios
    window.ejecutarCalculosAutomaticos = function() {
        var examenesOrden = window.examenesOrden || [];
        if (examenesOrden.length === 0) return;
        var cambios = {};
        Object.keys(GRUPOS_CALCULO).forEach(function(grupoKey) {
            var grupo = GRUPOS_CALCULO[grupoKey];
            var resultados = grupo.calcular(examenesOrden);
            if (resultados) {
                Object.keys(resultados).forEach(function(salidaId) {
                    var examen = examenesOrden.find(function(e) { return e.id === salidaId; });
                    var resultadoActual = examen ? examen.resultado : obtenerValorGuardado(examenesOrden, salidaId);
                    var nuevoValor = resultados[salidaId];
                    var valorFormateado = typeof nuevoValor === 'number' ? nuevoValor.toFixed(2) : nuevoValor;
                    if (String(resultadoActual || '') !== String(valorFormateado)) {
                        if (guardarValor(examenesOrden, salidaId, valorFormateado, grupo.entradas)) {
                            cambios[salidaId] = valorFormateado;
                        }
                    }
            });
        }
    });
    // Cálculos del perfil lipídico (VLDL, LDL Friedewald, No HDL, Relación CT/HDL)
    if (window.CalculosLipidico) {
        var lipidico = window.CalculosLipidico.calcular(examenesOrden);
        if (lipidico && lipidico.resultados) {
            Object.keys(lipidico.resultados).forEach(function(salidaId) {
                var origen = window.CalculosLipidico.obtenerOrigen(salidaId);
                if (origen === 'manual') return;
                var examen = examenesOrden.find(function(e) { return e.id === salidaId; });
                var resultadoActual = examen ? examen.resultado : obtenerValorGuardado(examenesOrden, salidaId);
                var nuevoValor = lipidico.resultados[salidaId];
                var valorFormateado = String(nuevoValor);
                if (String(resultadoActual || '') !== valorFormateado) {
                    if (guardarValor(examenesOrden, salidaId, valorFormateado, CAMPOS_ENTRADA_LIPIDICO)) {
                        cambios[salidaId] = valorFormateado;
                        window.CalculosLipidico.restaurarValorAutomatico(salidaId);
                    }
                }
            });
        }
    }
    var clavesCambio = Object.keys(cambios);
        if (clavesCambio.length > 0) {
            if (window.actualizarCeldasCalculadas) {
                window.actualizarCeldasCalculadas(cambios);
            } else if (window.renderizarTablaExamenes) {
                window.renderizarTablaExamenes();
            }
        }
    };
   // Función para obtener el valor guardado de un examen, ya sea directamente o desde un perfil
    function obtenerValorGuardado(examenesOrden, examenId) {
        var examen = examenesOrden.find(function(e) { return e.id === examenId; });
        if (examen) {
            var valores = datosCompuestosDe(examen.resultado);
            return valores ? valores[examenId] || '' : examen.resultado;
        }
        var perfil = examenesOrden.find(function(e) {
            return e.tipo === 'perfil' && datosCompuestosDe(e.resultado) &&
                datosCompuestosDe(e.resultado)[examenId] !== undefined;
        });
        if (!perfil) return '';
        return datosCompuestosDe(perfil.resultado)[examenId] || '';
    }

})();
