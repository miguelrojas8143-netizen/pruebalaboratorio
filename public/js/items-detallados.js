
/**
 * Módulo para gestionar los ítems detallados de los exámenes
 * 
 */

(function() {
    'use strict';

    function debounce(fn, delay) {
        var timer;
        return function() {
            var ctx = this, args = arguments;
            clearTimeout(timer);
            timer = setTimeout(function() { fn.apply(ctx, args); }, delay);
        };
    }

    window.toggleItemsExamenTabla = function(examenId) {
        return window.abrirModalItemsExamen(examenId);
    };

    function valoresGuardadosDe(examen) {
        var guardados = {};
        try {
            var resultado = typeof examen.resultado === 'string' ? examen.resultado : JSON.stringify(examen.resultado || {});
            if (resultado && resultado.trim().charAt(0) === '{') {
                guardados = JSON.parse(resultado);
            }
        } catch(e) {}
        return guardados;
    }

    function idCampoObservaciones(examenId) {
        var idsEspecificos = {
            hematologia_completa: 'hematologia_observaciones',
            quimica_sanguinea_perfil_veinte: 'quimica_sanguinea_observaciones',
            toxoplasmosis_igm_igg: 'toxoplasmosis_observaciones'
        };
        return idsEspecificos[examenId] || 'observaciones_' + examenId;
    }

    function agregarCampoObservaciones(body, valor, examenId) {
        var contenedor = document.createElement('div');
        contenedor.className = 'mt-3';
        var label = document.createElement('label');
        label.className = 'form-label fw-semibold';
        label.htmlFor = idCampoObservaciones(examenId);
        label.textContent = 'OBSERVACIONES';
        var textarea = document.createElement('textarea');
        textarea.id = label.htmlFor;
        textarea.className = 'form-control observaciones-bioanalista-input';
        textarea.rows = 3;
        textarea.placeholder = examenId === 'hematologia_completa'
            ? 'Escriba las observaciones de hematología completa...'
            : (examenId === 'quimica_sanguinea_perfil_veinte'
                ? 'Escriba las observaciones de química sanguínea...'
                : 'Escriba las observaciones del bioanalista...');
        textarea.value = valor == null ? '' : String(valor);
        contenedor.appendChild(label);
        contenedor.appendChild(textarea);
        body.appendChild(contenedor);
    }
//   function obtenerResultadoPerfilLipidico(examen, itemId) {
    function obtenerResultadoPerfilLipidico(examen, itemId) {
        var resultado = examen.resultado;
        if (resultado && typeof resultado === 'object' && !Array.isArray(resultado)) {
            return resultado[itemId] == null ? '' : String(resultado[itemId]);
        }
        if (typeof resultado === 'string' && resultado.trim().charAt(0) === '{') {
            try {
                var valores = JSON.parse(resultado);
                if (valores && typeof valores === 'object' && !Array.isArray(valores)) {
                    return valores[itemId] == null ? '' : String(valores[itemId]);
                }
            } catch (error) {}
        }
        return resultado == null ? '' : String(resultado);
    }

    function referenciaPerfilLipidico(item, examen) {
        if (examen.referencia !== undefined && examen.referencia !== null && examen.referencia !== '') {
            return String(examen.referencia);
        }
        if (item.refTexto) return item.refTexto;
        var minimo = examen.refMin !== undefined ? examen.refMin : item.refMin;
        var maximo = examen.refMax !== undefined ? examen.refMax : item.refMax;
        if (minimo !== undefined || maximo !== undefined) {
            return (minimo !== undefined && minimo !== null ? minimo : '—') + ' - ' +
                (maximo !== undefined && maximo !== null ? maximo : '—');
        }
        return '';
    }

    function sincronizarValoresPerfilLipidico(body, items) {
        items.forEach(function(item) {
            var examen = (window.examenesOrden || []).find(function(e) { return e.id === item.id; });
            var input = body.querySelector('.tabla-item-input[data-item-id="' + item.id + '"]');
            if (!examen || !input) return;
            var esCalculado = window.CalculosLipidico &&
                window.CalculosLipidico.esCampoCalculado(item.id);
            if (esCalculado && window.CalculosLipidico.obtenerOrigen(item.id) === 'manual') return;
            input.value = obtenerResultadoPerfilLipidico(examen, item.id);
        });
    }

    function construirFormularioPerfilLipidico(body, perfil, examenes) {
        body.textContent = '';
        var fila = document.createElement('div');
        fila.className = 'row g-3 items-detallados-tabla items-detallados-lipidico';

        perfil.examenes.forEach(function(item) {
            var examen = examenes.find(function(e) { return e.id === item.id; });
            if (!examen) return;

            var columna = document.createElement('div');
            columna.className = 'col-12 col-md-6';

            var etiqueta = document.createElement('label');
            etiqueta.className = 'form-label small fw-semibold mb-1';
            etiqueta.htmlFor = 'modalLipidico_' + item.id;
            etiqueta.textContent = item.nombre || examen.nombre || item.id;
            columna.appendChild(etiqueta);

            var entrada = document.createElement('input');
            entrada.type = 'number';
            entrada.step = '0.01';
            entrada.className = 'form-control form-control-sm tabla-item-input item-input-numerico';
            entrada.id = etiqueta.htmlFor;
            entrada.placeholder = '-';
            entrada.value = obtenerResultadoPerfilLipidico(examen, item.id);
            entrada.setAttribute('data-item-id', item.id);
            entrada.setAttribute('data-examen-id', 'perfil_lipidico');
            columna.appendChild(entrada);

            var unidad = document.createElement('span');
            unidad.className = 'item-unidad';
            unidad.textContent = item.unidad || examen.unidad || '-';
            columna.appendChild(unidad);

            var referencia = document.createElement('input');
            referencia.type = 'text';
            referencia.className = 'form-control form-control-sm referencia-item-input mt-1';
            referencia.tabIndex = -1;
            referencia.placeholder = 'Referencia';
            referencia.value = referenciaPerfilLipidico(item, examen);
            referencia.setAttribute('data-item-id', item.id);
            referencia.setAttribute('aria-label', 'Valor de referencia de ' + etiqueta.textContent);
            columna.appendChild(referencia);

            if (window.CalculosLipidico && window.CalculosLipidico.esCampoCalculado(item.id)) {
                var controles = document.createElement('div');
                controles.className = 'mt-1 d-flex align-items-center gap-2';
                var origen = document.createElement('span');
                origen.className = 'badge ' +
                    (window.CalculosLipidico.obtenerOrigen(item.id) === 'manual' ? 'bg-warning' : 'bg-info') +
                    ' small';
                origen.textContent = window.CalculosLipidico.obtenerOrigen(item.id) === 'manual'
                    ? 'Manual'
                    : 'Automático';
                controles.appendChild(origen);

                var restaurar = document.createElement('button');
                restaurar.type = 'button';
                restaurar.className = 'btn btn-primary btn-sm';
                restaurar.title = 'Restablecer cálculo automático';
                restaurar.setAttribute('aria-label', 'Restablecer cálculo automático');
                var iconoRestaurar = document.createElement('i');
                iconoRestaurar.className = 'bi bi-arrow-counterclockwise';
                iconoRestaurar.setAttribute('aria-hidden', 'true');
                restaurar.appendChild(iconoRestaurar);
                restaurar.addEventListener('click', function() {
                    window.CalculosLipidico.restaurarValorAutomatico(item.id);
                    if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
                    sincronizarValoresPerfilLipidico(body, perfil.examenes);
                    origen.textContent = 'Automático';
                    origen.className = 'badge bg-info small';
                });
                controles.appendChild(restaurar);
                columna.appendChild(controles);

                entrada.addEventListener('input', function() {
                    window.CalculosLipidico.marcarValorManual(item.id);
                    origen.textContent = 'Manual';
                    origen.className = 'badge bg-warning small';
                });
            }

            entrada.addEventListener('input', function() {
                examen.resultado = entrada.value.trim();
                if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
                sincronizarValoresPerfilLipidico(body, perfil.examenes);
                var advertencias = window.CalculosLipidico
                    ? window.CalculosLipidico.obtenerAdvertencias()
                    : [];
                if (advertencias.length > 0 && window.Notifications) {
                    window.Notifications.warning(advertencias[0]);
                }
            });
            referencia.addEventListener('input', function() {
                examen.referencia = referencia.value.trim();
            });

            fila.appendChild(columna);
        });

        body.appendChild(fila);
        sincronizarValoresPerfilLipidico(body, perfil.examenes);
    }

    window.abrirFormularioPerfilLipidico = function() {
        var perfil = window.App && window.App.perfiles
            ? window.App.perfiles.perfil_lipidico
            : null;
        var modalEl = document.getElementById('modalItemsExamen');
        var body = document.getElementById('modalItemsExamenBody');
        if (!perfil || !Array.isArray(perfil.examenes) || !modalEl || !body) {
            if (window.Notifications && window.Notifications.error) {
                window.Notifications.error('No está disponible la configuración del Perfil Lipídico.');
            }
            return;
        }

        var examenes = (window.examenesOrden || []).filter(function(examen) {
            return perfil.examenes.some(function(item) { return item.id === examen.id; });
        });
        if (examenes.length !== perfil.examenes.length) {
            if (window.Notifications && window.Notifications.error) {
                window.Notifications.error('No se encontraron todos los componentes del Perfil Lipídico en esta orden.');
            }
            return;
        }

        modalEl.classList.remove(
            'modal-editor-individual',
            'modal-editor-dengue',
            'modal-editor-toxoplasmosis',
            'modal-editor-cualitativo',
            'modal-editor-lipidico'
        );
        modalEl.classList.add('modal-editor-lipidico');
        document.getElementById('modalItemsExamenTitulo').textContent = perfil.nombre || 'Perfil Lipídico';
        modalEl.setAttribute('data-examen-id', 'perfil_lipidico');
        modalEl.setAttribute('data-editor-mode', 'perfil-lipidico');
        construirFormularioPerfilLipidico(body, perfil, examenes);
        if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
        sincronizarValoresPerfilLipidico(body, perfil.examenes);
        bootstrap.Modal.getOrCreateInstance(modalEl).show();
    };

    /**
     * Abre el modal de ítems detallados dibujando el formulario con los datos
     * que devuelve SQLite (SELECT * FROM parametros_examen WHERE examen_id = ?).
     */
    window.abrirModalItemsExamen = function(examenId) {
        var examen = (window.examenesOrden || []).find(function(e) { return e.id === examenId; });
        if (!examen) return Promise.resolve();
        var detalle = window.App.examenesDetallados[examenId];
        if (!detalle || !detalle.items || detalle.items.length === 0) return Promise.resolve();

        var modalEl = document.getElementById('modalItemsExamen');
        var body = document.getElementById('modalItemsExamenBody');
        if (!modalEl || !body) return Promise.resolve();

        modalEl.classList.remove('modal-editor-individual', 'modal-editor-dengue', 'modal-editor-toxoplasmosis');
        modalEl.classList.remove('modal-editor-cualitativo');
        if (examenId === 'dengue_igm_igg') modalEl.classList.add('modal-editor-dengue');
        if (examenId === 'toxoplasmosis_igm_igg') modalEl.classList.add('modal-editor-toxoplasmosis');
        document.getElementById('modalItemsExamenTitulo').textContent = detalle.nombre;
        modalEl.setAttribute('data-examen-id', examenId);
        modalEl.setAttribute('data-editor-mode', 'detallado');

        var esHematologia = examenId === 'hematologia_completa';
        var esDengue = examenId === 'dengue_igm_igg';
        var esToxoplasmosis = examenId === 'toxoplasmosis_igm_igg';
        var esQuimicaSanguinea = examenId === 'quimica_sanguinea_perfil_veinte';
        var soloResultados = esHematologia || esQuimicaSanguinea || detalle.items.every(function(item) {
            return item.tipo !== 'seleccion_unica' && item.tipo !== 'multiselect_cantidad';
        });

        var valoresGuardados = valoresGuardadosDe(examen);
        return window.renderizarParametrosDesdeSQLite(body, examenId, valoresGuardados, {
            prefijo: 'modalItem_',
            agrupar: !esHematologia && !esQuimicaSanguinea && !esDengue && !esToxoplasmosis,
            grupoUnico: esHematologia ? 'Hematología' : (esQuimicaSanguinea ? 'Química Sanguínea' : null),
            clasesFila: [
                esHematologia && 'items-detallados-verticales',
                esDengue && 'items-detallados-dengue',
                esToxoplasmosis && 'items-detallados-toxoplasmosis',
                soloResultados && 'items-detallados-tabla'
            ].filter(Boolean).join(' '),
            cabecera: false,
            unidades: !esDengue,
            referencias: true
        }).then(function() {
            agregarCampoObservaciones(body, valoresGuardados.__observaciones, examenId);
            if (examenId === 'proteinas_totales_fraccionadas' || examenId === 'proteinas_totales_albumina') {
                actualizarProteinasFraccionadas(body);
            }
            if (examenId === 'bilirrubina_total_fraccionada') actualizarBilirrubinaFraccionada(body);
            if (examenId === 'psa_total_fraccionada') actualizarPSAFraccionada(body);
            inicializarCalculosEnVivoModal(body);
            bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }).catch(function(error) {
            console.error('[abrirModalItemsExamen] Error:', error);
        });
    };

    function leerDatosModal(examenId) {
        var datos = {};
        var selector = '#modalItemsExamenBody .tabla-item-input[data-examen-id="' + examenId + '"]';
        document.querySelectorAll(selector).forEach(function(input) {
            datos[input.getAttribute('data-item-id')] = input.value.trim();
        });
        var referencias = {};
        document.querySelectorAll('#modalItemsExamenBody .referencia-item-input').forEach(function(input) {
            referencias[input.getAttribute('data-item-id')] = input.value.trim();
        });
        if (Object.keys(referencias).length > 0) datos.__referencias = referencias;
        var observaciones = document.getElementById(idCampoObservaciones(examenId));
        if (observaciones) datos.__observaciones = observaciones.value.trim();
        return datos;
    }

    function actualizarProteinasFraccionadas(body) {
        if (!body) return;
        var totalInput = body.querySelector('.tabla-item-input[data-item-id="proteinas_totales"]');
        var albuminaInput = body.querySelector('.tabla-item-input[data-item-id="albumina"]');
        var globulinasInput = body.querySelector('.tabla-item-input[data-item-id="globulinas"]');
        var relacionInput = body.querySelector('.tabla-item-input[data-item-id="relacion_ag"]');
        if (!totalInput || !albuminaInput || !globulinasInput || !relacionInput) return;

        var totalTexto = totalInput.value.trim().replace(',', '.');
        var albuminaTexto = albuminaInput.value.trim().replace(',', '.');
        var total = totalTexto === '' ? NaN : Number(totalTexto);
        var albumina = albuminaTexto === '' ? NaN : Number(albuminaTexto);
        if (!Number.isFinite(total) || !Number.isFinite(albumina)) {
            globulinasInput.value = '';
            relacionInput.value = '';
            return;
        }

        var globulinas = Number((total - albumina).toFixed(2));
        globulinasInput.value = globulinas.toFixed(2);
        relacionInput.value = globulinas > 0 ? (albumina / globulinas).toFixed(2) : 'N/A';
    }

    function actualizarBilirrubinaFraccionada(body) {
        if (!body) return;
        var totalInput = body.querySelector('.tabla-item-input[data-item-id="bilirrubina_total"]');
        var directaInput = body.querySelector('.tabla-item-input[data-item-id="bilirrubina_directa"]');
        var indirectaInput = body.querySelector('.tabla-item-input[data-item-id="bilirrubina_indirecta"]');
        if (!totalInput || !directaInput || !indirectaInput) return;

        var totalTexto = totalInput.value.trim().replace(',', '.');
        var directaTexto = directaInput.value.trim().replace(',', '.');
        var total = totalTexto === '' ? NaN : Number(totalTexto);
        var directa = directaTexto === '' ? NaN : Number(directaTexto);
        if (!Number.isFinite(total) || !Number.isFinite(directa)) {
            indirectaInput.value = '';
            indirectaInput.classList.remove('is-invalid');
            indirectaInput.title = 'Valor calculado automáticamente';
            return;
        }

        var indirecta = Number((total - directa).toFixed(2));
        indirectaInput.value = indirecta.toFixed(2);
        indirectaInput.classList.toggle('is-invalid', indirecta < 0);
        indirectaInput.title = indirecta < 0
            ? 'La bilirrubina directa no puede ser mayor que la bilirrubina total.'
            : 'Valor calculado automáticamente';
    }

    function actualizarPSAFraccionada(body) {
        // Calcula automáticamente la Relación Libre/Total (%) en tiempo real
        // para el examen "PSA T y L (Antígeno Prostático Total y Libre)".
        //
        // LÓGICA DE ENTRADA Y CÁLCULO AUTOMÁTICO:
        // - Campos de entrada manual (Inputs habilitados para escribir):
        //   * PSA Total (ng/mL) - data-item-id="psa_total"
        //   * PSA Libre (ng/mL) - data-item-id="psa_libre"
        // - Campos de cálculo automático (Solo lectura):
        //   * Relación Libre/Total (%) - data-item-id="psa_relacion"
        //
        // FÓRMULA: Relación = (PSA Libre ÷ PSA Total) × 100
        // - Resultado expresado en porcentaje (%) con 1 decimal
        // - Ejemplo: Total=3.0, Libre=0.8 → (0.8/3.0)*100 = 26.7%
        // El campo calculado es numérico; la unidad "%" se muestra por separado.
        if (!body) return;
        var totalInput = body.querySelector('.tabla-item-input[data-item-id="psa_total"]');
        var libreInput = body.querySelector('.tabla-item-input[data-item-id="psa_libre"]');
        var relacionInput = body.querySelector('.tabla-item-input[data-item-id="psa_relacion"]');
        if (!totalInput || !libreInput || !relacionInput) return;

        var totalTexto = totalInput.value.trim().replace(',', '.');
        var libreTexto = libreInput.value.trim().replace(',', '.');
        var total = totalTexto === '' ? NaN : Number(totalTexto);
        var libre = libreTexto === '' ? NaN : Number(libreTexto);
        if (!Number.isFinite(total) || !Number.isFinite(libre) || total <= 0) {
            relacionInput.value = '';
            relacionInput.title = 'Ingrese un PSA Total mayor que 0 y un PSA Libre válido.';
            return;
        }

        var relacion = Number(((libre / total) * 100).toFixed(1));
        relacionInput.value = relacion.toFixed(1);
        relacionInput.title = 'Valor calculado automáticamente: (PSA Libre / PSA Total) × 100';
    }

    function actualizarInputsCalculados(examenId) {
        var examen = (window.examenesOrden || []).find(function(e) { return e.id === examenId; });
        if (!examen) return;

        var datos = {};
        try {
            datos = JSON.parse(examen.resultado || '{}');
        } catch (e) {
            return;
        }

        ['neutrofilos_num', 'linfocitos_num', 'eosinofilos_num', 'monocitos_num', 'basofilos_num'].forEach(function(itemId) {
            var input = document.querySelector('#modalItemsExamenBody .tabla-item-input[data-examen-id="' + examenId + '"][data-item-id="' + itemId + '"]');
            if (input) input.value = datos[itemId] || '';
        });
    }

    function referenciaInicialDe(examen) {
        if (examen.referencia !== undefined && examen.referencia !== null) {
            return String(examen.referencia);
        }
        if (examen.refTexto && examen.refTexto !== '-') return examen.refTexto;
        if (examen.refMin !== undefined || examen.refMax !== undefined) {
            var minimo = examen.refMin !== undefined && examen.refMin !== null ? examen.refMin : '—';
            var maximo = examen.refMax !== undefined && examen.refMax !== null ? examen.refMax : '—';
            return minimo + ' - ' + maximo;
        }
        return '';
    }

    function crearFormularioIndividual(body, examen, examenReferencias) {
        body.textContent = '';
        var esHelicobacter = ['helicobacter_heces', 'helicobacter_igm', 'helicobacter_total'].indexOf(examen.id) !== -1;
        var esHelicobacterCualitativo = examen.id === 'helicobacter_heces' || examen.id === 'helicobacter_total';

        if (!esHelicobacter) {
            var cabecera = document.createElement('div');
            cabecera.className = 'items-detallados-cabecera';
            ['Parámetro', 'Resultado', 'Unidad', 'Valores de Referencia'].forEach(function(texto) {
                var celda = document.createElement('span');
                celda.textContent = texto;
                cabecera.appendChild(celda);
            });
            body.appendChild(cabecera);
        }

        var fila = document.createElement('div');
        fila.className = 'row g-3 items-detallados-tabla'
            + (esHelicobacter ? ' items-detallados-helicobacter' : '');
        var columna = document.createElement('div');
        columna.className = 'col-md-4 col-sm-6';

        var etiqueta = document.createElement('label');
        etiqueta.className = 'form-label small fw-semibold mb-1';
        etiqueta.htmlFor = 'modalItem_' + examen.id;
        etiqueta.textContent = examen.nombre || examen.id;

        var entrada;
        var opciones = esHelicobacterCualitativo
            ? ['Positivo', 'Negativo']
            : (Array.isArray(examen.opciones) ? examen.opciones : []);
        if ((esHelicobacterCualitativo || examen.tipo === 'seleccion_unica') && opciones.length > 0) {
            entrada = document.createElement('select');
            entrada.className = 'form-select form-select-sm tabla-item-input editor-resultado-input';
            var opcionVacia = document.createElement('option');
            opcionVacia.value = '';
            opcionVacia.textContent = 'Seleccionar...';
            entrada.appendChild(opcionVacia);
            opciones.forEach(function(valor) {
                var opcion = document.createElement('option');
                opcion.value = valor;
                opcion.textContent = valor;
                entrada.appendChild(opcion);
            });
        } else {
            entrada = document.createElement('input');
            entrada.type = examen.id === 'helicobacter_igm'
                ? 'number'
                : (examen.tipo === 'texto' ? 'text' : 'number');
            if (entrada.type === 'number') entrada.step = '0.01';
            entrada.className = 'form-control form-control-sm tabla-item-input editor-resultado-input';
            entrada.placeholder = '-';
        }
        entrada.id = 'modalItem_' + examen.id;
        entrada.value = examen.resultado == null ? '' : String(examen.resultado);
        entrada.setAttribute('data-item-id', examen.id);
        entrada.setAttribute('data-examen-id', examen.id);

        columna.appendChild(etiqueta);
        columna.appendChild(entrada);
        if (!esHelicobacter) {
            var unidad = document.createElement('span');
            unidad.className = 'item-unidad';
            unidad.textContent = examen.unidad || '-';

            var referenciaContenedor = document.createElement('span');
            referenciaContenedor.className = 'item-referencia';
            var referencia = document.createElement('input');
            referencia.type = 'text';
            referencia.className = 'form-control form-control-sm referencia-item-input editor-referencia-input';
            referencia.id = 'modalReferencia_' + examen.id;
            referencia.tabIndex = -1;
            referencia.setAttribute('data-item-id', examen.id);
            referencia.setAttribute('aria-label', 'Valor de referencia de ' + (examen.nombre || examen.id));
            referencia.placeholder = 'Referencia';
            referencia.value = referenciaInicialDe(examenReferencias);
            referenciaContenedor.appendChild(referencia);
            columna.appendChild(unidad);
            columna.appendChild(referenciaContenedor);
        }

        if (window.CalculosLipidico && window.CalculosLipidico.esCampoCalculado(examen.id)) {
            entrada.setAttribute('data-calculado-lipidico', 'true');
            var origenContainer = document.createElement('div');
            origenContainer.className = 'mt-1';
            var origenBadge = document.createElement('span');
            origenBadge.className = 'badge ' + (window.CalculosLipidico.obtenerOrigen(examen.id) === 'manual' ? 'bg-warning' : 'bg-info') + ' small';
            origenBadge.textContent = 'Origen: ' + (window.CalculosLipidico.obtenerOrigen(examen.id) === 'manual' ? 'Manual' : 'Automático');
            var btnRestablecer = document.createElement('button');
            btnRestablecer.type = 'button';
            btnRestablecer.className = 'btn btn-primary btn-sm ms-2';
            btnRestablecer.title = 'Restablecer cálculo automático';
            btnRestablecer.setAttribute('aria-label', 'Restablecer cálculo automático');
            var iconoRestablecer = document.createElement('i');
            iconoRestablecer.className = 'bi bi-arrow-counterclockwise';
            iconoRestablecer.setAttribute('aria-hidden', 'true');
            btnRestablecer.appendChild(iconoRestablecer);
            btnRestablecer.onclick = function() {
                window.CalculosLipidico.restaurarValorAutomatico(examen.id);
                if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
                var examenActualizado = (window.examenesOrden || []).find(function(e) { return e.id === examen.id; });
                if (examenActualizado) {
                    entrada.value = examenActualizado.resultado == null ? '' : String(examenActualizado.resultado);
                }
                origenBadge.textContent = 'Origen: Automático';
                origenBadge.className = 'badge bg-info small';
            };
            entrada.addEventListener('input', function() {
                window.CalculosLipidico.marcarValorManual(examen.id);
                origenBadge.textContent = 'Origen: Manual';
                origenBadge.className = 'badge bg-warning small';
            });
            origenContainer.appendChild(origenBadge);
            origenContainer.appendChild(btnRestablecer);
            columna.appendChild(origenContainer);
        }
        fila.appendChild(columna);
        body.appendChild(fila);

        var observacionesContenedor = document.createElement('div');
        observacionesContenedor.className = 'mt-3';
        var etiquetaObservaciones = document.createElement('label');
        etiquetaObservaciones.className = 'form-label small fw-semibold mb-1';
        etiquetaObservaciones.htmlFor = 'modalObservacionesIndividual';
        etiquetaObservaciones.textContent = 'Observaciones';
        var observaciones = document.createElement('textarea');
        observaciones.id = 'modalObservacionesIndividual';
        observaciones.className = 'form-control form-control-sm editor-observaciones-input';
        observaciones.rows = 3;
        observaciones.placeholder = 'Escriba las observaciones del examen...';
        observaciones.value = examen.observaciones || '';
        observaciones.setAttribute('aria-label', 'Observaciones de ' + (examen.nombre || examen.id));
        observacionesContenedor.appendChild(etiquetaObservaciones);
        observacionesContenedor.appendChild(observaciones);
        body.appendChild(observacionesContenedor);
    }

    const CAMPOS_DIFERENCIAL_PORCENTUAL = [
        'neutrofilos_por', 'linfocitos_por', 'eosinofilos_por', 'monocitos_por', 'basofilos_por'
    ];

    function crearIndicadorDiferencial() {
        var contenedor = document.createElement('div');
        contenedor.id = 'indicadorDiferencialLeucocitario';
        contenedor.className = 'mt-2 mb-2 p-2 small text-center';
        contenedor.style.display = 'none';
        return contenedor;
    }

    function actualizarIndicadorDiferencial(body) {
        var indicador = document.getElementById('indicadorDiferencialLeucocitario');
        if (!indicador) return;

        var suma = 0;
        var hayValores = false;
        CAMPOS_DIFERENCIAL_PORCENTUAL.forEach(function(id) {
            var input = body.querySelector('.tabla-item-input[data-item-id="' + id + '"]');
            if (input) {
                var val = parseFloat(input.value);
                if (!isNaN(val)) {
                    suma += val;
                    if (val > 0) hayValores = true;
                }
            }
        });

        if (!hayValores) {
            indicador.style.display = 'none';
            return;
        }

        indicador.style.display = 'block';
        var diff = Math.abs(suma - 100);
        var esExacto = diff < 0.01;

        if (esExacto) {
            indicador.className = 'mt-2 mb-2 p-2 small text-center text-success fw-semibold';
            indicador.innerHTML = '<i class="bi bi-check-circle-fill me-1"></i>Total diferencial: <strong>' + suma.toFixed(2) + '%</strong> / 100% <span class="text-success">(OK)</span>';
        } else if (suma > 100) {
            indicador.className = 'mt-2 mb-2 p-2 small text-center text-danger fw-semibold';
            indicador.innerHTML = '<i class="bi bi-exclamation-triangle-fill me-1"></i>Total diferencial: <strong>' + suma.toFixed(2) + '%</strong> / 100% <span class="text-danger">(Excede por ' + diff.toFixed(2) + '%)</span>';
        } else {
            indicador.className = 'mt-2 mb-2 p-2 small text-center text-danger fw-semibold';
            indicador.innerHTML = '<i class="bi bi-exclamation-triangle-fill me-1"></i>Total diferencial: <strong>' + suma.toFixed(2) + '%</strong> / 100% <span class="text-danger">(Faltan ' + diff.toFixed(2) + '%)</span>';
        }
    }

    function validarDiferencialLeucocitario(body) {
        var suma = 0;
        var hayValores = false;
        var inputsInvolucrados = [];

        CAMPOS_DIFERENCIAL_PORCENTUAL.forEach(function(id) {
            var input = body.querySelector('.tabla-item-input[data-item-id="' + id + '"]');
            if (input) {
                var val = parseFloat(input.value);
                if (!isNaN(val)) {
                    suma += val;
                    if (val > 0) hayValores = true;
                }
                inputsInvolucrados.push(input);
            }
        });

        if (!hayValores) {
            return { valido: true };
        }

        var diff = Math.abs(suma - 100);
        var esExacto = diff < 0.01;

        if (!esExacto) {
            inputsInvolucrados.forEach(function(input) {
                input.classList.add('is-invalid');
            });
            return {
                valido: false,
                mensaje: 'Error en fórmula leucocitaria: La suma de los porcentajes es ' + suma.toFixed(2) + '% y debe ser exactamente 100%.',
                inputs: inputsInvolucrados
            };
        }

        return { valido: true };
    }

    function inicializarCalculosEnVivoModal(body) {
        if (!body || body.dataset.calculosInicializados === 'true') return;
        body.dataset.calculosInicializados = 'true';

        if (body.querySelector('[data-item-id="neutrofilos_por"]')) {
            var grupoPorcentuales = null;
            var titulos = body.querySelectorAll('h6');
            titulos.forEach(function(t) {
                if (t.textContent.includes('Porcentual')) grupoPorcentuales = t;
            });
            var indicador = crearIndicadorDiferencial();
            if (grupoPorcentuales && grupoPorcentuales.parentNode) {
                grupoPorcentuales.parentNode.insertBefore(indicador, grupoPorcentuales.nextSibling);
            } else {
                var primeraFila = body.querySelector('.row');
                if (primeraFila) primeraFila.parentNode.insertBefore(indicador, primeraFila);
            }
            actualizarIndicadorDiferencial(body);
        }

        var _ultimoExamenId = null;
        var debouncedCalcular = debounce(function() {
            if (!_ultimoExamenId) return;
            if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
            actualizarInputsCalculados(_ultimoExamenId);
        }, 250);

        body.addEventListener('input', function(event) {
            var esObservacion = event.target.matches('.observaciones-bioanalista-input');
            if (!esObservacion && !event.target.matches('.tabla-item-input')) return;

            var modalEl = document.getElementById('modalItemsExamen');
            if (!modalEl || modalEl.getAttribute('data-editor-mode') !== 'detallado') return;
            var examenId = modalEl.getAttribute('data-examen-id');
            var examen = (window.examenesOrden || []).find(function(e) { return e.id === examenId; });
            if (!examen) return;

            if (CAMPOS_DIFERENCIAL_PORCENTUAL.indexOf(event.target.getAttribute('data-item-id')) !== -1) {
                event.target.classList.remove('is-invalid');
            }

            if ((examenId === 'proteinas_totales_fraccionadas' ||
                examenId === 'proteinas_totales_albumina') && !esObservacion) {
                actualizarProteinasFraccionadas(body);
            }
            if (examenId === 'bilirrubina_total_fraccionada' && !esObservacion) {
                actualizarBilirrubinaFraccionada(body);
            }
            if (examenId === 'psa_total_fraccionada' && !esObservacion) {
                actualizarPSAFraccionada(body);
            }
            examen.resultado = JSON.stringify(leerDatosModal(examenId));
            examen.tipo = 'perfil';

            if (examenId === 'hematologia_completa') {
                actualizarIndicadorDiferencial(body);
            }

            if (!esObservacion) {
                _ultimoExamenId = examenId;
                debouncedCalcular();
            }
        });
    }

    window.abrirEditorResultadoExamen = function(examenId) {
        var examen = (window.examenesOrden || []).find(function(e) { return e.id === examenId; });
        if (!examen) return;

        if (examen.id === 'leucograma_fecal' || examen.tipoFormulario === 'leucograma_fecal') {
            if (!window.LeucogramaFecalModule) {
                if (window.Notifications && window.Notifications.error) {
                    window.Notifications.error('No está disponible el formulario nuevo de Leucograma Fecal.');
                }
                return;
            }
            return window.LeucogramaFecalModule.abrirFormulario(examen.id);
        }

        var detalle = window.App.examenesDetallados[examenId];
        if (detalle && detalle.items && detalle.items.length > 0) {
            return window.abrirModalItemsExamen(examenId);
        }

        var modalEl = document.getElementById('modalItemsExamen');
        var body = document.getElementById('modalItemsExamenBody');
        modalEl.classList.remove('modal-editor-dengue', 'modal-editor-helicobacter', 'modal-editor-cualitativo');
        if (['helicobacter_heces', 'helicobacter_igm', 'helicobacter_total'].indexOf(examenId) !== -1) {
            modalEl.classList.add('modal-editor-helicobacter');
        }
        var examenConReferencias = window.aplicarReferenciasAdaptadas
            ? window.aplicarReferenciasAdaptadas(window.pacienteActivo, [examen])[0] || examen
            : examen;
        document.getElementById('modalItemsExamenTitulo').textContent = examen.nombre;
        crearFormularioIndividual(body, examen, examenConReferencias);
        if (window.CalculosLipidico && window.CalculosLipidico.esCampoCalculado(examen.id)) {
            var inputSimple = body.querySelector('.editor-resultado-input');
            if (inputSimple) {
                inputSimple.addEventListener('input', function() {
                    if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
                    var advertencias = window.CalculosLipidico.obtenerAdvertencias();
                    if (advertencias.length > 0 && window.Notifications) {
                        window.Notifications.warning(advertencias[0]);
                    }
                });
            }
        }
        modalEl.classList.add('modal-editor-individual');
        modalEl.setAttribute('data-examen-id', examenId);
        modalEl.setAttribute('data-editor-mode', 'simple');
        bootstrap.Modal.getOrCreateInstance(modalEl).show();
    };

    window.guardarItemsExamenModal = function() {
        var modalEl = document.getElementById('modalItemsExamen');
        var examenId = modalEl.getAttribute('data-examen-id');
        if (!examenId) return;

        if (modalEl.getAttribute('data-editor-mode') === 'perfil-lipidico') {
            var perfil = window.App.perfiles.perfil_lipidico;
            var bodyLipidico = document.getElementById('modalItemsExamenBody');
            perfil.examenes.forEach(function(item) {
                var examenLipidico = (window.examenesOrden || []).find(function(e) {
                    return e.id === item.id;
                });
                var inputLipidico = bodyLipidico.querySelector(
                    '.tabla-item-input[data-item-id="' + item.id + '"]'
                );
                var referenciaLipidica = bodyLipidico.querySelector(
                    '.referencia-item-input[data-item-id="' + item.id + '"]'
                );
                if (!examenLipidico) return;
                if (inputLipidico) examenLipidico.resultado = inputLipidico.value.trim();
                if (referenciaLipidica) examenLipidico.referencia = referenciaLipidica.value.trim();
            });
            if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
            window.renderizarTablaExamenes();
            var modalLipidico = bootstrap.Modal.getInstance(modalEl);
            if (modalLipidico) modalLipidico.hide();
            return;
        }

        var examen = (window.examenesOrden || []).find(function(e) { return e.id === examenId; });
        if (!examen) return;

        if (modalEl.getAttribute('data-editor-mode') === 'leucograma-fecal') {
            var datosLeucograma = window.LeucogramaFecalModule.obtenerDatos();
            if (!datosLeucograma) return;
            examen.resultado = JSON.stringify(datosLeucograma);
            examen.observaciones = window.LeucogramaFecalModule.obtenerObservaciones();
            examen.tipo = 'texto';
            examen.tipoFormulario = 'leucograma_fecal';
            window.renderizarTablaExamenes();
            var modalLeucograma = bootstrap.Modal.getInstance(modalEl);
            if (modalLeucograma) modalLeucograma.hide();
            return;
        }

        if (modalEl.getAttribute('data-editor-mode') === 'simple') {
            var inputSimple = document.querySelector('#modalItemsExamenBody .editor-resultado-input');
            var referenciaSimple = document.querySelector('#modalItemsExamenBody .editor-referencia-input');
            var observacionesSimple = document.querySelector('#modalItemsExamenBody .editor-observaciones-input');
            examen.resultado = inputSimple ? inputSimple.value.trim() : '';
            examen.referencia = referenciaSimple ? referenciaSimple.value.trim() : '';
            examen.observaciones = observacionesSimple ? observacionesSimple.value.trim() : '';
            if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
            window.renderizarTablaExamenes();
            var modalSimple = bootstrap.Modal.getInstance(modalEl);
            if (modalSimple) modalSimple.hide();
            return;
        }

        var body = document.getElementById('modalItemsExamenBody');
        var detalle = window.App.examenesDetallados[examenId];
        var camposObligatorios = (detalle && detalle.items ? detalle.items : [])
            .filter(function(item) { return item.obligatorio; })
            .map(function(item) {
                return body.querySelector('.tabla-item-input[data-examen-id="' + examenId + '"][data-item-id="' + item.id + '"]');
            })
            .filter(Boolean);
        var campoVacio = camposObligatorios.find(function(input) {
            return input.value.trim() === '';
        });
        if (campoVacio) {
            campoVacio.classList.add('is-invalid');
            if (window.Notifications && window.Notifications.error) {
                window.Notifications.error('Complete todos los resultados obligatorios antes de guardar.');
            }
            campoVacio.focus();
            return;
        }

        if (examenId === 'hematologia_completa' && body) {
            var validacion = validarDiferencialLeucocitario(body);
            if (!validacion.valido) {
                if (window.Notifications && window.Notifications.error) {
                    window.Notifications.error(validacion.mensaje);
                } else {
                    alert(validacion.mensaje);
                }
                if (validacion.inputs && validacion.inputs.length > 0) {
                    validacion.inputs[0].focus();
                }
                return;
            }
        }

        if (examenId === 'proteinas_totales_fraccionadas' ||
            examenId === 'proteinas_totales_albumina') {
            actualizarProteinasFraccionadas(body);
        }
        if (examenId === 'bilirrubina_total_fraccionada') {
            actualizarBilirrubinaFraccionada(body);
            var indirectaInput = body.querySelector('.tabla-item-input[data-item-id="bilirrubina_indirecta"]');
            if (indirectaInput && indirectaInput.classList.contains('is-invalid')) {
                if (window.Notifications && window.Notifications.error) {
                    window.Notifications.error('La bilirrubina directa no puede ser mayor que la bilirrubina total. Revise los valores ingresados.');
                } else {
                    alert('La bilirrubina directa no puede ser mayor que la bilirrubina total. Revise los valores ingresados.');
                }
                body.querySelector('.tabla-item-input[data-item-id="bilirrubina_directa"]').focus();
                return;
            }
        }
        if (examenId === 'psa_total_fraccionada') {
            actualizarPSAFraccionada(body);
        }
        var datos = leerDatosModal(examenId);
        examen.resultado = JSON.stringify(datos);
        examen.tipo = 'perfil';
        if (window.ejecutarCalculosAutomaticos) window.ejecutarCalculosAutomaticos();
        window.renderizarTablaExamenes();

        var modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
    };

})();
