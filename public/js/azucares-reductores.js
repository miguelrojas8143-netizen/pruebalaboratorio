(function() {
    'use strict';

    var examenEditandoId = null;

    function obtenerFilasGuardadas(resultado) {
        if (!resultado) return [];
        if (typeof resultado !== 'string') {
            return resultado && Array.isArray(resultado.azucares) ? resultado.azucares : [];
        }

        var texto = resultado.trim();
        if (!texto) return [];
        if (texto.charAt(0) !== '{' && texto.charAt(0) !== '[') {
            return [{ nombre: '', resultado: texto }];
        }

        var datos = JSON.parse(texto);
        if (Array.isArray(datos)) return datos;
        if (datos && Array.isArray(datos.azucares)) return datos.azucares;
        return [];
    }

    function agregarFilaAzucar(valores) {
        var cuerpo = document.getElementById('azucaresReductoresTablaBody');
        if (!cuerpo) return;

        valores = valores || {};
        var fila = document.createElement('tr');
        var celdaNombre = document.createElement('td');
        var grupoNombre = document.createElement('div');
        grupoNombre.className = 'input-group input-group-sm';

        var nombre = document.createElement('input');
        nombre.type = 'text';
        nombre.className = 'form-control azucar-reductor-nombre';
        nombre.placeholder = 'Ej.: Glucosa';
        nombre.setAttribute('aria-label', 'Nombre del azúcar reductor');
        nombre.value = valores.nombre == null ? '' : String(valores.nombre);

        var eliminar = document.createElement('button');
        eliminar.type = 'button';
        eliminar.className = 'btn btn-outline-danger';
        eliminar.title = 'Eliminar azúcar reductor';
        eliminar.setAttribute('aria-label', 'Eliminar azúcar reductor');
        eliminar.innerHTML = '<i class="bi bi-trash" aria-hidden="true"></i>';
        eliminar.addEventListener('click', function() {
            fila.remove();
        });

        grupoNombre.appendChild(nombre);
        grupoNombre.appendChild(eliminar);
        celdaNombre.appendChild(grupoNombre);

        var celdaResultado = document.createElement('td');
        var resultado = document.createElement('select');
        resultado.className = 'form-select form-select-sm azucar-reductor-resultado';
        resultado.setAttribute('aria-label', 'Resultado del azúcar reductor');
        ['Positivo', 'Negativo'].forEach(function(opcion) {
            var opt = document.createElement('option');
            opt.value = opcion;
            opt.textContent = opcion;
            resultado.appendChild(opt);
        });
        resultado.value = valores.resultado == null ? 'Negativo' : String(valores.resultado);
        celdaResultado.appendChild(resultado);

        fila.appendChild(celdaNombre);
        fila.appendChild(celdaResultado);
        cuerpo.appendChild(fila);
    }

    window.abrirFormularioAzucaresReductores = function(examenId) {
        var examen = (window.examenesOrden || []).find(function(item) {
            return item.id === examenId || item.examen_id === examenId;
        });
        var formulario = document.getElementById('formularioAzucaresReductores');
        var cuerpo = document.getElementById('azucaresReductoresTablaBody');
        if (!examen || !formulario || !cuerpo) {
            window.Notifications.error('No se pudo abrir el formulario de azúcares reductores.');
            return;
        }

        var filas;
        try {
            filas = obtenerFilasGuardadas(examen.resultado);
        } catch (error) {
            console.error('[AzucaresReductores] No se pudieron leer los datos guardados:', error);
            window.Notifications.error('Los resultados guardados de azúcares reductores no tienen un formato válido.');
            return;
        }

        examenEditandoId = examen.id;
        cuerpo.replaceChildren();
        (filas.length ? filas : [{}]).forEach(agregarFilaAzucar);
        var observaciones = document.getElementById('azucaresReductoresObservaciones');
        if (observaciones) observaciones.value = examen.observaciones || '';
        formulario.style.display = 'block';
        formulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
        var primerCampo = cuerpo.querySelector('.azucar-reductor-nombre');
        if (primerCampo) primerCampo.focus();
    };

    window.agregarAzucarReductor = function() {
        agregarFilaAzucar({});
        var cuerpo = document.getElementById('azucaresReductoresTablaBody');
        var campos = cuerpo && cuerpo.querySelectorAll('.azucar-reductor-nombre');
        if (campos && campos.length) campos[campos.length - 1].focus();
    };

    window.guardarFormularioAzucaresReductores = async function() {
        if (!examenEditandoId) {
            window.Notifications.error('No se pudo identificar el examen de azúcares reductores que se está editando.');
            return;
        }
        var cuerpo = document.getElementById('azucaresReductoresTablaBody');
        var examen = (window.examenesOrden || []).find(function(item) {
            return item.id === examenEditandoId;
        });
        if (!cuerpo || !examen) {
            window.Notifications.error('No se pudieron recopilar los resultados de azúcares reductores.');
            return;
        }

        var azucares = Array.from(cuerpo.querySelectorAll('tr')).map(function(fila) {
            return {
                nombre: fila.querySelector('.azucar-reductor-nombre').value.trim(),
                resultado: fila.querySelector('.azucar-reductor-resultado').value.trim()
            };
        }).filter(function(azucar) {
            return azucar.nombre || azucar.resultado;
        });

        if (azucares.length === 0) {
            window.Notifications.error('Ingrese al menos un azúcar reductor con su resultado.');
            return;
        }

        var campoObservaciones = document.getElementById('azucaresReductoresObservaciones');
        var observaciones = campoObservaciones
            ? campoObservaciones.value.trim()
            : String(examen.observaciones || '');
        var resultado = JSON.stringify({ azucares: azucares });
        var orden = window.pacienteActivo ? window.pacienteActivo.orden : (window.getOrden ? window.getOrden() : '');
        if (!orden) {
            window.Notifications.error('No se pudo determinar la orden para guardar los resultados.');
            return;
        }
        if (!window.api || typeof window.api.guardarPacienteExamenes !== 'function') {
            window.Notifications.error('No está disponible el guardado en la base de datos.');
            return;
        }

        var examenes = (window.examenesOrden || []).map(function(item) {
            if (item.id !== examenEditandoId) return item;
            return Object.assign({}, item, {
                tipo: 'azucares_reductores',
                tipoFormulario: 'azucares_reductores',
                resultado: resultado,
                observaciones: observaciones
            });
        });

        try {
            var guardado = await window.api.guardarPacienteExamenes(orden, examenes);
            if (!guardado || !guardado.success) {
                throw new Error((guardado && guardado.error) || 'No se pudieron guardar los resultados.');
            }
        } catch (error) {
            window.Notifications.error('Error al guardar los azúcares reductores: ' + error.message);
            return;
        }

        examen.tipoFormulario = 'azucares_reductores';
        examen.tipo = 'azucares_reductores';
        examen.resultado = resultado;
        examen.observaciones = observaciones;
        window.examenesOrden = examenes;
        if (window.pacienteActivo) {
            window.pacienteActivo.examenes = JSON.parse(JSON.stringify(examenes));
        }
        examenEditandoId = null;
        document.getElementById('formularioAzucaresReductores').style.display = 'none';
        window.renderizarTablaExamenes();
        window.Notifications.success('Azúcares reductores guardados correctamente.');
    };

    window.cerrarFormularioAzucaresReductores = function() {
        var formulario = document.getElementById('formularioAzucaresReductores');
        if (formulario) formulario.style.display = 'none';
        examenEditandoId = null;
    };
})();
