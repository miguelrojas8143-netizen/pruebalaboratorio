(function() {
    'use strict';
    var LeucogramaFecalModule = {
        renderFormulario: function(container) {
            if (!container) return false;
            container.innerHTML = '<h6 class="fw-bold text-primary mt-2 mb-2">Leucograma Fecal</h6>' +
                '<div class="row g-2">' +
                '<div class="col-6"><label for="lf-poli" class="form-label fw-semibold small">Polimorfonucleares:</label><input id="lf-poli" type="number" min="0" max="100" step="any" class="form-control form-control-sm"></div>' +
                '<div class="col-6"><label for="lf-mono" class="form-label fw-semibold small">Mononucleares:</label><input id="lf-mono" type="number" min="0" max="100" step="any" class="form-control form-control-sm"></div>' +
                '<div class="col-12 mt-3"><label for="lf-observaciones" class="form-label fw-semibold">OBSERVACIONES</label><textarea id="lf-observaciones" class="form-control" rows="3" placeholder="Escriba las observaciones del bioanalista..."></textarea></div>' +
                '<div class="col-12"><small id="lf-error" class="text-danger d-none">Ingrese porcentajes entre 0 y 100 cuya suma sea 100%.</small></div>' +
                '</div>';
            return true;
        },
        abrirFormulario: function(examenId) {
            var examen = (window.examenesOrden || []).find(function(item) {
                return item.id === examenId || item.examen_id === examenId;
            });
            var modal = document.getElementById('modalItemsExamen');
            var body = document.getElementById('modalItemsExamenBody');
            var titulo = document.getElementById('modalItemsExamenTitulo');
            if (!examen || !modal || !body || !titulo) return false;

            titulo.textContent = examen.nombre || 'Leucograma Fecal';
            if (!this.renderFormulario(body)) return false;
            var datos = {};
            if (examen.resultado && typeof examen.resultado === 'object' && !Array.isArray(examen.resultado)) {
                datos = examen.resultado;
            } else if (typeof examen.resultado === 'string' && examen.resultado.trim().charAt(0) === '{') {
                try {
                    datos = JSON.parse(examen.resultado);
                } catch (error) {
                    datos = {};
                }
            }
            this.cargarDatos(datos, examen.observaciones);
            modal.classList.remove('modal-editor-individual', 'modal-editor-cualitativo');
            modal.setAttribute('data-examen-id', examen.id);
            modal.setAttribute('data-editor-mode', 'leucograma-fecal');
            bootstrap.Modal.getOrCreateInstance(modal).show();
            return true;
        },
        obtenerDatos: function() {
            var poliInput = document.getElementById('lf-poli');
            var monoInput = document.getElementById('lf-mono');
            var poli = poliInput && poliInput.value.trim() !== '' ? Number(poliInput.value) : NaN;
            var mono = monoInput && monoInput.value.trim() !== '' ? Number(monoInput.value) : NaN;
            var error = document.getElementById('lf-error');
            if (!Number.isFinite(poli) || !Number.isFinite(mono) ||
                poli < 0 || poli > 100 || mono < 0 || mono > 100 ||
                Math.abs(poli + mono - 100) > 0.000001) {
                if (error) error.classList.remove('d-none');
                return null;
            }
            if (error) error.classList.add('d-none');
            return { polimorfonucleares: poli, mononucleares: mono };
        },
        obtenerObservaciones: function() {
            var observaciones = document.getElementById('lf-observaciones');
            return observaciones ? observaciones.value.trim() : '';
        },
        cargarDatos: function(datos, observaciones) {
            if (!datos) return false;
            var p = document.getElementById('lf-poli');
            var m = document.getElementById('lf-mono');
            if (p) p.value = datos.polimorfonucleares != null ? datos.polimorfonucleares : '';
            if (m) m.value = datos.mononucleares != null ? datos.mononucleares : '';
            var campoObservaciones = document.getElementById('lf-observaciones');
            if (campoObservaciones) {
                var observacionesGuardadas = observaciones == null ? '' : String(observaciones);
                campoObservaciones.value = observacionesGuardadas.trim()
                    ? observacionesGuardadas
                    : String(datos.__observaciones || '');
            }
            return true;
        }
    };
    window.LeucogramaFecalModule = LeucogramaFecalModule;
})();
