(function() {
    'use strict';

    function obtenerExamenes() {
        var examenes = window.examenesOrden || [];
        return {
            abo: examenes.find(function(e) { return e.id === 'grupo_sanguineo_abo'; }),
            rh: examenes.find(function(e) { return e.id === 'factor_rh'; })
        };
    }

    window.abrirFormularioTipoSanguineo = function() {
        var examenes = obtenerExamenes();
        var form = document.getElementById('formularioTipoSanguineo');
        if (!form) return;

        if (!examenes.abo || !examenes.rh) {
            var catalogo = typeof window.obtenerCatalogo === 'function' ? window.obtenerCatalogo() : [];
            ['grupo_sanguineo_abo', 'factor_rh'].forEach(function(id) {
                var existente = (window.examenesOrden || []).find(function(item) { return item.id === id; });
                if (existente) return;
                var datos = catalogo.find(function(item) { return item.id === id; });
                if (!datos) return;
                var nuevo = window.crearExamenDesdeCatalogo(datos);
                nuevo.tipo = 'tipo_sanguineo';
                nuevo.tipoFormulario = 'tipo_sanguineo';
                nuevo.tipoSanguineoCompleto = true;
                nuevo.grupoPerfil = 'Grupo Sanguíneo y Factor Rh';
                window.examenesOrden.push(nuevo);
            });
            examenes = obtenerExamenes();
        }

        if (!examenes.abo || !examenes.rh) {
            window.Notifications.error('No se pudo cargar el grupo sanguíneo y el factor Rh.');
            return;
        }

        document.getElementById('grupoSanguineoSeleccion').value = examenes.abo.resultado || '';
        document.getElementById('factorRhSeleccion').value = examenes.rh.resultado || '';
        var observaciones = document.getElementById('tipoSanguineoObservaciones');
        if (observaciones) {
            var observacionesGuardadas = '';
            var examenCompleto = (window.examenesOrden || []).find(function(examen) {
                return examen.id === 'tipo_sanguineo_completo' || examen.examen_id === 'tipo_sanguineo_completo';
            });
            if (examenCompleto) {
                try {
                    var datosCompleto = typeof examenCompleto.resultado === 'string'
                        ? JSON.parse(examenCompleto.resultado || '{}')
                        : (examenCompleto.resultado || {});
                    observacionesGuardadas = datosCompleto.__observaciones || datosCompleto.observaciones || '';
                } catch (error) {}
            }
            var observacionesLegadas = examenes.abo && examenes.abo.resultadoTipoSanguineo
                ? examenes.abo.resultadoTipoSanguineo.observaciones || examenes.abo.resultadoTipoSanguineo.__observaciones || ''
                : '';
            observaciones.value = observacionesGuardadas || observacionesLegadas || examenes.abo.observaciones || examenes.rh.observaciones || '';
        }
        form.style.display = 'block';
        window.determinarTipoSangre();
    };

    window.guardarFormularioTipoSanguineo = async function() {
        var resultado = window.determinarTipoSangre();
        if (!resultado) {
            window.Notifications.error('Seleccione el grupo sanguíneo y el factor Rh.');
            return;
        }

        var orden = window.pacienteActivo ? window.pacienteActivo.orden : (window.getOrden ? window.getOrden() : '');
        if (!orden || !window.api || typeof window.api.guardarPacienteExamenes !== 'function') {
            window.Notifications.error('No está disponible el guardado en la base de datos.');
            return;
        }

        try {
            var textareaObservaciones = document.getElementById('tipoSanguineoObservaciones');
            var observacionesTexto = textareaObservaciones
                ? String(textareaObservaciones.value || '').replace(/\r\n/g, '\n').trim()
                : '';
            var datosTipoSanguineo = {
                abo: resultado.grupo,
                rh: resultado.factorRh,
                observaciones: observacionesTexto,
                __observaciones: observacionesTexto
            };
            var examenesActualizados = (window.examenesOrden || []).map(function(examen) {
                if (examen.id !== 'grupo_sanguineo_abo' && examen.id !== 'factor_rh') return examen;
                return Object.assign({}, examen, {
                    resultado: examen.id === 'grupo_sanguineo_abo' ? resultado.grupo : resultado.factorRh,
                    observaciones: observacionesTexto,
                    resultadoTipoSanguineo: datosTipoSanguineo
                });
            });
            window.examenesOrden = examenesActualizados;

            var guardado = await window.api.guardarPacienteExamenes(orden, window.examenesOrden);
            if (!guardado || !guardado.success) {
                throw new Error((guardado && guardado.error) || 'No se pudieron guardar los resultados.');
            }
        } catch (error) {
            window.Notifications.error('Error al guardar el grupo sanguíneo: ' + error.message);
            return;
        }

        if (window.pacienteActivo) {
            window.pacienteActivo.examenes = JSON.parse(JSON.stringify(window.examenesOrden));
        }
        window.cerrarFormularioTipoSanguineo();
        if (window.renderizarTablaExamenes) window.renderizarTablaExamenes();
        window.Notifications.success('Grupo sanguíneo y factor Rh guardados correctamente.');
    };

    window.cerrarFormularioTipoSanguineo = function() {
        var form = document.getElementById('formularioTipoSanguineo');
        if (form) form.style.display = 'none';
    };
})();
