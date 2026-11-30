(function(window, document) {
    'use strict';

    var MODULO_BK = 'baciloscopia_bk';
    var EXAMEN_SOLICITADO_BK = 'Baciloscopía (BK / BAAR).';
    var PARAMETROS_TECNICOS_BK = [
        '*Límite de detección: requiere una carga bacteriana mínima de 5.000 a 10.000 BAAR por mililitro de muestra para ser positiva.',
        '*Sensibilidad: baja (oscila entre 40% y 80%); un resultado negativo no descarta la enfermedad si hay baja carga bacilar o muestras inadecuadas.',
        '*Especificidad: muy alta (cercana al 100%); un resultado positivo confirma casi inequívocamente la presencia de micobacterias. La baciloscopía no distingue M. tuberculosis de micobacterias no tuberculosas.'
    ].join('\n');
    var ESCALA_POSITIVIDAD_BK = {
        'Negativo (-)': {
            hallazgo: 'No se observan BAAR en los 100 campos examinados.',
            interpretacion: 'Ausencia de bacilos visibles; no descarta TB.'
        },
        'Contable / Escaso': {
            hallazgo: '1 a 9 BAAR en 100 campos.',
            interpretacion: 'Positividad baja; posible carga muy baja.'
        },
        'Positivo (+)': {
            hallazgo: '10 a 99 BAAR en 100 campos.',
            interpretacion: 'Infección activa probable.'
        },
        'Positivo (++)': {
            hallazgo: '1 a 10 BAAR por campo en 50 campos.',
            interpretacion: 'Positividad moderada; carga bacilar significativa.'
        },
        'Positivo (+++)': {
            hallazgo: 'Más de 10 BAAR por campo en 20 campos.',
            interpretacion: 'Alta carga bacilar; paciente altamente contagioso.'
        }
    };

    var examenBkEditandoId = null;
    var formularioBk = null;

    function obtenerElementoBk(id) {
        var elemento = document.getElementById(id);
        if (!elemento) throw new Error('No se encontró el elemento del formulario BK: ' + id);
        return elemento;
    }

    function crearFormularioBk() {
        var contenedor = document.createElement('div');
        contenedor.id = 'bk-formulario';
        contenedor.className = 'formulario-flotante formulario-flotante-bk';
        contenedor.style.display = 'none';
        contenedor.innerHTML = `
            <div class="card border-primary">
                <div class="card-header bg-primary text-white d-flex justify-content-between align-items-center">
                    <span><i class="bi bi-search me-2" aria-hidden="true"></i>BACILOSCOPÍA (BK / BAAR)</span>
                    <button type="button" class="btn-close btn-close-white" data-bk-action="cerrar" title="Cerrar formulario" aria-label="Cerrar formulario"></button>
                </div>
                <div class="card-body p-4">
                    <div class="alert alert-info py-2" role="note">La baciloscopía negativa no descarta tuberculosis. Interpretar junto con la calidad de la muestra y el contexto clínico; considerar pruebas moleculares o cultivo según criterio médico.</div>
                    <div class="row g-3 mb-3">
                        <div class="col-md-5">
                            <label for="bk-examen-solicitado" class="form-label fw-semibold">Examen solicitado</label>
                            <input id="bk-examen-solicitado" class="form-control" type="text">
                        </div>
                        <div class="col-md-7">
                            <label for="bk-tipo-muestra" class="form-label fw-semibold">Tipo de muestra</label>
                            <input id="bk-tipo-muestra" class="form-control" type="text" list="bk-tipos-muestra" placeholder="Seleccione o escriba otra muestra biológica">
                            <datalist id="bk-tipos-muestra">
                                <option value="Esputo (1ra muestra)"></option>
                                <option value="Esputo (2da muestra)"></option>
                                <option value="Esputo seriado"></option>
                                <option value="Lavado broncoalveolar"></option>
                                <option value="Orina"></option>
                                <option value="Líquido cefalorraquídeo"></option>
                            </datalist>
                        </div>
                    </div>
                    <div class="row g-3 mb-3">
                        <div class="col-md-6">
                            <label for="bk-aspecto-macroscopico" class="form-label fw-semibold">Aspecto macroscópico de la muestra</label>
                            <input id="bk-aspecto-macroscopico" class="form-control" type="text" list="bk-aspectos-muestra" placeholder="Seleccione o describa el aspecto">
                            <datalist id="bk-aspectos-muestra">
                                <option value="Mucopurulento"></option>
                                <option value="Mucopurulento con estrías sanguinolentas"></option>
                                <option value="Salival"></option>
                                <option value="Hemoptoico"></option>
                                <option value="Seroso"></option>
                            </datalist>
                        </div>
                        <div class="col-md-6">
                            <label for="bk-metodo-tincion" class="form-label fw-semibold">Método / tinción</label>
                            <select id="bk-metodo-tincion" class="form-select">
                                <option value="Tinción de Ziehl-Neelsen">Tinción de Ziehl-Neelsen</option>
                                <option value="Fluorescencia / Auramina">Fluorescencia / Auramina</option>
                            </select>
                        </div>
                    </div>
                    <div class="mb-3">
                        <label for="bk-grado-resultado" class="form-label fw-semibold">Resultado y escala de positividad BAAR</label>
                        <select id="bk-grado-resultado" class="form-select">
                            <option value="">Seleccione el resultado...</option>
                            <option value="Negativo (-)">Negativo (-)</option>
                            <option value="Contable / Escaso">Contable / Escaso</option>
                            <option value="Positivo (+)">Positivo (+)</option>
                            <option value="Positivo (++)">Positivo (++)</option>
                            <option value="Positivo (+++)">Positivo (+++)</option>
                        </select>
                    </div>
                    <div class="row g-3 mb-3">
                        <div class="col-md-6">
                            <label for="bk-hallazgo-microscopico" class="form-label fw-semibold">Hallazgo microscópico (Ziehl-Neelsen)</label>
                            <textarea id="bk-hallazgo-microscopico" class="form-control" rows="3" placeholder="Describa el hallazgo y, si aplica, el conteo exacto de BAAR"></textarea>
                        </div>
                        <div class="col-md-6">
                            <label for="bk-interpretacion-clinica" class="form-label fw-semibold">Interpretación clínica</label>
                            <textarea id="bk-interpretacion-clinica" class="form-control" rows="3" placeholder="Interpretación editable; correlacionar con el cuadro clínico"></textarea>
                        </div>
                    </div>
                    <div class="mb-3">
                        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                            <label for="bk-observaciones" class="form-label fw-semibold mb-0">Observaciones</label>
                            <div class="d-flex flex-wrap gap-2 bk-acciones-observaciones">
                                <button type="button" class="btn btn-sm btn-outline-primary bk-boton-icono" data-bk-action="parametros" title="Insertar o actualizar parámetros técnicos" aria-label="Insertar o actualizar parámetros técnicos"><i class="bi bi-clipboard2-pulse" aria-hidden="true"></i></button>
                                <button type="button" class="btn btn-sm btn-outline-warning bk-boton-icono" data-bk-action="muestra-inadecuada" title="Añadir nota de muestra salival o inadecuada" aria-label="Añadir nota de muestra salival o inadecuada"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i></button>
                                <button type="button" class="btn btn-sm btn-outline-info bk-boton-icono" data-bk-action="prueba-complementaria" title="Sugerir prueba complementaria" aria-label="Sugerir prueba complementaria"><i class="bi bi-clipboard2-plus" aria-hidden="true"></i></button>
                            </div>
                        </div>
                        <textarea id="bk-observaciones" class="form-control font-monospace" rows="7" placeholder="Ingrese observaciones; use * para las viñetas"></textarea>
                        <div class="form-check mt-2">
                            <input id="bk-incluir-parametros-tecnicos" class="form-check-input" type="checkbox">
                            <label for="bk-incluir-parametros-tecnicos" class="form-check-label">Incluir parámetros técnicos de referencia en el reporte</label>
                        </div>
                    </div>
                    <div class="d-flex justify-content-end gap-2">
                        <button type="button" class="btn btn-secondary" data-bk-action="cerrar"><i class="bi bi-x-lg me-1" aria-hidden="true"></i>Cancelar</button>
                        <button type="button" class="btn btn-primary" data-bk-action="guardar"><i class="bi bi-save me-1" aria-hidden="true"></i>Guardar resultados</button>
                    </div>
                </div>
            </div>`;
        document.body.appendChild(contenedor);
        return contenedor;
    }

    function renderFormularioBk() {
        if (!formularioBk) formularioBk = document.getElementById('bk-formulario') || crearFormularioBk();
        if (formularioBk.dataset.bkEventosInicializados !== 'true') {
            formularioBk.querySelectorAll('[data-bk-action="cerrar"]').forEach(function(boton) {
                boton.addEventListener('click', cerrarFormularioBk);
            });
            formularioBk.querySelector('[data-bk-action="guardar"]').addEventListener('click', guardarFormularioBk);
            formularioBk.querySelector('[data-bk-action="parametros"]').addEventListener('click', function() {
                var observaciones = obtenerElementoBk('bk-observaciones');
                observaciones.value = construirObservacionesTecnicasBk(observaciones.value, true);
                obtenerElementoBk('bk-incluir-parametros-tecnicos').checked = true;
            });
            formularioBk.querySelector('[data-bk-action="muestra-inadecuada"]').addEventListener('click', function() {
                agregarNotaBk('*La muestra es salival o de calidad inadecuada; considerar la recolección de una nueva muestra representativa.');
            });
            formularioBk.querySelector('[data-bk-action="prueba-complementaria"]').addEventListener('click', function() {
                agregarNotaBk('*Ante resultado negativo o dudoso, considerar cultivo para micobacterias y/o prueba molecular complementaria según criterio médico.');
            });
            obtenerElementoBk('bk-grado-resultado').addEventListener('change', function(event) {
                aplicarEscalaPositividadBk(event.target.value);
            });
            formularioBk.dataset.bkEventosInicializados = 'true';
        }
        return formularioBk;
    }

    function agregarNotaBk(nota) {
        var observaciones = obtenerElementoBk('bk-observaciones');
        var texto = observaciones.value.trim();
        if (texto.split('\n').indexOf(nota) === -1) {
            observaciones.value = texto ? texto + '\n' + nota : nota;
        }
    }

    function aplicarEscalaPositividadBk(gradoResultado) {
        var escala = ESCALA_POSITIVIDAD_BK[gradoResultado];
        if (!escala) return null;
        var hallazgo = obtenerElementoBk('bk-hallazgo-microscopico');
        var interpretacion = obtenerElementoBk('bk-interpretacion-clinica');
        hallazgo.value = escala.hallazgo;
        interpretacion.value = escala.interpretacion;
        return {
            hallazgoMicroscopico: escala.hallazgo,
            interpretacionClinica: escala.interpretacion
        };
    }

    function esExamenBaciloscopiaBk(examen) {
        if (!examen) return false;
        var id = String(examen.id || examen.examen_id || '').toLocaleLowerCase();
        var nombre = String(examen.nombre || examen.nombre_examen || '').toLocaleLowerCase();
        return id === MODULO_BK || id === 'baciloscopia' || id === 'bk' ||
            examen.tipoFormulario === MODULO_BK ||
            nombre.indexOf('baciloscop') !== -1 ||
            /\b(BAAR|BK)\b/i.test(nombre);
    }

    function normalizarDatosBk(datos) {
        var valores = datos;
        if (typeof valores === 'string') {
            valores = valores.trim() ? JSON.parse(valores) : {};
        }
        if (!valores || typeof valores !== 'object' || Array.isArray(valores)) {
            throw new Error('Los datos guardados de Baciloscopía BK no tienen un formato válido.');
        }
        return {
            modulo: MODULO_BK,
            examenSolicitado: String(valores.examenSolicitado || EXAMEN_SOLICITADO_BK),
            tipoMuestra: String(valores.tipoMuestra || ''),
            aspectoMacroscopico: String(valores.aspectoMacroscopico || ''),
            metodoTincion: String(valores.metodoTincion || 'Tinción de Ziehl-Neelsen'),
            gradoResultado: String(valores.gradoResultado || ''),
            hallazgoMicroscopico: String(valores.hallazgoMicroscopico || ''),
            interpretacionClinica: String(valores.interpretacionClinica || ''),
            observaciones: String(valores.observaciones || ''),
            incluirParametrosTecnicos: valores.incluirParametrosTecnicos !== false
        };
    }

    function construirObservacionesTecnicasBk(observaciones, incluirParametrosTecnicos) {
        var texto = String(observaciones == null ? '' : observaciones).trim();
        if (!incluirParametrosTecnicos) return texto;
        var parametros = PARAMETROS_TECNICOS_BK.split('\n');
        var lineas = texto ? texto.split('\n') : [];
        var faltantes = parametros.filter(function(parametro) {
            var prefijo = parametro.slice(0, parametro.indexOf(':') + 1);
            var indice = lineas.findIndex(function(linea) {
                return linea.indexOf(prefijo) === 0;
            });
            if (indice === -1) return true;
            lineas[indice] = parametro;
            return false;
        });
        return lineas.concat(faltantes).join('\n');
    }

    function obtenerDatosBk() {
        var incluirParametros = obtenerElementoBk('bk-incluir-parametros-tecnicos').checked;
        return {
            modulo: MODULO_BK,
            examenSolicitado: obtenerElementoBk('bk-examen-solicitado').value.trim(),
            tipoMuestra: obtenerElementoBk('bk-tipo-muestra').value.trim(),
            aspectoMacroscopico: obtenerElementoBk('bk-aspecto-macroscopico').value.trim(),
            metodoTincion: obtenerElementoBk('bk-metodo-tincion').value,
            gradoResultado: obtenerElementoBk('bk-grado-resultado').value,
            hallazgoMicroscopico: obtenerElementoBk('bk-hallazgo-microscopico').value.trim(),
            interpretacionClinica: obtenerElementoBk('bk-interpretacion-clinica').value.trim(),
            observaciones: obtenerElementoBk('bk-observaciones').value.trim(),
            incluirParametrosTecnicos: incluirParametros
        };
    }

    function cargarDatosBk(datos) {
        var valores = normalizarDatosBk(datos || {});
        renderFormularioBk();
        obtenerElementoBk('bk-examen-solicitado').value = valores.examenSolicitado || EXAMEN_SOLICITADO_BK;
        obtenerElementoBk('bk-tipo-muestra').value = valores.tipoMuestra || '';
        obtenerElementoBk('bk-aspecto-macroscopico').value = valores.aspectoMacroscopico || '';
        obtenerElementoBk('bk-metodo-tincion').value = valores.metodoTincion || 'Tinción de Ziehl-Neelsen';
        obtenerElementoBk('bk-grado-resultado').value = valores.gradoResultado || '';
        obtenerElementoBk('bk-hallazgo-microscopico').value = valores.hallazgoMicroscopico || '';
        obtenerElementoBk('bk-interpretacion-clinica').value = valores.interpretacionClinica || '';
        obtenerElementoBk('bk-observaciones').value = valores.observaciones || '';
        obtenerElementoBk('bk-incluir-parametros-tecnicos').checked = valores.incluirParametrosTecnicos;
        formularioBk.style.display = 'block';
        return valores;
    }

    function renderizarReporteBkEnHTML(datosBk) {
        if (!datosBk) return '';
        var observaciones = construirObservacionesTecnicasBk(
            datosBk.observaciones,
            datosBk.incluirParametrosTecnicos === true
        );
        var html = '<section class="pdf-urocultivo pdf-baciloscopia-bk">' +
            '<div class="pdf-urocultivo-header"><span>ANÁLISIS MICROBIOLÓGICO</span></div>';
        [
            { titulo: 'Examen solicitado', valor: datosBk.examenSolicitado },
            { titulo: 'Tipo de muestra', valor: datosBk.tipoMuestra },
            { titulo: 'Aspecto macroscópico', valor: datosBk.aspectoMacroscopico },
            { titulo: 'Método / tinción', valor: datosBk.metodoTincion }
        ].forEach(function(campo) {
            if (!campo.valor || !String(campo.valor).trim()) return;
            html += '<div class="pdf-urocultivo-examen"><strong>' + escapeHtmlBk(campo.titulo) +
                '</strong><span>' + escapeHtmlBk(campo.valor) + '</span></div>';
        });
        html += '<section class="pdf-urocultivo-seccion"><h6>RESULTADO</h6>' +
            '<p class="pdf-urocultivo-resultado">' +
            escapeHtmlBk(datosBk.gradoResultado || '-') + '</p></section>';
        [
            { titulo: 'HALLAZGO MICROSCÓPICO', valor: datosBk.hallazgoMicroscopico },
            { titulo: 'INTERPRETACIÓN CLÍNICA', valor: datosBk.interpretacionClinica },
            { titulo: 'OBSERVACIONES', valor: observaciones }
        ].forEach(function(campo) {
            if (!campo.valor || !String(campo.valor).trim()) return;
            html += '<section class="pdf-urocultivo-seccion"><h6>' + campo.titulo +
                '</h6><p class="pdf-urocultivo-resultado" style="white-space: pre-line">' +
                escapeHtmlBk(campo.valor) + '</p></section>';
        });
        return html + '</section>';
    }

    function escapeHtmlBk(texto) {
        return String(texto == null ? '' : texto)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function abrirFormularioBk(examenId) {
        var examen = (window.examenesOrden || []).find(function(item) {
            return item.id === examenId;
        });
        if (!examen) {
            window.Notifications.error('No se encontró el examen de Baciloscopía BK para editar.');
            return;
        }
        examenBkEditandoId = examenId;
        renderFormularioBk();
        try {
            cargarDatosBk(examen.resultado || null);
        } catch (error) {
            examenBkEditandoId = null;
            console.error('[BaciloscopiaBkModule] Error al cargar los resultados BK:', error);
            window.Notifications.error('No se pudieron cargar los resultados guardados de Baciloscopía.');
            return;
        }
        formularioBk.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    async function guardarFormularioBk() {
        var examen = (window.examenesOrden || []).find(function(item) {
            return item.id === examenBkEditandoId;
        });
        if (!examen) {
            window.Notifications.error('No se encontró el examen de Baciloscopía BK que se va a guardar.');
            return;
        }
        var datosBk = obtenerDatosBk();
        if (!datosBk.gradoResultado) {
            window.Notifications.warning('Seleccione el resultado de Baciloscopía antes de guardar.');
            obtenerElementoBk('bk-grado-resultado').focus();
            return;
        }
        if (!datosBk.examenSolicitado) {
            window.Notifications.warning('Ingrese el examen solicitado para guardar Baciloscopía.');
            obtenerElementoBk('bk-examen-solicitado').focus();
            return;
        }
        var orden = window.pacienteActivo ? window.pacienteActivo.orden :
            (window.getOrden ? window.getOrden() : '');
        if (!orden || !window.api || typeof window.api.guardarPacienteExamenes !== 'function') {
            window.Notifications.error('No está disponible el guardado de Baciloscopía para esta orden.');
            return;
        }
        var resultado = JSON.stringify(datosBk);
        var examenes = (window.examenesOrden || []).map(function(item) {
            return item.id === examenBkEditandoId
                ? Object.assign({}, item, { tipo: MODULO_BK, tipoFormulario: MODULO_BK, resultado: resultado })
                : item;
        });
        try {
            var guardado = await window.api.guardarPacienteExamenes(orden, examenes);
            if (!guardado || !guardado.success) {
                throw new Error(guardado && guardado.error ? guardado.error : 'No se pudieron guardar los resultados.');
            }
        } catch (error) {
            console.error('[BaciloscopiaBkModule] Error al guardar los resultados BK:', error);
            window.Notifications.error('Error al guardar la Baciloscopía: ' + error.message);
            return;
        }
        examen.resultado = resultado;
        examen.tipo = MODULO_BK;
        examen.tipoFormulario = MODULO_BK;
        if (window.pacienteActivo) {
            window.pacienteActivo.examenes = JSON.parse(JSON.stringify(window.examenesOrden));
        }
        cerrarFormularioBk();
        window.renderizarTablaExamenes();
        window.Notifications.success('Resultados de Baciloscopía guardados correctamente.');
    }

    function cerrarFormularioBk() {
        if (formularioBk) formularioBk.style.display = 'none';
        examenBkEditandoId = null;
    }

    function renderizarReporteBkEnPDF(doc, datosBk, startY, onNewPageBk) {
        if (!doc || !datosBk) return startY;
        var pageWidth = doc.internal.pageSize.getWidth();
        var pageHeight = doc.internal.pageSize.getHeight();
        var ancho = pageWidth - 28;
        var y = Number.isFinite(Number(startY)) ? Number(startY) : 20;
        var margenInferior = 15;

        function comprobarSaltoBk(altura) {
            if (y + altura <= pageHeight - margenInferior) return;
            doc.addPage();
            if (typeof onNewPageBk === 'function') {
                var siguienteY = onNewPageBk({ pageNumber: doc.getNumberOfPages() });
                y = Number.isFinite(Number(siguienteY)) ? Number(siguienteY) : 18;
            } else {
                y = 18;
            }
        }

        function escribirCampoBk(etiqueta, valor, esBloque) {
            if (valor == null || String(valor).trim() === '') return;
            var etiquetaTexto = etiqueta + ':';
            var texto = String(valor).trim();
            var anchoEtiqueta = 0;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            anchoEtiqueta = doc.getTextWidth(etiquetaTexto) + 2;
            var anchoValor = esBloque ? ancho : Math.max(35, ancho - anchoEtiqueta);
            var lineas = doc.splitTextToSize(texto, anchoValor);
            var usarLineaPropia = esBloque || anchoEtiqueta > ancho * 0.45;
            comprobarSaltoBk((usarLineaPropia ? 5 : 0) + lineas.length * 4.5 + 2);
            doc.setFontSize(9);
            if (usarLineaPropia) {
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(75, 90, 106);
                doc.text(etiquetaTexto, 14, y);
                y += 4.5;
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(25, 25, 25);
                lineas.forEach(function(linea) {
                    comprobarSaltoBk(5);
                    doc.text(linea, 14, y);
                    y += 4.5;
                });
            } else {
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(75, 90, 106);
                doc.text(etiquetaTexto, 14, y);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(25, 25, 25);
                lineas.forEach(function(linea, indice) {
                    if (indice > 0) {
                        comprobarSaltoBk(5);
                        y += 4.5;
                    }
                    doc.text(linea, indice === 0 ? 14 + anchoEtiqueta : 14, y);
                });
                y += 4.5;
            }
            y += 2;
        }

        comprobarSaltoBk(14);
        doc.setFillColor(232, 241, 250);
        doc.setDrawColor(190, 210, 230);
        doc.roundedRect(14, y - 4, ancho, 9, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(31, 78, 104);
        doc.text('ANÁLISIS MICROBIOLÓGICO', pageWidth / 2, y + 1.5, { align: 'center' });
        y += 10;

        escribirCampoBk('EXAMEN SOLICITADO', datosBk.examenSolicitado);
        escribirCampoBk('TIPO DE MUESTRA', datosBk.tipoMuestra);
        escribirCampoBk('ASPECTO MACROSCÓPICO', datosBk.aspectoMacroscopico);
        escribirCampoBk('MÉTODO / TINCIÓN', datosBk.metodoTincion);
        escribirCampoBk('RESULTADO', datosBk.gradoResultado);
        escribirCampoBk('HALLAZGO MICROSCÓPICO', datosBk.hallazgoMicroscopico, true);
        escribirCampoBk('INTERPRETACIÓN CLÍNICA', datosBk.interpretacionClinica, true);
        var observaciones = construirObservacionesTecnicasBk(
            datosBk.observaciones,
            datosBk.incluirParametrosTecnicos === true
        );
        escribirCampoBk('OBSERVACIONES', observaciones, true);
        doc.setTextColor(25, 25, 25);
        return y + 2;
    }

    var BaciloscopiaBkModule = {
        renderFormularioBk: renderFormularioBk,
        obtenerDatosBk: obtenerDatosBk,
        cargarDatosBk: cargarDatosBk,
        esExamenBaciloscopiaBk: esExamenBaciloscopiaBk,
        normalizarDatosBk: normalizarDatosBk,
        aplicarEscalaPositividadBk: aplicarEscalaPositividadBk,
        construirObservacionesTecnicasBk: construirObservacionesTecnicasBk,
        renderizarReporteBkEnHTML: renderizarReporteBkEnHTML,
        renderizarReporteBkEnPDF: renderizarReporteBkEnPDF,
        abrirFormularioBk: abrirFormularioBk,
        guardarFormularioBk: guardarFormularioBk,
        cerrarFormularioBk: cerrarFormularioBk
    };
    window.BaciloscopiaBkModule = BaciloscopiaBkModule;
    if (typeof module !== 'undefined' && module.exports) module.exports = BaciloscopiaBkModule;
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : null);
