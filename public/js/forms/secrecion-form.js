(function(window, document) {
    'use strict';

    var TIPO_FORMULARIO = 'secrecion_vaginal';
    var EXAMEN_SOLICITADO = 'Secreción Vaginal';
    var VERSION = 1;

    var TIPOS_MUESTRA = [
        'Secreción vaginal',
        'Secreción endocervical',
        'Secreción ótica',
        'Secreción peritoneal',
        'Secreción nasal',
        'Secreción ocular',
        'Secreción de herida',
        'Secreción uretral',
        'Secreción cervical',
        'Secreción de absceso'
    ];

    var TIPOS_MUESTRA_VAGINAL = ['Secreción vaginal', 'Secreción endocervical', 'Secreción cervical'];

    var OPCIONES_SI_NO = ['No aplica', 'Presentes', 'No se observaron'];
    var OPCIONES_CANTIDAD = ['No aplica', 'Escasos', 'Moderados', 'Abundantes', 'No se observaron'];
    var OPCIONES_NUGENT = ['No aplica', 'Microbiota Normal', 'Microbiota Intermedia', 'Vaginosis Bacteriana'];
    var OPCIONES_AMINAS = ['No aplica', 'Negativa', 'Positiva'];

    var examenEditandoId = null;
    var formulario = null;
    var catalogoAntibioticos = [];
    var draft = null;

    function esExamenSecrecion(examen) {
        if (!examen) return false;
        var id = String(examen.id || examen.examen_id || '').toLocaleLowerCase();
        var nombre = String(examen.nombre || examen.nombre_examen || '').toLocaleLowerCase();
        return id === 'secrecion_vaginal' ||
            id === 'perfil_secrecion_vaginal' ||
            id === TIPO_FORMULARIO ||
            examen.tipo === TIPO_FORMULARIO ||
            examen.tipoFormulario === TIPO_FORMULARIO ||
            nombre === 'secreción vaginal' ||
            nombre === 'secrecion vaginal';
    }

    function esMuestraVaginal(tipoMuestra) {
        var t = String(tipoMuestra || '').toLocaleLowerCase();
        return TIPOS_MUESTRA_VAGINAL.some(function(v) { return t === v.toLocaleLowerCase(); });
    }

    function clonar(valor) {
        return JSON.parse(JSON.stringify(valor == null ? {} : valor));
    }

    function normalizarDatosSecrecion(datos) {
        var valores = datos;
        if (typeof valores === 'string') {
            var texto = valores.trim();
            valores = texto ? JSON.parse(texto) : {};
        }
        if (!valores || typeof valores !== 'object' || Array.isArray(valores)) {
            throw new Error('Los resultados guardados de Secreción Vaginal no tienen un formato válido.');
        }

        var examenSolicitado = String(valores.examenSolicitado || EXAMEN_SOLICITADO);
        if (examenSolicitado.trim().toLocaleLowerCase() === 'secreción vaginal') {
            examenSolicitado = EXAMEN_SOLICITADO;
        }

        var tipoMuestra = String(valores.tipoMuestra || '');
        var fechaRecepcion = String(valores.fechaRecepcion || '');
        var aspectoMacroscopico = String(valores.aspectoMacroscopico || '');

        // Bloque 1 - Examen en fresco (40x). Migración determinista de claves planas antiguas.
        var fresco = clonar(valores.examenEnFresco) || {};
        if (Object.keys(fresco).length === 0) {
            fresco = {
                trichomonas: String(valores.trichomonas || valores['trofozoitos_trichomonas'] || 'No aplica'),
                elementosMicoticos: String(valores.elementos_micoticos_directo || valores.elementosMicoticosFresco || 'No se observaron'),
                pmn: String(valores.pmn_directo || valores.pmnFresco || 'No se observaron'),
                celulasClave: String(valores.celulas_clave_directo || valores.celulasClaveFresco || 'No se observaron'),
                hematies: String(valores.hematies_directo || valores.hematiesFresco || 'No se observaron'),
                phVaginal: String(valores.phVaginal || ''),
                pruebaAminasKOH: String(valores.pruebaAminasKOH || 'No aplica')
            };
        }

        // Bloque 2 - Coloración de Gram (100x).
        var gram = clonar(valores.coloracionGram) || {};
        if (Object.keys(gram).length === 0) {
            gram = {
                bacterias: String(valores.bacterias_gram || valores.bacteriasGram || 'No se observaron'),
                elementosMicoticos: String(valores.elementos_micoticos_gram || valores.elementosMicoticosGram || 'No se observaron'),
                pmn: String(valores.pmn_gram || valores.pmnGram || 'No se observaron'),
                celulasClave: String(valores.celulas_clave_gram || valores.celulasClaveGram || 'No se observaron')
            };
        }

        // Interpretación y notas
        var criteriosNugent = String(valores.criteriosNugent || valores.interpretacion_nugent || 'No aplica');
        var notasObservaciones = String(valores.notasObservaciones || valores.observaciones || '');

        // Bloque 3 - Cultivo / Antibiograma (opcional)
        var solicitarCultivo = valores.solicitarCultivo === true;
        var tipoMuestraCultivo = String(valores.tipoMuestraCultivo || tipoMuestra || '');
        var microorganismosGuardados = Array.isArray(valores.microorganismos) ? valores.microorganismos : [];
        var resultadosCultivo = Array.isArray(valores.resultadosCultivo)
            ? valores.resultadosCultivo.map(function(r) { return String(r == null ? '' : r); })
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

        var metodosGuardados = valores.metodos && typeof valores.metodos === 'object' ? valores.metodos : {};
        var metodos = {
            difusion: metodosGuardados.difusion !== false,
            cmi: metodosGuardados.cmi === true
        };
        if (!metodos.difusion && !metodos.cmi) metodos.difusion = true;

        var antibioticoOmitido = valores.antibiogramaOmitido === true || valores.antibioticoOmitido === true;
        var antibioticosGuardados = Array.isArray(valores.antibioticos) ? valores.antibioticos : [];
        var antibioticos = catalogoAntibioticos.map(function(antibiotico) {
            var existente = antibioticosGuardados.find(function(item) {
                return item && (item.id === antibiotico.id || item.antibiotico === antibiotico.nombre);
            });
            return {
                id: antibiotico.id,
                nombre: antibiotico.nombre,
                seleccionado: !!existente,
                resultados: existente && existente.resultados && typeof existente.resultados === 'object'
                    ? existente.resultados : {}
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
                    ? existente.resultados : {}
            });
        });

        return {
            modulo: TIPO_FORMULARIO,
            version: VERSION,
            examenSolicitado: examenSolicitado,
            tipoMuestra: tipoMuestra,
            fechaRecepcion: fechaRecepcion,
            aspectoMacroscopico: aspectoMacroscopico,
            examenEnFresco: fresco,
            coloracionGram: gram,
            criteriosNugent: criteriosNugent,
            notasObservaciones: notasObservaciones,
            solicitarCultivo: solicitarCultivo,
            tipoMuestraCultivo: tipoMuestraCultivo,
            resultadosCultivo: resultadosCultivo,
            resultadoCultivo: resultadosCultivo[0] || '',
            microorganismos: microorganismos,
            antibioticoOmitido: antibioticoOmitido,
            metodos: metodos,
            antibioticos: antibioticos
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
        contenedor.id = 'sec-formulario';
        contenedor.className = 'formulario-flotante formulario-flotante-secrecion';
        contenedor.style.display = 'none';
        contenedor.innerHTML = [
            '<div class="card border-primary">',
            '    <div class="card-header bg-primary text-white d-flex justify-content-between align-items-center">',
            '        <span><i class="bi bi-droplet-half me-2" aria-hidden="true"></i>SECRECIÓN VAGINAL</span>',
            '        <button type="button" class="btn-close btn-close-white" data-sec-action="cerrar" title="Cerrar" aria-label="Cerrar"></button>',
            '    </div>',
            '    <div class="card-body p-4">',
            '        <div class="row g-3 mb-3">',
            '            <div class="col-md-4">',
            '                <label for="sec-examen-solicitado" class="form-label fw-semibold">Examen solicitado</label>',
            '                <input id="sec-examen-solicitado" class="form-control" type="text">',
            '            </div>',
            '            <div class="col-md-4">',
            '                <label for="sec-tipo-muestra" class="form-label fw-semibold">Tipo de muestra</label>',
            '                <input id="sec-tipo-muestra" class="form-control" type="text" list="sec-tipos-muestra" placeholder="Seleccione o escriba otra secreción">',
            '                <datalist id="sec-tipos-muestra"></datalist>',
            '            </div>',
            '            <div class="col-md-4">',
            '                <label for="sec-fecha-recepcion" class="form-label fw-semibold">Fecha/hora recepción</label>',
            '                <input id="sec-fecha-recepcion" class="form-control" type="datetime-local">',
            '            </div>',
            '        </div>',
            '        <div class="mb-3">',
            '            <label for="sec-aspecto-macroscopico" class="form-label fw-semibold">Aspecto macroscópico</label>',
            '            <textarea id="sec-aspecto-macroscopico" class="form-control" rows="2" placeholder="Color, olor, consistencia, etc."></textarea>',
            '        </div>',

            '        <div class="sec-bloque mb-4 border rounded p-3" id="sec-bloque-fresco">',
            '            <div class="d-flex justify-content-between align-items-center mb-2">',
            '                <h6 class="mb-0 fw-bold text-primary">Bloque 1 · Examen en fresco (40×)</h6>',
            '                <div class="form-check form-switch">',
            '                    <input class="form-check-input" type="checkbox" id="sec-fresco-activo">',
            '                    <label class="form-check-label" for="sec-fresco-activo">Activar examen en fresco</label>',
            '                </div>',
            '            </div>',
            '            <div class="row g-3" id="sec-fresco-campos">',
            '                <div class="col-md-4">',
            '                    <label class="form-label fw-semibold small">Trofozoitos de Trichomonas vaginalis</label>',
            '                    <select id="sec-fresco-trichomonas" class="form-select form-select-sm"></select>',
            '                </div>',
            '                <div class="col-md-4">',
            '                    <label class="form-label fw-semibold small">Elementos Micóticos (Fresco)</label>',
            '                    <select id="sec-fresco-elementos-micoticos" class="form-select form-select-sm"></select>',
            '                </div>',
            '                <div class="col-md-4">',
            '                    <label class="form-label fw-semibold small">Polimorfonucleares (PMN) (Fresco)</label>',
            '                    <select id="sec-fresco-pmn" class="form-select form-select-sm"></select>',
            '                </div>',
            '                <div class="col-md-4">',
            '                    <label class="form-label fw-semibold small">Células Clave (Fresco)</label>',
            '                    <select id="sec-fresco-celulas-clave" class="form-select form-select-sm"></select>',
            '                </div>',
            '                <div class="col-md-4">',
            '                    <label class="form-label fw-semibold small">Hematíes</label>',
            '                    <select id="sec-fresco-hematies" class="form-select form-select-sm"></select>',
            '                </div>',
            '                <div class="col-md-4">',
            '                    <label class="form-label fw-semibold small">pH vaginal</label>',
            '                    <input id="sec-fresco-ph" class="form-control form-control-sm" type="text" placeholder="Ej. 4.5">',
            '                </div>',
            '                <div class="col-md-4">',
            '                    <label class="form-label fw-semibold small">Prueba de aminas (KOH)</label>',
            '                    <select id="sec-fresco-aminas" class="form-select form-select-sm"></select>',
            '                </div>',
            '            </div>',
            '        </div>',

            '        <div class="sec-bloque mb-4 border rounded p-3" id="sec-bloque-gram">',
            '            <h6 class="mb-3 fw-bold text-primary">Bloque 2 · Coloración de Gram (100×)</h6>',
            '            <div class="row g-3">',
            '                <div class="col-md-3">',
            '                    <label class="form-label fw-semibold small">Bacterias (Gram)</label>',
            '                    <select id="sec-gram-bacterias" class="form-select form-select-sm"></select>',
            '                </div>',
            '                <div class="col-md-3">',
            '                    <label class="form-label fw-semibold small">Elementos Micóticos (Gram)</label>',
            '                    <select id="sec-gram-elementos-micoticos" class="form-select form-select-sm"></select>',
            '                </div>',
            '                <div class="col-md-3">',
            '                    <label class="form-label fw-semibold small">Polimorfonucleares (PMN) (Gram)</label>',
            '                    <select id="sec-gram-pmn" class="form-select form-select-sm"></select>',
            '                </div>',
            '                <div class="col-md-3">',
            '                    <label class="form-label fw-semibold small">Células Clave (Gram)</label>',
            '                    <select id="sec-gram-celulas-clave" class="form-select form-select-sm"></select>',
            '                </div>',
            '            </div>',
            '        </div>',

            '        <div class="sec-bloque mb-4 border rounded p-3" id="sec-bloque-interpretacion">',
            '            <div class="d-flex justify-content-between align-items-center mb-2">',
            '                <h6 class="mb-0 fw-bold text-primary">Interpretación y cierre</h6>',
            '                <div class="form-check form-switch">',
            '                    <input class="form-check-input" type="checkbox" id="sec-nugent-activo">',
            '                    <label class="form-check-label" for="sec-nugent-activo">Mostrar Criterios de Nugent</label>',
            '                </div>',
            '            </div>',
            '            <div class="row g-3" id="sec-nugent-campos">',
            '                <div class="col-md-6">',
            '                    <label class="form-label fw-semibold small">Interpretación según Criterios de Nugent</label>',
            '                    <select id="sec-criterios-nugent" class="form-select form-select-sm"></select>',
            '                </div>',
            '            </div>',
            '            <div class="mb-3 mt-2">',
            '                <label for="sec-notas-observaciones" class="form-label fw-semibold small">Notas y Observaciones (Frotis)</label>',
            '                <textarea id="sec-notas-observaciones" class="form-control" rows="3" placeholder="Observaciones del frotis"></textarea>',
            '            </div>',
            '        </div>',

            '        <div class="sec-bloque mb-4 border rounded p-3" id="sec-bloque-cultivo">',
            '            <div class="d-flex justify-content-between align-items-center mb-2">',
            '                <h6 class="mb-0 fw-bold text-primary">Bloque 3 · Cultivo / Antibiograma</h6>',
            '                <div class="form-check form-switch">',
            '                    <input class="form-check-input" type="checkbox" id="sec-cultivo-activo">',
            '                    <label class="form-check-label" for="sec-cultivo-activo">Incluir cultivo y antibiograma</label>',
            '                </div>',
            '            </div>',
            '            <div class="row g-3" id="sec-cultivo-campos">',
            '                <div class="col-md-6">',
            '                    <label class="form-label fw-semibold small">Tipo de muestra (cultivo)</label>',
            '                    <input id="sec-tipo-muestra-cultivo" class="form-control form-control-sm" type="text" list="sec-tipos-muestra">',
            '                </div>',
            '                <div class="col-md-6">',
            '                    <label class="form-label fw-semibold small">Microorganismos / resultados de cultivo</label>',
            '                    <input id="sec-cantidad-microorganismos" type="number" min="1" step="1" value="1" class="form-control form-control-sm">',
            '                </div>',
            '            </div>',
            '            <div id="sec-resultados-cultivo" class="mb-3"></div>',
            '            <div class="form-check form-switch mb-3">',
            '                <input class="form-check-input" type="checkbox" id="sec-omitir-antibiograma">',
            '                <label class="form-check-label" for="sec-omitir-antibiograma">Omitir antibiograma</label>',
            '            </div>',
            '            <div id="sec-antibiograma-config">',
            '                <div class="mb-3">',
            '                    <span class="form-label fw-semibold d-block small">Métodos del antibiograma</span>',
            '                    <div class="d-flex flex-wrap gap-3">',
            '                        <div class="form-check">',
            '                            <input class="form-check-input" type="checkbox" id="sec-metodo-difusion">',
            '                            <label class="form-check-label" for="sec-metodo-difusion">Difusión</label>',
            '                        </div>',
            '                        <div class="form-check">',
            '                            <input class="form-check-input" type="checkbox" id="sec-metodo-cmi">',
            '                            <label class="form-check-label" for="sec-metodo-cmi">CMI</label>',
            '                        </div>',
            '                    </div>',
            '                </div>',
            '                <div class="mb-3">',
            '                    <label for="sec-antibiotico-buscar" class="form-label fw-semibold small">Antibióticos</label>',
            '                    <select id="sec-antibiotico-buscar" class="form-select form-select-sm" aria-label="Buscar antibiótico"><option value=""></option></select>',
            '                    <div id="sec-antibioticos-seleccion" class="mt-2"></div>',
            '                </div>',
            '                <div id="sec-antibiograma-tablas"></div>',
            '            </div>',
            '        </div>',

            '        <div class="d-flex justify-content-end gap-2">',
            '            <button type="button" class="btn btn-secondary" data-sec-action="cerrar"><i class="bi bi-x-lg me-1" aria-hidden="true"></i>Cancelar</button>',
            '            <button type="button" class="btn btn-primary" data-sec-action="guardar"><i class="bi bi-save me-1" aria-hidden="true"></i>Guardar resultados</button>',
            '        </div>',
            '    </div>',
            '</div>'
        ].join('');
        document.body.appendChild(contenedor);
        TIPOS_MUESTRA.forEach(function(tipo) {
            var opcion = document.createElement('option');
            opcion.value = tipo;
            contenedor.querySelector('#sec-tipos-muestra').appendChild(opcion);
        });
        ['sec-fresco-trichomonas', 'sec-fresco-aminas', 'sec-criterios-nugent'].forEach(function(id) {
            var select = document.getElementById(id);
            OPCIONES_SI_NO.concat(id === 'sec-criterios-nugent' ? OPCIONES_NUGENT : []).forEach(function(op) {
                var o = document.createElement('option'); o.value = op; o.textContent = op; select.appendChild(o);
            });
        });
        ['sec-fresco-elementos-micoticos', 'sec-fresco-celulas-clave', 'sec-gram-elementos-micoticos', 'sec-gram-celulas-clave'].forEach(function(id) {
            var select = document.getElementById(id);
            ['No se observaron', 'Blastoconidias gemantes', 'Blastoconidias sin gemación', 'Pseudohifas'].forEach(function(op) {
                var o = document.createElement('option'); o.value = op; o.textContent = op; select.appendChild(o);
            });
        });
        ['sec-fresco-pmn', 'sec-fresco-hematies', 'sec-gram-pmn'].forEach(function(id) {
            var select = document.getElementById(id);
            OPCIONES_CANTIDAD.forEach(function(op) {
                var o = document.createElement('option'); o.value = op; o.textContent = op; select.appendChild(o);
            });
        });
        ['sec-gram-bacterias'].forEach(function(id) {
            var select = document.getElementById(id);
            ['No se observaron', 'Bacilos Gram positivos con morfología lactobacilar', 'No se observaron Bacilos Gram positivos con morfología lactobacilar', 'Bacilos Gram negativos', 'Cocos bacilos Gram variables', 'Bacilos Gram negativos curvos'].forEach(function(op) {
                var o = document.createElement('option'); o.value = op; o.textContent = op; select.appendChild(o);
            });
        });
        return contenedor;
    }

    function obtenerElemento(id) {
        var nodo = document.getElementById(id);
        if (!nodo) throw new Error('No se encontró el control de Secreción Vaginal: ' + id);
        return nodo;
    }

    function aplicarVisibilidadCondicional() {
        var tipoMuestra = obtenerElemento('sec-tipo-muestra').value.trim();
        var vaginal = esMuestraVaginal(tipoMuestra);
        var frescoActivo = obtenerElemento('sec-fresco-activo').checked;
        document.getElementById('sec-fresco-campos').hidden = !frescoActivo;
        document.getElementById('sec-nugent-campos').hidden = !obtenerElemento('sec-nugent-activo').checked || !vaginal;
        document.getElementById('sec-fresco-trichomonas').disabled = !vaginal;
        document.getElementById('sec-fresco-ph').disabled = !vaginal;
        document.getElementById('sec-fresco-aminas').disabled = !vaginal;
        if (!vaginal) {
            obtenerElemento('sec-fresco-trichomonas').value = 'No aplica';
            obtenerElemento('sec-fresco-ph').value = '';
            obtenerElemento('sec-fresco-aminas').value = 'No aplica';
        }
        var cultivoActivo = obtenerElemento('sec-cultivo-activo').checked;
        document.getElementById('sec-cultivo-campos').hidden = !cultivoActivo;
        document.getElementById('sec-resultados-cultivo').hidden = !cultivoActivo;
        document.getElementById('sec-antibiograma-config').hidden = !cultivoActivo || obtenerElemento('sec-omitir-antibiograma').checked;
    }

    function guardarCamposEnDraft() {
        if (!draft) return;
        draft.examenSolicitado = obtenerElemento('sec-examen-solicitado').value.trim();
        draft.tipoMuestra = obtenerElemento('sec-tipo-muestra').value.trim();
        draft.fechaRecepcion = obtenerElemento('sec-fecha-recepcion').value.trim();
        draft.aspectoMacroscopico = obtenerElemento('sec-aspecto-macroscopico').value.trim();

        draft.examenEnFresco = {
            activado: obtenerElemento('sec-fresco-activo').checked,
            trichomonas: obtenerElemento('sec-fresco-trichomonas').value,
            elementosMicoticos: obtenerElemento('sec-fresco-elementos-micoticos').value,
            pmn: obtenerElemento('sec-fresco-pmn').value,
            celulasClave: obtenerElemento('sec-fresco-celulas-clave').value,
            hematies: obtenerElemento('sec-fresco-hematies').value,
            phVaginal: obtenerElemento('sec-fresco-ph').value.trim(),
            pruebaAminasKOH: obtenerElemento('sec-fresco-aminas').value
        };
        draft.coloracionGram = {
            bacterias: obtenerElemento('sec-gram-bacterias').value,
            elementosMicoticos: obtenerElemento('sec-gram-elementos-micoticos').value,
            pmn: obtenerElemento('sec-gram-pmn').value,
            celulasClave: obtenerElemento('sec-gram-celulas-clave').value
        };
        draft.nugentActivo = obtenerElemento('sec-nugent-activo').checked;
        draft.criteriosNugent = obtenerElemento('sec-criterios-nugent').value;
        draft.notasObservaciones = obtenerElemento('sec-notas-observaciones').value.trim();
        draft.solicitarCultivo = obtenerElemento('sec-cultivo-activo').checked;
        draft.tipoMuestraCultivo = obtenerElemento('sec-tipo-muestra-cultivo').value.trim();
        draft.antibioticoOmitido = obtenerElemento('sec-omitir-antibiograma').checked;
        draft.metodos = {
            difusion: obtenerElemento('sec-metodo-difusion').checked,
            cmi: obtenerElemento('sec-metodo-cmi').checked
        };

        var cantidad = Math.max(1, Math.floor(Number(obtenerElemento('sec-cantidad-microorganismos').value) || 1));
        draft.microorganismos = Array.from({ length: cantidad }, function(_item, indice) {
            var nombre = document.getElementById('sec-microorganismo-' + indice);
            return {
                nombre: nombre ? nombre.value.trim() : (draft.microorganismos[indice] ? draft.microorganismos[indice].nombre : '')
            };
        });
        draft.resultadosCultivo = Array.from({ length: cantidad }, function(_item, indice) {
            var resultado = document.getElementById('sec-resultado-cultivo-' + indice);
            return resultado ? resultado.value.trim() : draft.resultadosCultivo[indice] || '';
        });
        formulario.querySelectorAll('[data-sec-quitar-antibiotico]').forEach(function(boton) {
            var antibiotico = draft.antibioticos[Number(boton.dataset.secQuitarAntibiotico)];
            if (antibiotico) antibiotico.seleccionado = true;
        });
        formulario.querySelectorAll('[data-sec-valor]').forEach(function(control) {
            var antibiotico = draft.antibioticos[Number(control.dataset.abxIdx)];
            if (!antibiotico) return;
            var indice = control.dataset.microbioIdx;
            if (!antibiotico.resultados[indice]) antibiotico.resultados[indice] = { difusion: '', cmi: '' };
            antibiotico.resultados[indice][control.dataset.metodo] = control.value.trim();
        });
    }

    function crearFilaCultivo(indice) {
        var grupo = elemento('div', undefined, 'sec-registro mb-3');
        var fila = elemento('div', undefined, 'row g-3');
        var colMicro = elemento('div', undefined, 'col-md-6');
        var labelMicro = elemento('label', 'Microorganismo aislado #' + (indice + 1), 'form-label fw-semibold small');
        labelMicro.htmlFor = 'sec-microorganismo-' + indice;
        var inputMicro = document.createElement('input');
        inputMicro.id = labelMicro.htmlFor;
        inputMicro.className = 'form-control form-control-sm';
        inputMicro.value = (draft.microorganismos[indice] && draft.microorganismos[indice].nombre) || '';
        inputMicro.placeholder = 'Nombre del microorganismo';
        colMicro.appendChild(labelMicro);
        colMicro.appendChild(inputMicro);
        var colResultado = elemento('div', undefined, 'col-md-6');
        var labelResultado = elemento('label', 'Resultado del cultivo #' + (indice + 1), 'form-label fw-semibold small');
        labelResultado.htmlFor = 'sec-resultado-cultivo-' + indice;
        var textarea = document.createElement('textarea');
        textarea.id = labelResultado.htmlFor;
        textarea.className = 'form-control form-control-sm';
        textarea.rows = 2;
        textarea.value = draft.resultadosCultivo[indice] || '';
        textarea.placeholder = 'Describa el resultado del cultivo';
        colResultado.appendChild(labelResultado);
        colResultado.appendChild(textarea);
        fila.appendChild(colMicro);
        fila.appendChild(colResultado);
        grupo.appendChild(fila);
        return grupo;
    }

    function crearTablaAntibiograma() {
        var contenedor = obtenerElemento('sec-antibiograma-tablas');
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
                (microorganismo.nombre ? ' - ' + microorganismo.nombre : ''), 'fw-bold text-primary mt-2'));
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
                        ['', 'Sensible', 'Intermedio', 'Resistente'].forEach(function(opcion) {
                            control.appendChild(new Option(opcion === '' ? 'Seleccionar...' : opcion, opcion));
                        });
                        control.value = valores.difusion || '';
                    }
                    control.className = 'form-control form-control-sm';
                    control.dataset.secValor = '';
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
        if (!formulario) formulario = document.getElementById('sec-formulario') || crearFormulario();
        obtenerElemento('sec-examen-solicitado').value = draft.examenSolicitado;
        obtenerElemento('sec-tipo-muestra').value = draft.tipoMuestra;
        obtenerElemento('sec-fecha-recepcion').value = draft.fechaRecepcion;
        obtenerElemento('sec-aspecto-macroscopico').value = draft.aspectoMacroscopico;

        var fresco = draft.examenEnFresco || {};
        obtenerElemento('sec-fresco-activo').checked = !!fresco.activado;
        obtenerElemento('sec-fresco-trichomonas').value = fresco.trichomonas || 'No aplica';
        obtenerElemento('sec-fresco-elementos-micoticos').value = fresco.elementosMicoticos || 'No se observaron';
        obtenerElemento('sec-fresco-pmn').value = fresco.pmn || 'No se observaron';
        obtenerElemento('sec-fresco-celulas-clave').value = fresco.celulasClave || 'No se observaron';
        obtenerElemento('sec-fresco-hematies').value = fresco.hematies || 'No se observaron';
        obtenerElemento('sec-fresco-ph').value = fresco.phVaginal || '';
        obtenerElemento('sec-fresco-aminas').value = fresco.pruebaAminasKOH || 'No aplica';

        var gram = draft.coloracionGram || {};
        obtenerElemento('sec-gram-bacterias').value = gram.bacterias || 'No se observaron';
        obtenerElemento('sec-gram-elementos-micoticos').value = gram.elementosMicoticos || 'No se observaron';
        obtenerElemento('sec-gram-pmn').value = gram.pmn || 'No se observaron';
        obtenerElemento('sec-gram-celulas-clave').value = gram.celulasClave || 'No se observaron';

        obtenerElemento('sec-nugent-activo').checked = !!draft.nugentActivo;
        obtenerElemento('sec-criterios-nugent').value = draft.criteriosNugent || 'No aplica';
        obtenerElemento('sec-notas-observaciones').value = draft.notasObservaciones;

        obtenerElemento('sec-cultivo-activo').checked = !!draft.solicitarCultivo;
        obtenerElemento('sec-tipo-muestra-cultivo').value = draft.tipoMuestraCultivo;
        obtenerElemento('sec-cantidad-microorganismos').value = String(draft.microorganismos.length);
        obtenerElemento('sec-omitir-antibiograma').checked = draft.antibioticoOmitido;
        obtenerElemento('sec-metodo-difusion').checked = draft.metodos.difusion;
        obtenerElemento('sec-metodo-cmi').checked = draft.metodos.cmi;

        var cultivos = obtenerElemento('sec-resultados-cultivo');
        cultivos.replaceChildren();
        draft.microorganismos.forEach(function(_m, indice) {
            cultivos.appendChild(crearFilaCultivo(indice));
        });

        aplicarVisibilidadCondicional();
        actualizarAntibioticosSeleccionados();
        crearTablaAntibiograma();
    }

    function actualizarAntibioticosSeleccionados() {
        var contenedor = obtenerElemento('sec-antibioticos-seleccion');
        contenedor.replaceChildren();
        draft.antibioticos.filter(function(item) { return item.seleccionado; })
            .forEach(function(abx, indice) {
                var chip = elemento('div', undefined, 'sec-antibiotico-chip');
                chip.appendChild(elemento('span', abx.nombre, 'fw-semibold'));
                var boton = document.createElement('button');
                boton.type = 'button';
                boton.className = 'btn-close';
                boton.title = 'Quitar ' + abx.nombre;
                boton.setAttribute('aria-label', 'Quitar ' + abx.nombre);
                boton.dataset.secQuitarAntibiotico = String(draft.antibioticos.indexOf(abx));
                boton.addEventListener('click', function() {
                    guardarCamposEnDraft();
                    var quitar = draft.antibioticos[Number(boton.dataset.secQuitarAntibiotico)];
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
        if (formulario.dataset.secEventosInicializados === 'true') return;
        formulario.querySelectorAll('[data-sec-action="cerrar"]').forEach(function(boton) {
            boton.addEventListener('click', cerrarFormularioSecrecion);
        });
        formulario.querySelector('[data-sec-action="guardar"]').addEventListener('click', guardarFormularioSecrecion);
        obtenerElemento('sec-tipo-muestra').addEventListener('change', aplicarVisibilidadCondicional);
        obtenerElemento('sec-tipo-muestra').addEventListener('input', aplicarVisibilidadCondicional);
        ['sec-fresco-activo', 'sec-nugent-activo', 'sec-cultivo-activo', 'sec-omitir-antibiograma', 'sec-metodo-difusion', 'sec-metodo-cmi'].forEach(function(id) {
            obtenerElemento(id).addEventListener('change', function() {
                guardarCamposEnDraft();
                aplicarVisibilidadCondicional();
                if (id === 'sec-metodo-difusion' || id === 'sec-metodo-cmi') {
                    if (!draft.metodos.difusion && !draft.metodos.cmi) {
                        var metodo = id === 'sec-metodo-cmi' ? 'sec-metodo-cmi' : 'sec-metodo-difusion';
                        obtenerElemento(metodo).checked = true;
                        draft.metodos[metodo === 'sec-metodo-cmi' ? 'cmi' : 'difusion'] = true;
                    }
                    crearTablaAntibiograma();
                }
                renderizarFormulario();
            });
        });
        obtenerElemento('sec-cantidad-microorganismos').addEventListener('change', function() {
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
        var buscar = window.jQuery ? window.jQuery('#sec-antibiotico-buscar') : null;
        if (buscar && window.jQuery.fn.select2) {
            buscar.select2({
                data: catalogoAntibioticos.map(function(item) { return { id: item.id, text: item.nombre }; }),
                placeholder: 'Buscar antibiótico...', width: '100%', theme: 'bootstrap-5'
            });
            buscar.on('select2:select', function(event) {
                guardarCamposEnDraft();
                var seleccionado = draft.antibioticos.find(function(item) { return item.id === event.params.data.id; });
                if (seleccionado) seleccionado.seleccionado = true;
                renderizarFormulario();
                buscar.val('').trigger('change');
            });
        } else {
            var selector = obtenerElemento('sec-antibiotico-buscar');
            selector.replaceChildren(new Option('Buscar antibiótico...', ''));
            catalogoAntibioticos.forEach(function(item) { selector.appendChild(new Option(item.nombre, item.id)); });
            selector.addEventListener('change', function() {
                if (!this.value) return;
                guardarCamposEnDraft();
                var seleccionado = draft.antibioticos.find(function(item) { return item.id === this.value; }.bind(this));
                if (seleccionado) seleccionado.seleccionado = true;
                this.value = '';
                renderizarFormulario();
            });
        }
        formulario.dataset.secEventosInicializados = 'true';
    }

    async function abrirFormularioSecrecion(examenId) {
        var examen = (window.examenesOrden || []).find(function(item) { return item.id === examenId; });
        if (!examen) {
            window.Notifications.error('No se encontró el examen Secreción Vaginal.');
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
            console.error('[SecrecionModule] Error cargando antibióticos:', error);
            window.Notifications.error('No se pudo cargar el catálogo de antibióticos: ' + error.message);
            return;
        }
        examenEditandoId = examenId;
        draft = normalizarDatosSecrecion(examen.resultado || {});
        if (!formulario) formulario = document.getElementById('sec-formulario') || crearFormulario();
        renderizarFormulario();
        inicializarEventos();
        formulario.style.display = 'block';
        formulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    async function guardarFormularioSecrecion() {
        if (!examenEditandoId || !draft) {
            window.Notifications.error('No se encontró el resultado de Secreción Vaginal que se va a guardar.');
            return;
        }
        guardarCamposEnDraft();
        if (!draft.tipoMuestra) {
            window.Notifications.warning('Indique el tipo de muestra para guardar.');
            obtenerElemento('sec-tipo-muestra').focus();
            return;
        }
        var orden = window.pacienteActivo ? window.pacienteActivo.orden :
            (window.getOrden ? window.getOrden() : '');
        if (!orden || !window.api || typeof window.api.guardarPacienteExamenes !== 'function') {
            window.Notifications.error('No está disponible el guardado de Secreción Vaginal para esta orden.');
            return;
        }
        var datos = {
            modulo: TIPO_FORMULARIO,
            version: VERSION,
            examenSolicitado: draft.examenSolicitado || EXAMEN_SOLICITADO,
            tipoMuestra: draft.tipoMuestra,
            fechaRecepcion: draft.fechaRecepcion,
            aspectoMacroscopico: draft.aspectoMacroscopico,
            examenEnFresco: draft.examenEnFresco,
            coloracionGram: draft.coloracionGram,
            nugentActivo: draft.nugentActivo,
            criteriosNugent: draft.criteriosNugent,
            notasObservaciones: draft.notasObservaciones,
            solicitarCultivo: draft.solicitarCultivo,
            tipoMuestraCultivo: draft.tipoMuestraCultivo,
            resultadosCultivo: draft.resultadosCultivo,
            resultadoCultivo: draft.resultadoCultivo,
            microorganismos: draft.microorganismos,
            antibioticoOmitido: draft.antibioticoOmitido,
            metodos: draft.metodos,
            antibioticos: draft.antibioticos.filter(function(item) { return item.seleccionado; })
                .map(function(item) {
                    return {
                        id: item.id,
                        antibiotico: item.nombre,
                        resultados: item.resultados
                    };
                })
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
            console.error('[SecrecionModule] Error al guardar:', error);
            window.Notifications.error('Error al guardar Secreción Vaginal: ' + error.message);
            return;
        }
        var examen = (window.examenesOrden || []).find(function(item) { return item.id === examenEditandoId; });
        examen.resultado = resultado;
        examen.tipo = TIPO_FORMULARIO;
        examen.tipoFormulario = TIPO_FORMULARIO;
        examen.nombre = EXAMEN_SOLICITADO;
        if (window.pacienteActivo) window.pacienteActivo.examenes = JSON.parse(JSON.stringify(window.examenesOrden));
        cerrarFormularioSecrecion();
        window.renderizarTablaExamenes();
        window.Notifications.success('Resultados de Secreción Vaginal guardados correctamente.');
    }

    function cerrarFormularioSecrecion() {
        if (formulario) formulario.style.display = 'none';
        examenEditandoId = null;
        draft = null;
    }

    function escapeHtml(texto) {
        return String(texto == null ? '' : texto)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function filasPresentes(filas) {
        return filas.filter(function(campo) {
            return campo.valor !== undefined && campo.valor !== null && String(campo.valor).trim() !== '';
        });
    }

    function tablaReporteHtml(encabezados, filas, mensajeVacio) {
        var filasTabla = filas.length
            ? filas
            : [['—', mensajeVacio].concat(encabezados.length > 2 ? ['—'] : [])];
        return '<table class="table table-sm pdf-urocultivo-tabla"><thead><tr>' +
            encabezados.map(function(encabezado) { return '<th>' + escapeHtml(encabezado) + '</th>'; }).join('') +
            '</tr></thead><tbody>' +
            filasTabla.map(function(fila) {
                return '<tr>' + fila.map(function(valor) {
                    return '<td>' + escapeHtml(valor) + '</td>';
                }).join('') + '</tr>';
            }).join('') +
            '</tbody></table>';
    }

    function bloqueFrescoHtml(datos) {
        var f = datos.examenEnFresco || {};
        var filas = filasPresentes([
            { titulo: 'Trofozoitos de Trichomonas vaginalis', valor: f.trichomonas },
            { titulo: 'Elementos Micóticos (Fresco)', valor: f.elementosMicoticos },
            { titulo: 'Polimorfonucleares (PMN) (Fresco)', valor: f.pmn },
            { titulo: 'Células Clave (Fresco)', valor: f.celulasClave },
            { titulo: 'Hematíes', valor: f.hematies }
        ]).map(function(campo) { return [campo.titulo, campo.valor]; });
        return tablaReporteHtml(['PARÁMETRO', 'RESULTADO'], filas, 'No registrado.');
    }

    function bloqueGramHtml(datos) {
        var g = datos.coloracionGram || {};
        var filas = filasPresentes([
            { titulo: 'Bacterias (Gram)', valor: g.bacterias },
            { titulo: 'Elementos Micóticos (Gram)', valor: g.elementosMicoticos },
            { titulo: 'Polimorfonucleares (PMN) (Gram)', valor: g.pmn },
            { titulo: 'Células Clave (Gram)', valor: g.celulasClave }
        ]).map(function(campo) { return [campo.titulo, campo.valor]; });
        return tablaReporteHtml(['PARÁMETRO', 'RESULTADO'], filas, 'No registrado.');
    }

    function bloqueCultivoHtml(datos) {
        var filasCultivo = [];
        if (datos.tipoMuestraCultivo) filasCultivo.push(['Tipo de muestra (cultivo)', datos.tipoMuestraCultivo]);
        (datos.microorganismos || []).forEach(function(micro, indice) {
            if (micro.nombre) filasCultivo.push(['Microorganismo aislado #' + (indice + 1), micro.nombre]);
        });
        (datos.resultadosCultivo || []).forEach(function(resultado, indice) {
            if (resultado) filasCultivo.push(['Resultado del cultivo #' + (indice + 1), resultado]);
        });
        var html = tablaReporteHtml(
            ['PARÁMETRO', 'RESULTADO'],
            filasCultivo,
            'Cultivo solicitado; sin resultados registrados.'
        );
        if (!datos.antibioticoOmitido) {
            var metodos = [];
            if (datos.metodos && datos.metodos.difusion) metodos.push('Difusión');
            if (datos.metodos && datos.metodos.cmi) metodos.push('CMI');
            (datos.microorganismos || []).forEach(function(micro, indiceMicro) {
                var filas = (datos.antibioticos || []).map(function(abx) {
                    return { nombre: abx.antibiotico || abx.nombre, valores: abx.resultados[String(indiceMicro)] || {} };
                }).filter(function(fila) {
                    return metodos.some(function(m) { return String(fila.valores[m.toLocaleLowerCase() === 'difusión' ? 'difusion' : m.toLocaleLowerCase()] || '').trim(); });
                });
                if (!filas.length) return;
                html += '<div class="sec-reporte-bloque"><h6>Antibiograma' +
                    (micro.nombre ? ' · ' + escapeHtml(micro.nombre) : '') +
                    ' · Método: ' + metodos.join(' y ') + '</h6><table class="table table-sm sec-reporte-tabla"><thead><tr><th>Antibiótico</th>' +
                    metodos.map(function(m) { return '<th>' + escapeHtml(m) + '</th>'; }).join('') +
                    '</tr></thead><tbody>';
                filas.forEach(function(fila) {
                    html += '<tr><td>' + escapeHtml(fila.nombre) + '</td>' +
                        metodos.map(function(m) {
                            var clave = m.toLocaleLowerCase() === 'difusión' ? 'difusion' : m.toLocaleLowerCase();
                            return '<td>' + escapeHtml(fila.valores[clave] || '-') + '</td>';
                        }).join('') + '</tr>';
                });
                html += '</tbody></table></div>';
            });
        } else {
            html += tablaReporteHtml(['PARÁMETRO', 'RESULTADO'], [['Antibiograma', 'Omitido']], '');
        }
        return html;
    }

    function renderizarReporteSecrecionEnHTML(datos) {
        if (!datos) return '';
        var html = '<section class="pdf-secrecion sec-reporte">';
        html += '<div class="sec-reporte-header"><span>SECRECIÓN VAGINAL</span></div>';
        html += tablaReporteHtml(
            ['EXAMEN SOLICITADO', 'MUESTRA'],
            [[datos.examenSolicitado || '—', datos.tipoMuestra || '—']],
            ''
        );
        if (datos.fechaRecepcion) {
            html += '<div class="pdf-urocultivo-examen"><strong>FECHA/HORA RECEPCIÓN</strong><span>' +
                escapeHtml(datos.fechaRecepcion) + '</span></div>';
        }
        if (datos.aspectoMacroscopico) {
            html += '<div class="pdf-urocultivo-seccion"><h6>ASPECTO MACROSCÓPICO</h6><p class="pdf-urocultivo-resultado">' +
                escapeHtml(datos.aspectoMacroscopico) + '</p></div>';
        }

        var f = datos.examenEnFresco || {};
        var filasQuimicas = filasPresentes([
            { titulo: 'pH vaginal', valor: f.phVaginal, referencia: '—' },
            {
                titulo: 'Prueba de aminas (KOH)',
                valor: f.pruebaAminasKOH && f.pruebaAminasKOH !== 'No aplica' ? f.pruebaAminasKOH : '',
                referencia: '—'
            }
        ]).map(function(campo) { return [campo.titulo, campo.valor, campo.referencia]; });
        html += '<section class="pdf-urocultivo-seccion"><h6>1. PRUEBAS QUÍMICAS</h6>' +
            tablaReporteHtml(['PARÁMETRO', 'RESULTADO', 'VALOR DE REFERENCIA'], filasQuimicas, 'No registrado.') +
            '</section>';

        var filasFresco = f.activado
            ? null
            : [['Examen directo en fresco', 'No realizado en esta orden.']];
        html += '<section class="pdf-urocultivo-seccion"><h6>2. EXAMEN DIRECTO EN FRESCO (40X)</h6>' +
            (filasFresco
                ? tablaReporteHtml(['PARÁMETRO', 'RESULTADO'], filasFresco, '')
                : bloqueFrescoHtml(datos)) +
            '</section>';
        html += '<section class="pdf-urocultivo-seccion"><h6>3. TINCIÓN DE GRAM (100X)</h6>' +
            bloqueGramHtml(datos) + '</section>';

        var filasInterpretacion = [];
        if (datos.nugentActivo && esMuestraVaginal(datos.tipoMuestra) &&
            datos.criteriosNugent && datos.criteriosNugent !== 'No aplica') {
            filasInterpretacion.push(['Criterios de Nugent', datos.criteriosNugent]);
        }
        if (datos.notasObservaciones) filasInterpretacion.push(['Notas y Observaciones (Frotis)', datos.notasObservaciones]);
        html += '<section class="pdf-urocultivo-seccion pdf-urocultivo-observaciones"><h6>4. CONCLUSIÓN / ORIENTACIÓN MICROBIOLÓGICA</h6>' +
            (filasInterpretacion.length
                ? tablaReporteHtml(['PARÁMETRO', 'RESULTADO'], filasInterpretacion, '')
                : '<p class="pdf-urocultivo-resultado">Sin interpretación registrada.</p>') +
            '</section>';

        html += '<section class="pdf-urocultivo-seccion"><h6>5. CULTIVO / ANTIBIOGRAMA</h6>' +
            (datos.solicitarCultivo
                ? bloqueCultivoHtml(datos)
                : '<p class="pdf-urocultivo-resultado">No solicitado en esta orden.</p>') +
            '</section>';

        return html + '</section>';
    }

    function renderizarReporteSecrecionEnPDF(doc, datos, startY, onNewPage, pageStartY) {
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

        function escribirTituloSeccion(titulo) {
            paginaSiNecesaria(12);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.setTextColor(31, 78, 104);
            doc.text(titulo, 14, y);
            doc.setDrawColor(201, 220, 237);
            doc.line(14, y + 2, anchoPagina - 14, y + 2);
            y += 7;
        }

        function escribirTabla(encabezados, filas, mensajeVacio) {
            var filasTabla = filas.length
                ? filas
                : [['—', mensajeVacio].concat(encabezados.length > 2 ? ['—'] : [])];
            paginaSiNecesaria(12);
            var paginaInicial = doc.getNumberOfPages();
            doc.autoTable({
                startY: y,
                head: [encabezados],
                body: filasTabla,
                theme: 'grid',
                margin: {
                    top: Number.isFinite(Number(pageStartY)) ? Number(pageStartY) : 45,
                    right: 14,
                    bottom: margenInferior,
                    left: 14
                },
                styles: {
                    font: 'helvetica',
                    fontSize: 8,
                    textColor: [23, 33, 43],
                    lineColor: [220, 229, 237],
                    lineWidth: 0.1,
                    cellPadding: 2,
                    overflow: 'linebreak'
                },
                headStyles: {
                    fillColor: [238, 245, 251],
                    textColor: [31, 78, 104],
                    fontStyle: 'bold'
                },
                rowPageBreak: 'avoid',
                didDrawPage: function() {
                    if (doc.getNumberOfPages() > paginaInicial && typeof onNewPage === 'function') {
                        onNewPage({ pageNumber: doc.getNumberOfPages() });
                    }
                }
            });
            y = doc.lastAutoTable.finalY + 5;
        }

        paginaSiNecesaria(18);
        doc.setFillColor(232, 241, 250);
        doc.setDrawColor(190, 210, 230);
        doc.roundedRect(14, y - 4, ancho, 9, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(31, 78, 104);
        doc.text('SECRECIÓN VAGINAL', anchoPagina / 2, y + 1.5, { align: 'center' });
        y += 10;

        escribirTabla(
            ['EXAMEN SOLICITADO', 'MUESTRA'],
            [[datos.examenSolicitado || '—', datos.tipoMuestra || '—']],
            ''
        );
        if (datos.fechaRecepcion) escribirCampo('FECHA/HORA RECEPCIÓN', datos.fechaRecepcion);
        if (datos.aspectoMacroscopico) escribirCampo('ASPECTO MACROSCÓPICO', datos.aspectoMacroscopico);

        var f = datos.examenEnFresco || {};
        var filasQuimicas = filasPresentes([
            { titulo: 'pH vaginal', valor: f.phVaginal, referencia: '—' },
            {
                titulo: 'Prueba de aminas (KOH)',
                valor: f.pruebaAminasKOH && f.pruebaAminasKOH !== 'No aplica' ? f.pruebaAminasKOH : '',
                referencia: '—'
            }
        ]).map(function(campo) { return [campo.titulo, campo.valor, campo.referencia]; });
        escribirTituloSeccion('1. PRUEBAS QUÍMICAS');
        escribirTabla(
            ['PARÁMETRO', 'RESULTADO', 'VALOR DE REFERENCIA'],
            filasQuimicas,
            'No registrado.'
        );

        var filasFresco = f.activado
            ? filasPresentes([
                { titulo: 'Trofozoitos de Trichomonas vaginalis', valor: f.trichomonas },
                { titulo: 'Elementos Micóticos (Fresco)', valor: f.elementosMicoticos },
                { titulo: 'Polimorfonucleares (PMN) (Fresco)', valor: f.pmn },
                { titulo: 'Células Clave (Fresco)', valor: f.celulasClave },
                { titulo: 'Hematíes', valor: f.hematies }
            ]).map(function(campo) { return [campo.titulo, campo.valor]; })
            : [['Examen directo en fresco', 'No realizado en esta orden.']];
        escribirTituloSeccion('2. EXAMEN DIRECTO EN FRESCO (40X)');
        escribirTabla(['PARÁMETRO', 'RESULTADO'], filasFresco, 'No registrado.');

        var g = datos.coloracionGram || {};
        var filasGram = filasPresentes([
            { titulo: 'Bacterias (Gram)', valor: g.bacterias },
            { titulo: 'Elementos Micóticos (Gram)', valor: g.elementosMicoticos },
            { titulo: 'Polimorfonucleares (PMN) (Gram)', valor: g.pmn },
            { titulo: 'Células Clave (Gram)', valor: g.celulasClave }
        ]).map(function(campo) { return [campo.titulo, campo.valor]; });
        escribirTituloSeccion('3. TINCIÓN DE GRAM (100X)');
        escribirTabla(['PARÁMETRO', 'RESULTADO'], filasGram, 'No registrado.');

        var filasInterpretacion = [];
        if (datos.nugentActivo && esMuestraVaginal(datos.tipoMuestra) &&
            datos.criteriosNugent && datos.criteriosNugent !== 'No aplica') {
            filasInterpretacion.push(['Criterios de Nugent', datos.criteriosNugent]);
        }
        if (datos.notasObservaciones) {
            filasInterpretacion.push(['Notas y Observaciones (Frotis)', datos.notasObservaciones]);
        }
        escribirTituloSeccion('4. CONCLUSIÓN / ORIENTACIÓN MICROBIOLÓGICA');
        escribirTabla(['PARÁMETRO', 'RESULTADO'], filasInterpretacion, 'Sin interpretación registrada.');

        escribirTituloSeccion('5. CULTIVO / ANTIBIOGRAMA');
        if (!datos.solicitarCultivo) {
            escribirCampo('Cultivo / antibiograma', 'No solicitado en esta orden.');
        } else {
            var filasCultivo = [];
            if (datos.tipoMuestraCultivo) {
                filasCultivo.push(['Tipo de muestra (cultivo)', datos.tipoMuestraCultivo]);
            }
            (datos.microorganismos || []).forEach(function(micro, indice) {
                if (micro.nombre) filasCultivo.push(['Microorganismo aislado #' + (indice + 1), micro.nombre]);
            });
            (datos.resultadosCultivo || []).forEach(function(resultado, indice) {
                if (resultado) filasCultivo.push(['Resultado del cultivo #' + (indice + 1), resultado]);
            });
            escribirTabla(
                ['PARÁMETRO', 'RESULTADO'],
                filasCultivo,
                'Cultivo solicitado; sin resultados registrados.'
            );

            if (datos.antibioticoOmitido) {
                escribirTabla(['PARÁMETRO', 'RESULTADO'], [['Antibiograma', 'Omitido']], '');
            } else {
                var metodos = [];
                if (datos.metodos && datos.metodos.difusion) metodos.push({ id: 'difusion', nombre: 'Difusión' });
                if (datos.metodos && datos.metodos.cmi) metodos.push({ id: 'cmi', nombre: 'CMI' });
                if (metodos.length === 0) {
                    escribirCampo('Antibiograma', 'Sin método seleccionado.');
                } else {
                    var hayAntibiograma = false;
                    (datos.microorganismos || []).forEach(function(micro, indiceMicro) {
                        var filas = (datos.antibioticos || []).map(function(abx) {
                            var resultados = abx.resultados || {};
                            return {
                                nombre: abx.antibiotico || abx.nombre,
                                valores: resultados[String(indiceMicro)] || {}
                            };
                        }).filter(function(fila) {
                            return metodos.some(function(metodo) {
                                return String(fila.valores[metodo.id] || '').trim();
                            });
                        });
                        if (!filas.length) return;
                        hayAntibiograma = true;
                        paginaSiNecesaria(10);
                        doc.setFont('helvetica', 'bold');
                        doc.setFontSize(8);
                        doc.setTextColor(31, 78, 104);
                        doc.text('ANTIBIOGRAMA' + (micro.nombre ? ' · ' + micro.nombre : ''), 14, y);
                        y += 4;
                        var paginaInicial = doc.getNumberOfPages();
                        doc.autoTable({
                            startY: y,
                            head: [['ANTIBIÓTICO'].concat(metodos.map(function(metodo) { return metodo.nombre; }))],
                            body: filas.map(function(fila) {
                                return [fila.nombre].concat(metodos.map(function(metodo) {
                                    return fila.valores[metodo.id] || '—';
                                }));
                            }),
                            theme: 'grid',
                            margin: {
                                top: Number.isFinite(Number(pageStartY)) ? Number(pageStartY) : 45,
                                right: 14,
                                bottom: margenInferior,
                                left: 14
                            },
                            styles: {
                                font: 'helvetica',
                                fontSize: 8,
                                textColor: [23, 33, 43],
                                lineColor: [220, 229, 237],
                                lineWidth: 0.1,
                                cellPadding: 2,
                                overflow: 'linebreak'
                            },
                            headStyles: {
                                fillColor: [238, 245, 251],
                                textColor: [31, 78, 104],
                                fontStyle: 'bold'
                            },
                            rowPageBreak: 'avoid',
                            didDrawPage: function() {
                                if (doc.getNumberOfPages() > paginaInicial && typeof onNewPage === 'function') {
                                    onNewPage({ pageNumber: doc.getNumberOfPages() });
                                }
                            }
                        });
                        y = doc.lastAutoTable.finalY + 5;
                    });
                    if (!hayAntibiograma) escribirCampo('Antibiograma', 'Sin resultados registrados.');
                }
            }
        }

        doc.setTextColor(25, 25, 25);
        return y + 2;
    }

    window.SecrecionModule = {
        esExamenSecrecion: esExamenSecrecion,
        esMuestraVaginal: esMuestraVaginal,
        normalizarDatosSecrecion: normalizarDatosSecrecion,
        renderizarReporteSecrecionEnHTML: renderizarReporteSecrecionEnHTML,
        renderizarReporteSecrecionEnPDF: renderizarReporteSecrecionEnPDF,
        abrirFormularioSecrecion: abrirFormularioSecrecion,
        guardarFormularioSecrecion: guardarFormularioSecrecion,
        cerrarFormularioSecrecion: cerrarFormularioSecrecion
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = window.SecrecionModule;
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
