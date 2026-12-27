(function(window, document) {
    'use strict';

    var TIPO_FORMULARIO = 'cultivo_secreciones';
    var EXAMEN_SOLICITADO = 'Cultivo de secreción vaginal';
    var TIPOS_MUESTRA = [
        'Secreción vaginal',
        'Secreción ótica',
        'Secreción peritoneal',
        'Secreción faríngea',
        'Secreción nasal',
        'Secreción ocular',
        'Secreción de herida',
        'Secreción uretral',
        'Secreción cervical',
        'Secreción de absceso'
    ];
    var examenEditandoId = null;
    var formulario = null;
    var catalogoAntibioticos = [];
    var draft = null;

    function esExamenFrotisVaginal(examen) {
        if (!examen) return false;
        var id = String(examen.id || examen.examen_id || '').toLocaleLowerCase();
        var nombre = String(examen.nombre || examen.nombre_examen || '').toLocaleLowerCase();
        return id === 'frotis_vaginal' || id === TIPO_FORMULARIO ||
            examen.tipoFormulario === TIPO_FORMULARIO ||
            nombre === 'frotis vaginal' || nombre === 'cultivo de secreciones';
    }

    function normalizarDatosFrotisVaginal(datos) {
        var valores = datos;
        if (typeof valores === 'string') {
            var texto = valores.trim();
            valores = texto ? JSON.parse(texto) : {};
        }
        if (!valores || typeof valores !== 'object' || Array.isArray(valores)) {
            throw new Error('Los resultados guardados de Cultivo de secreción vaginal no tienen un formato válido.');
        }

        var antibioticosGuardados = Array.isArray(valores.antibioticos) ? valores.antibioticos : [];
        var microorganismosGuardados = Array.isArray(valores.microorganismos)
            ? valores.microorganismos
            : [];
        var resultadosCultivo = Array.isArray(valores.resultadosCultivo)
            ? valores.resultadosCultivo.map(function(resultado) {
                return String(resultado == null ? '' : resultado);
            })
            : [];
        if (!resultadosCultivo.length && valores.resultadoCultivo) {
            resultadosCultivo = [String(valores.resultadoCultivo)];
        }
        var cantidad = Math.max(1, microorganismosGuardados.length, resultadosCultivo.length);
        var microorganismos = Array.from({ length: cantidad }, function(_item, indice) {
            return { nombre: String(microorganismosGuardados[indice] && microorganismosGuardados[indice].nombre || '') };
        });
        resultadosCultivo = Array.from({ length: cantidad }, function(_item, indice) {
            return resultadosCultivo[indice] || '';
        });
        var metodosGuardados = valores.metodos && typeof valores.metodos === 'object'
            ? valores.metodos
            : {};
        var metodos = {
            difusion: metodosGuardados.difusion !== false,
            cmi: metodosGuardados.cmi === true
        };
        if (!metodos.difusion && !metodos.cmi) metodos.difusion = true;

        var antibioticos = catalogoAntibioticos.map(function(antibiotico) {
            var existente = antibioticosGuardados.find(function(item) {
                return item && (item.id === antibiotico.id || item.antibiotico === antibiotico.nombre);
            });
            return {
                id: antibiotico.id,
                nombre: antibiotico.nombre,
                seleccionado: !!existente,
                resultados: existente && existente.resultados && typeof existente.resultados === 'object'
                    ? existente.resultados
                    : {}
            };
        });
        antibioticosGuardados.forEach(function(existente) {
            if (!existente || antibioticos.some(function(item) {
                return item.id === existente.id || item.nombre === existente.antibiotico;
            })) return;
            antibioticos.push({
                id: existente.id || existente.antibiotico,
                nombre: existente.antibiotico || existente.id,
                seleccionado: true,
                resultados: existente.resultados && typeof existente.resultados === 'object'
                    ? existente.resultados
                    : {}
            });
        });

        var observaciones = String(valores.observaciones || '');
        var tieneDatosNuevos = valores.tipoMuestra || valores.coloracionGram ||
            valores.resultadoCultivo || valores.resultadosCultivo || valores.microorganismos ||
            valores.antibioticos;
        if (!tieneDatosNuevos && Object.keys(valores).length) {
            observaciones = observaciones || Object.keys(valores).map(function(nombre) {
                return '*Hallazgo previo de frotis (' + nombre + '): ' + String(valores[nombre] || '');
            }).join('\n');
        }

        var examenSolicitado = String(valores.examenSolicitado || EXAMEN_SOLICITADO);
        if (examenSolicitado.trim().toLocaleLowerCase() === 'cultivo de secreciones') {
            examenSolicitado = EXAMEN_SOLICITADO;
        }

        return {
            modulo: TIPO_FORMULARIO,
            examenSolicitado: examenSolicitado,
            tipoMuestra: String(valores.tipoMuestra || ''),
            coloracionGram: String(valores.coloracionGram || ''),
            resultadosCultivo: resultadosCultivo,
            microorganismos: microorganismos,
            antibioticoOmitido: valores.antibiogramaOmitido === true || valores.antibioticoOmitido === true,
            metodos: metodos,
            antibioticos: antibioticos,
            observaciones: observaciones
        };
    }

    function elemento(tag, texto, clase) {
        var nodo = document.createElement(tag);
        if (texto !== undefined) nodo.textContent = texto;
        if (clase) nodo.className = clase;
        return nodo;
    }

    function crearFormulario() {
        var contenedor = document.createElement('div');
        contenedor.id = 'cs-formulario';
        contenedor.className = 'formulario-flotante formulario-flotante-cultivo-secreciones';
        contenedor.style.display = 'none';
        contenedor.innerHTML = `
            <div class="card border-primary">
                <div class="card-header bg-primary text-white d-flex justify-content-between align-items-center">
                    <span><i class="bi bi-droplet-half me-2" aria-hidden="true"></i>CULTIVO DE SECRECIONES Y ANTIBIOGRAMA</span>
                    <button type="button" class="btn-close btn-close-white" data-cs-action="cerrar" title="Cerrar" aria-label="Cerrar"></button>
                </div>
                <div class="card-body p-4">
                    <div class="row g-3 mb-3">
                        <div class="col-md-5">
                            <label for="cs-examen-solicitado" class="form-label fw-semibold">Examen solicitado</label>
                            <input id="cs-examen-solicitado" class="form-control" type="text">
                        </div>
                        <div class="col-md-7">
                            <label for="cs-tipo-muestra" class="form-label fw-semibold">Tipo de muestra</label>
                            <input id="cs-tipo-muestra" class="form-control" type="text" list="cs-tipos-muestra" placeholder="Seleccione o escriba otra secreción">
                            <datalist id="cs-tipos-muestra"></datalist>
                        </div>
                    </div>
                    <div class="mb-3">
                        <label for="cs-coloracion-gram" class="form-label fw-semibold">Coloración de Gram</label>
                        <textarea id="cs-coloracion-gram" class="form-control" rows="3" placeholder="Describa los hallazgos de la coloración de Gram"></textarea>
                    </div>
                    <div class="row g-3 align-items-end mb-3">
                        <div class="col-sm-4 col-md-3">
                            <label for="cs-cantidad-microorganismos" class="form-label fw-semibold">Microorganismos / resultados de cultivo</label>
                            <input id="cs-cantidad-microorganismos" type="number" min="1" step="1" value="1" class="form-control">
                        </div>
                        <div class="col-sm-8 col-md-9 text-muted small">Agregue un registro por microorganismo o resultado del cultivo.</div>
                    </div>
                    <div id="cs-resultados-cultivo" class="mb-3"></div>
                    <div class="form-check form-switch mb-3">
                        <input class="form-check-input" type="checkbox" id="cs-omitir-antibiograma">
                        <label class="form-check-label fw-semibold" for="cs-omitir-antibiograma">Omitir antibiograma</label>
                    </div>
                    <div id="cs-antibiograma-config">
                        <div class="mb-3">
                            <span class="form-label fw-semibold d-block">Métodos del antibiograma</span>
                            <div class="d-flex flex-wrap gap-3">
                                <div class="form-check">
                                    <input class="form-check-input" type="checkbox" id="cs-metodo-difusion">
                                    <label class="form-check-label" for="cs-metodo-difusion">Difusión</label>
                                </div>
                                <div class="form-check">
                                    <input class="form-check-input" type="checkbox" id="cs-metodo-cmi">
                                    <label class="form-check-label" for="cs-metodo-cmi">CMI</label>
                                </div>
                            </div>
                        </div>
                        <div class="mb-3">
                            <label for="cs-antibiotico-buscar" class="form-label fw-semibold">Antibióticos</label>
                            <select id="cs-antibiotico-buscar" class="form-select" aria-label="Buscar antibiótico"><option value=""></option></select>
                            <div id="cs-antibioticos-seleccion" class="mt-2"></div>
                        </div>
                        <div id="cs-antibiograma-tablas"></div>
                    </div>
                    <div class="mb-3">
                        <label for="cs-observaciones" class="form-label fw-semibold">Observaciones</label>
                        <textarea id="cs-observaciones" class="form-control" rows="3" placeholder="Observaciones del cultivo"></textarea>
                    </div>
                    <div class="d-flex justify-content-end gap-2">
                        <button type="button" class="btn btn-secondary" data-cs-action="cerrar"><i class="bi bi-x-lg me-1" aria-hidden="true"></i>Cancelar</button>
                        <button type="button" class="btn btn-primary" data-cs-action="guardar"><i class="bi bi-save me-1" aria-hidden="true"></i>Guardar resultados</button>
                    </div>
                </div>
            </div>`;
        document.body.appendChild(contenedor);
        TIPOS_MUESTRA.forEach(function(tipo) {
            var opcion = document.createElement('option');
            opcion.value = tipo;
            contenedor.querySelector('#cs-tipos-muestra').appendChild(opcion);
        });
        return contenedor;
    }

    function obtenerElemento(id) {
        var nodo = document.getElementById(id);
        if (!nodo) throw new Error('No se encontró el control de Cultivo de secreción vaginal: ' + id);
        return nodo;
    }

    function guardarCamposEnDraft() {
        if (!draft) return;
        draft.examenSolicitado = obtenerElemento('cs-examen-solicitado').value.trim();
        draft.tipoMuestra = obtenerElemento('cs-tipo-muestra').value.trim();
        draft.coloracionGram = obtenerElemento('cs-coloracion-gram').value.trim();
        draft.observaciones = obtenerElemento('cs-observaciones').value.trim();
        draft.antibioticoOmitido = obtenerElemento('cs-omitir-antibiograma').checked;
        draft.metodos = {
            difusion: obtenerElemento('cs-metodo-difusion').checked,
            cmi: obtenerElemento('cs-metodo-cmi').checked
        };

        var cantidad = Math.max(1, Math.floor(Number(obtenerElemento('cs-cantidad-microorganismos').value) || 1));
        draft.microorganismos = Array.from({ length: cantidad }, function(_item, indice) {
            var nombre = document.getElementById('cs-microorganismo-' + indice);
            return {
                nombre: nombre
                    ? nombre.value.trim()
                    : (draft.microorganismos[indice] ? draft.microorganismos[indice].nombre : '')
            };
        });
        draft.resultadosCultivo = Array.from({ length: cantidad }, function(_item, indice) {
            var resultado = document.getElementById('cs-resultado-cultivo-' + indice);
            return resultado ? resultado.value.trim() : draft.resultadosCultivo[indice] || '';
        });
        formulario.querySelectorAll('[data-cs-quitar-antibiotico]').forEach(function(boton) {
            var antibiotico = draft.antibioticos[Number(boton.dataset.csQuitarAntibiotico)];
            if (antibiotico) antibiotico.seleccionado = true;
        });
        formulario.querySelectorAll('[data-cs-valor]').forEach(function(control) {
            var antibiotico = draft.antibioticos[Number(control.dataset.abxIdx)];
            if (!antibiotico) return;
            var indice = control.dataset.microbioIdx;
            if (!antibiotico.resultados[indice]) antibiotico.resultados[indice] = { difusion: '', cmi: '' };
            antibiotico.resultados[indice][control.dataset.metodo] = control.value.trim();
        });
    }

    function crearTablaAntibiograma() {
        var contenedor = obtenerElemento('cs-antibiograma-tablas');
        contenedor.replaceChildren();
        var metodos = [];
        if (draft.metodos.difusion) metodos.push({ id: 'difusion', nombre: 'Difusión' });
        if (draft.metodos.cmi) metodos.push({ id: 'cmi', nombre: 'CMI' });
        var seleccionados = draft.antibioticos.map(function(item, indice) {
            return { antibiotico: item, indice: indice };
        }).filter(function(item) { return item.antibiotico.seleccionado; });

        draft.microorganismos.forEach(function(microorganismo, indiceMicrobio) {
            var bloque = elemento('div', undefined, 'mb-3');
            bloque.appendChild(elemento('h6', 'Microorganismo #' + (indiceMicrobio + 1) +
                (microorganismo.nombre ? ' - ' + microorganismo.nombre : ''), 'fw-bold text-primary mt-3'));
            var responsive = elemento('div', undefined, 'table-responsive');
            var tabla = elemento('table', undefined, 'table table-sm table-bordered align-middle mb-0');
            var head = document.createElement('thead');
            head.className = 'table-light';
            var encabezado = document.createElement('tr');
            [elemento('th', 'Antibiótico')].concat(metodos.map(function(metodo) {
                return elemento('th', metodo.nombre);
            })).forEach(function(celda) { encabezado.appendChild(celda); });
            head.appendChild(encabezado);
            var body = document.createElement('tbody');
            seleccionados.forEach(function(item) {
                var fila = document.createElement('tr');
                fila.appendChild(elemento('td', item.antibiotico.nombre, 'fw-semibold'));
                metodos.forEach(function(metodo) {
                    var celda = document.createElement('td');
                    var control;
                    var valores = item.antibiotico.resultados[String(indiceMicrobio)] || {};
                    if (metodo.id === 'cmi') {
                        control = document.createElement('input');
                        control.type = 'text';
                        control.placeholder = 'Ej. 4, <=2, >16';
                        control.value = valores.cmi || '';
                    } else {
                        control = document.createElement('select');
                        ['', 'Sensible', 'Intermedio', 'Resistente'].forEach(function(opcion, indice) {
                            control.appendChild(new Option(indice ? opcion : 'Seleccionar...', opcion));
                        });
                        control.value = valores.difusion || '';
                    }
                    control.className = 'form-control form-control-sm';
                    control.dataset.csValor = '';
                    control.dataset.abxIdx = String(item.indice);
                    control.dataset.microbioIdx = String(indiceMicrobio);
                    control.dataset.metodo = metodo.id;
                    celda.appendChild(control);
                    fila.appendChild(celda);
                });
                body.appendChild(fila);
            });
            tabla.appendChild(head);
            tabla.appendChild(body);
            responsive.appendChild(tabla);
            bloque.appendChild(responsive);
            contenedor.appendChild(bloque);
        });
    }

    function renderizarFormulario() {
        if (!formulario) formulario = document.getElementById('cs-formulario') || crearFormulario();
        obtenerElemento('cs-examen-solicitado').value = draft.examenSolicitado;
        obtenerElemento('cs-tipo-muestra').value = draft.tipoMuestra;
        obtenerElemento('cs-coloracion-gram').value = draft.coloracionGram;
        obtenerElemento('cs-observaciones').value = draft.observaciones;
        obtenerElemento('cs-cantidad-microorganismos').value = String(draft.microorganismos.length);
        obtenerElemento('cs-omitir-antibiograma').checked = draft.antibioticoOmitido;
        obtenerElemento('cs-metodo-difusion').checked = draft.metodos.difusion;
        obtenerElemento('cs-metodo-cmi').checked = draft.metodos.cmi;
        obtenerElemento('cs-antibiograma-config').hidden = draft.antibioticoOmitido;

        var cultivos = obtenerElemento('cs-resultados-cultivo');
        cultivos.replaceChildren();
        draft.microorganismos.forEach(function(microorganismo, indice) {
            var grupo = elemento('div', undefined, 'cs-registro mb-3');
            var fila = elemento('div', undefined, 'row g-3');
            var colMicro = elemento('div', undefined, 'col-md-5');
            var labelMicro = elemento('label', 'Microorganismo aislado #' + (indice + 1), 'form-label fw-semibold');
            labelMicro.htmlFor = 'cs-microorganismo-' + indice;
            var inputMicro = document.createElement('input');
            inputMicro.id = labelMicro.htmlFor;
            inputMicro.className = 'form-control';
            inputMicro.value = microorganismo.nombre;
            inputMicro.placeholder = 'Nombre del microorganismo';
            colMicro.appendChild(labelMicro);
            colMicro.appendChild(inputMicro);
            var colResultado = elemento('div', undefined, 'col-md-7');
            var labelResultado = elemento('label', 'Resultado del cultivo #' + (indice + 1), 'form-label fw-semibold');
            labelResultado.htmlFor = 'cs-resultado-cultivo-' + indice;
            var textarea = document.createElement('textarea');
            textarea.id = labelResultado.htmlFor;
            textarea.className = 'form-control';
            textarea.rows = 2;
            textarea.value = draft.resultadosCultivo[indice] || '';
            textarea.placeholder = 'Describa el resultado del cultivo';
            colResultado.appendChild(labelResultado);
            colResultado.appendChild(textarea);
            fila.appendChild(colMicro);
            fila.appendChild(colResultado);
            grupo.appendChild(fila);
            cultivos.appendChild(grupo);
        });

        actualizarAntibioticosSeleccionados();
        crearTablaAntibiograma();
    }

    function actualizarAntibioticosSeleccionados() {
        var contenedor = obtenerElemento('cs-antibioticos-seleccion');
        contenedor.replaceChildren();
        draft.antibioticos.filter(function(item) { return item.seleccionado; })
            .forEach(function(abx, indice) {
                var chip = elemento('div', undefined, 'cs-antibiotico-chip');
                chip.appendChild(elemento('span', abx.nombre, 'fw-semibold'));
                var boton = document.createElement('button');
                boton.type = 'button';
                boton.className = 'btn-close';
                boton.title = 'Quitar ' + abx.nombre;
                boton.setAttribute('aria-label', 'Quitar ' + abx.nombre);
                boton.dataset.csQuitarAntibiotico = String(draft.antibioticos.indexOf(abx));
                boton.addEventListener('click', function() {
                    guardarCamposEnDraft();
                    var quitar = draft.antibioticos[Number(boton.dataset.csQuitarAntibiotico)];
                    if (quitar) quitar.seleccionado = false;
                    renderizarFormulario();
                });
                chip.appendChild(boton);
                contenedor.appendChild(chip);
            });
        if (!draft.antibioticos.some(function(item) { return item.seleccionado; })) {
            contenedor.appendChild(elemento('div', 'Seleccione antibióticos para configurar el antibiograma.', 'text-muted small'));
        }
    }

    function inicializarEventos() {
        if (formulario.dataset.csEventosInicializados === 'true') return;
        formulario.querySelectorAll('[data-cs-action="cerrar"]').forEach(function(boton) {
            boton.addEventListener('click', cerrarFormularioFrotisVaginal);
        });
        formulario.querySelector('[data-cs-action="guardar"]').addEventListener('click', guardarFormularioFrotisVaginal);
        obtenerElemento('cs-cantidad-microorganismos').addEventListener('change', function() {
            guardarCamposEnDraft();
            var cantidad = Math.max(1, Math.floor(Number(this.value) || 1));
            draft.microorganismos = Array.from({ length: cantidad }, function(_item, indice) {
                return draft.microorganismos[indice] || { nombre: '' };
            });
            draft.resultadosCultivo = Array.from({ length: cantidad }, function(_item, indice) {
                return draft.resultadosCultivo[indice] || '';
            });
            renderizarFormulario();
        });
        ['cs-metodo-difusion', 'cs-metodo-cmi', 'cs-omitir-antibiograma'].forEach(function(id) {
            obtenerElemento(id).addEventListener('change', function() {
                guardarCamposEnDraft();
                if (!draft.metodos.difusion && !draft.metodos.cmi) {
                    var metodo = id === 'cs-metodo-cmi' ? 'cs-metodo-cmi' : 'cs-metodo-difusion';
                    obtenerElemento(metodo).checked = true;
                    draft.metodos[metodo === 'cs-metodo-cmi' ? 'cmi' : 'difusion'] = true;
                }
                renderizarFormulario();
            });
        });
        var buscar = window.jQuery ? window.jQuery('#cs-antibiotico-buscar') : null;
        if (buscar && window.jQuery.fn.select2) {
            buscar.select2({
                data: catalogoAntibioticos.map(function(item) {
                    return { id: item.id, text: item.nombre };
                }),
                placeholder: 'Buscar antibiótico...',
                width: '100%',
                theme: 'bootstrap-5'
            });
            buscar.on('select2:select', function(event) {
                guardarCamposEnDraft();
                var seleccionado = draft.antibioticos.find(function(item) {
                    return item.id === event.params.data.id;
                });
                if (seleccionado) seleccionado.seleccionado = true;
                renderizarFormulario();
                buscar.val('').trigger('change');
            });
        } else {
            var selector = obtenerElemento('cs-antibiotico-buscar');
            selector.replaceChildren(new Option('Buscar antibiótico...', ''));
            catalogoAntibioticos.forEach(function(item) {
                selector.appendChild(new Option(item.nombre, item.id));
            });
            selector.addEventListener('change', function() {
                if (!this.value) return;
                guardarCamposEnDraft();
                var seleccionado = draft.antibioticos.find(function(item) { return item.id === this.value; }.bind(this));
                if (seleccionado) seleccionado.seleccionado = true;
                this.value = '';
                renderizarFormulario();
            });
        }
        formulario.dataset.csEventosInicializados = 'true';
    }

    async function abrirFormularioFrotisVaginal(examenId) {
        var examen = (window.examenesOrden || []).find(function(item) { return item.id === examenId; });
        if (!examen) {
            window.Notifications.error('No se encontró el examen Cultivo de secreción vaginal.');
            return;
        }
        if (!window.api || typeof window.api.obtenerAntibioticosActivos !== 'function') {
            window.Notifications.error('No está disponible el catálogo de antibióticos.');
            return;
        }
        try {
            var respuesta = await window.api.obtenerAntibioticosActivos();
            if (!respuesta || !respuesta.success) {
                throw new Error((respuesta && respuesta.error) || 'No se pudo cargar el catálogo de antibióticos.');
            }
            catalogoAntibioticos = (respuesta.antibioticos || []).map(function(item) {
                return { id: item.id, nombre: item.nombre };
            });
        } catch (error) {
            console.error('[FrotisVaginalModule] Error cargando antibióticos:', error);
            window.Notifications.error('No se pudo cargar el catálogo de antibióticos: ' + error.message);
            return;
        }
        examenEditandoId = examenId;
        draft = normalizarDatosFrotisVaginal(examen.resultado || {});
        if (!draft.tipoMuestra && examen.id === 'frotis_vaginal') draft.tipoMuestra = 'Secreción vaginal';
        if (!formulario) formulario = document.getElementById('cs-formulario') || crearFormulario();
        renderizarFormulario();
        inicializarEventos();
        formulario.style.display = 'block';
        formulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    async function guardarFormularioFrotisVaginal() {
        if (!examenEditandoId || !draft) {
            window.Notifications.error('No se encontró el resultado de Cultivo de secreción vaginal que se va a guardar.');
            return;
        }
        guardarCamposEnDraft();
        if (!draft.tipoMuestra) {
            window.Notifications.warning('Indique el tipo de muestra para guardar el cultivo.');
            obtenerElemento('cs-tipo-muestra').focus();
            return;
        }
        var orden = window.pacienteActivo ? window.pacienteActivo.orden :
            (window.getOrden ? window.getOrden() : '');
        if (!orden || !window.api || typeof window.api.guardarPacienteExamenes !== 'function') {
            window.Notifications.error('No está disponible el guardado de Cultivo de secreción vaginal para esta orden.');
            return;
        }
        var datos = {
            modulo: TIPO_FORMULARIO,
            version: 1,
            examenSolicitado: draft.examenSolicitado || EXAMEN_SOLICITADO,
            tipoMuestra: draft.tipoMuestra,
            coloracionGram: draft.coloracionGram,
            resultadosCultivo: draft.resultadosCultivo,
            resultadoCultivo: draft.resultadosCultivo[0] || '',
            microorganismos: draft.microorganismos,
            antibiogramaOmitido: draft.antibioticoOmitido,
            metodos: draft.metodos,
            antibioticos: draft.antibioticos.filter(function(item) { return item.seleccionado; })
                .map(function(item) {
                    return {
                        id: item.id,
                        antibiotico: item.nombre,
                        resultados: item.resultados
                    };
                }),
            observaciones: draft.observaciones
        };
        var resultado = JSON.stringify(datos);
        var examenes = (window.examenesOrden || []).map(function(item) {
            return item.id === examenEditandoId
                ? Object.assign({}, item, { tipo: TIPO_FORMULARIO, tipoFormulario: TIPO_FORMULARIO, resultado: resultado })
                : item;
        });
        try {
            var guardado = await window.api.guardarPacienteExamenes(orden, examenes);
            if (!guardado || !guardado.success) {
                throw new Error(guardado && guardado.error ? guardado.error : 'No se pudieron guardar los resultados.');
            }
        } catch (error) {
            console.error('[FrotisVaginalModule] Error al guardar:', error);
            window.Notifications.error('Error al guardar Cultivo de secreción vaginal: ' + error.message);
            return;
        }
        var examen = (window.examenesOrden || []).find(function(item) { return item.id === examenEditandoId; });
        examen.resultado = resultado;
        examen.tipo = TIPO_FORMULARIO;
        examen.tipoFormulario = TIPO_FORMULARIO;
        examen.nombre = EXAMEN_SOLICITADO;
        if (window.pacienteActivo) window.pacienteActivo.examenes = JSON.parse(JSON.stringify(window.examenesOrden));
        cerrarFormularioFrotisVaginal();
        window.renderizarTablaExamenes();
        window.Notifications.success('Resultados de Cultivo de secreción vaginal guardados correctamente.');
    }

    function cerrarFormularioFrotisVaginal() {
        if (formulario) formulario.style.display = 'none';
        examenEditandoId = null;
        draft = null;
    }

    function escapeHtml(texto) {
        return String(texto == null ? '' : texto)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function renderizarReporteFrotisVaginalEnHTML(datos) {
        if (!datos) return '';
        var html = '<section class="pdf-urocultivo pdf-cultivo-secreciones">' +
            '<div class="pdf-urocultivo-header"><span>ANÁLISIS MICROBIOLÓGICO</span></div>';
        [
            { titulo: 'Examen solicitado', valor: datos.examenSolicitado },
            { titulo: 'Tipo de muestra', valor: datos.tipoMuestra }
        ].forEach(function(campo) {
            if (campo.valor) html += '<div class="pdf-urocultivo-examen"><strong>' +
                escapeHtml(campo.titulo) + '</strong><span>' + escapeHtml(campo.valor) + '</span></div>';
        });
        [
            { titulo: 'Coloración de Gram', valor: datos.coloracionGram },
            { titulo: 'Resultado del cultivo', valor: (datos.resultadosCultivo || []).filter(Boolean).join('\n') }
        ].forEach(function(campo) {
            if (campo.valor) html += '<section class="pdf-urocultivo-seccion"><h6>' +
                escapeHtml(campo.titulo) + '</h6><p class="pdf-urocultivo-resultado">' +
                escapeHtml(campo.valor) + '</p></section>';
        });
        (datos.microorganismos || []).forEach(function(micro, indice) {
            if (micro.nombre) html += '<section class="pdf-urocultivo-seccion"><h6>Microorganismo aislado #' +
                (indice + 1) + '</h6><p class="pdf-urocultivo-microorganismo">' +
                escapeHtml(micro.nombre) + '</p></section>';
        });
        if (!datos.antibioticoOmitido) {
            var metodos = [];
            if (datos.metodos && datos.metodos.difusion) metodos.push({ id: 'difusion', nombre: 'Difusión' });
            if (datos.metodos && datos.metodos.cmi) metodos.push({ id: 'cmi', nombre: 'CMI' });
            (datos.microorganismos || []).forEach(function(micro, indiceMicro) {
                var filas = (datos.antibioticos || []).map(function(abx) {
                    return { nombre: abx.antibiotico || abx.nombre, valores: abx.resultados[String(indiceMicro)] || {} };
                }).filter(function(fila) {
                    return metodos.some(function(metodo) { return String(fila.valores[metodo.id] || '').trim(); });
                });
                if (!filas.length) return;
                html += '<section class="pdf-urocultivo-seccion"><h6>Antibiograma' +
                    (micro.nombre ? ' · ' + escapeHtml(micro.nombre) : '') +
                    ' · Método: ' + metodos.map(function(metodo) { return metodo.nombre; }).join(' y ') +
                    '</h6><div class="table-responsive"><table class="table table-sm pdf-urocultivo-tabla"><thead><tr><th>Antibiótico</th>' +
                    metodos.map(function(metodo) { return '<th>' + metodo.nombre + '</th>'; }).join('') +
                    '</tr></thead><tbody>';
                filas.forEach(function(fila) {
                    html += '<tr><td>' + escapeHtml(fila.nombre) + '</td>' +
                        metodos.map(function(metodo) {
                            return '<td>' + escapeHtml(fila.valores[metodo.id] || '-') + '</td>';
                        }).join('') + '</tr>';
                });
                html += '</tbody></table></div></section>';
            });
        } else {
            html += '<section class="pdf-urocultivo-seccion"><h6>Antibiograma</h6><p>Omitido</p></section>';
        }
        if (datos.observaciones) html += '<section class="pdf-urocultivo-seccion pdf-urocultivo-observaciones">' +
            '<h6>Observaciones</h6><p class="pdf-urocultivo-resultado">' +
            escapeHtml(datos.observaciones) + '</p></section>';
        return html + '</section>';
    }

    function renderizarReporteFrotisVaginalEnPDF(doc, datos, startY, onNewPage, pageStartY) {
        if (!doc || !datos) return startY;
        var anchoPagina = doc.internal.pageSize.getWidth();
        var altoPagina = doc.internal.pageSize.getHeight();
        var ancho = anchoPagina - 28;
        var y = Number.isFinite(Number(startY)) ? Number(startY) : 50;
        var margenInferior = 30;

        function paginaSiNecesaria(altura) {
            if (y + altura <= altoPagina - margenInferior) return;
            doc.addPage();
            y = typeof onNewPage === 'function'
                ? onNewPage({ pageNumber: doc.getNumberOfPages() })
                : (Number.isFinite(Number(pageStartY)) ? Number(pageStartY) : 50);
        }

        function escribirCampo(etiqueta, valor) {
            if (!valor || !String(valor).trim()) return;
            var etiquetaTexto = etiqueta + ':';
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            var anchoEtiqueta = doc.getTextWidth(etiquetaTexto) + 3;
            var lineas = doc.splitTextToSize(String(valor), Math.max(35, ancho - anchoEtiqueta));
            lineas.forEach(function(linea, indice) {
                paginaSiNecesaria(5);
                if (indice === 0) doc.text(etiquetaTexto, 14, y);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(25, 25, 25);
                doc.text(linea, indice === 0 ? 14 + anchoEtiqueta : 14, y);
                y += 4.5;
                doc.setFont('helvetica', 'bold');
            });
            y += 2;
        }

        paginaSiNecesaria(12);
        doc.setFillColor(232, 241, 250);
        doc.setDrawColor(190, 210, 230);
        doc.roundedRect(14, y - 4, ancho, 9, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(31, 78, 104);
        doc.text('ANÁLISIS MICROBIOLÓGICO', anchoPagina / 2, y + 1.5, { align: 'center' });
        y += 10;

        escribirCampo('EXAMEN SOLICITADO', datos.examenSolicitado);
        escribirCampo('TIPO DE MUESTRA', datos.tipoMuestra);
        escribirCampo('COLORACIÓN DE GRAM', datos.coloracionGram);
        (datos.resultadosCultivo || []).forEach(function(resultado, indice) {
            escribirCampo('RESULTADO DE CULTIVO ' + (indice + 1), resultado);
        });
        (datos.microorganismos || []).forEach(function(micro, indice) {
            escribirCampo('MICROORGANISMO AISLADO ' + (indice + 1), micro.nombre);
        });

        var metodos = [];
        if (datos.metodos && datos.metodos.difusion) metodos.push({ id: 'difusion', nombre: 'Difusión' });
        if (datos.metodos && datos.metodos.cmi) metodos.push({ id: 'cmi', nombre: 'CMI' });
        if (datos.antibioticoOmitido) {
            escribirCampo('ANTIBIOGRAMA', 'Omitido');
        } else if (metodos.length && typeof doc.autoTable === 'function') {
            (datos.microorganismos || []).forEach(function(micro, indiceMicro) {
                var filas = (datos.antibioticos || []).map(function(abx) {
                    return { antibiotico: abx.antibiotico || abx.nombre, valores: abx.resultados[String(indiceMicro)] || {} };
                }).filter(function(fila) {
                    return metodos.some(function(metodo) { return String(fila.valores[metodo.id] || '').trim(); });
                });
                if (!filas.length) return;
                paginaSiNecesaria(10);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8);
                doc.setTextColor(31, 78, 104);
                doc.text('ANTIBIOGRAMA' + (micro.nombre ? ' · ' + micro.nombre : ''), 14, y);
                y += 4;
                var paginaInicial = doc.getNumberOfPages();
                doc.autoTable({
                    startY: y,
                    head: [['Antibiótico'].concat(metodos.map(function(metodo) { return metodo.nombre; }))],
                    body: filas.map(function(fila) {
                        return [fila.antibiotico].concat(metodos.map(function(metodo) {
                            return fila.valores[metodo.id] || '-';
                        }));
                    }),
                    theme: 'striped',
                    margin: {
                        top: Number.isFinite(Number(pageStartY)) ? Number(pageStartY) : 45,
                        right: 14,
                        bottom: margenInferior,
                        left: 14
                    },
                    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
                    headStyles: { fillColor: [31, 78, 104], textColor: [255, 255, 255], fontStyle: 'bold' },
                    rowPageBreak: 'avoid',
                    didDrawPage: function() {
                        if (doc.getNumberOfPages() > paginaInicial && typeof onNewPage === 'function') {
                            onNewPage({ pageNumber: doc.getNumberOfPages() });
                        }
                    }
                });
                y = doc.lastAutoTable.finalY + 6;
            });
        }
        escribirCampo('OBSERVACIONES', datos.observaciones);
        doc.setTextColor(25, 25, 25);
        return y + 2;
    }

    window.FrotisVaginalModule = {
        esExamenFrotisVaginal: esExamenFrotisVaginal,
        normalizarDatosFrotisVaginal: normalizarDatosFrotisVaginal,
        renderizarReporteFrotisVaginalEnHTML: renderizarReporteFrotisVaginalEnHTML,
        renderizarReporteFrotisVaginalEnPDF: renderizarReporteFrotisVaginalEnPDF,
        abrirFormularioFrotisVaginal: abrirFormularioFrotisVaginal,
        guardarFormularioFrotisVaginal: guardarFormularioFrotisVaginal,
        cerrarFormularioFrotisVaginal: cerrarFormularioFrotisVaginal
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = window.FrotisVaginalModule;
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
