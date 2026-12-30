(function() {
    'use strict';

    function campoTextoFsp(id, etiqueta, ejemplo) {
        return '<div class="col-12 col-md-6"><label for="' + id + '" class="form-label fw-semibold small">' + etiqueta + '</label>' +
            '<input type="text" id="' + id + '" class="form-control form-control-sm" placeholder="' + ejemplo + '"></div>';
    }

    function valorFsp(valor) {
        var texto = valor == null ? '' : String(valor).trim();
        return texto || '-';
    }

    function seccionesReporteFsp(datos) {
        datos = datos || {};
        var roja = datos.serieRoja || {};
        var blanca = datos.serieBlanca || {};
        var plaquetaria = datos.seriePlaquetaria || {};
        return [
            { titulo: 'Serie Roja', campos: [
                ['Cantidad', roja.cantidad],
                ['Tamaño', roja.tamano],
                ['Coloración', roja.coloracion],
                ['Forma', roja.forma],
                ['Madurez', roja.madurez]
            ] },
            { titulo: 'Serie Blanca', campos: [
                ['Cantidad', blanca.cantidad],
                ['Morfología', blanca.morfologia],
                ['Madurez', blanca.madurez]
            ] },
            { titulo: 'Serie Plaquetaria', campos: [
                ['Cantidad', plaquetaria.cantidad],
                ['Tamaño', plaquetaria.tamano],
                ['Morfología', plaquetaria.morfologia]
            ] },
            { titulo: 'Observaciones', campos: [
                ['Observaciones', datos.observaciones]
            ] }
        ];
    }

    function escaparHtmlFsp(valor) {
        return String(valor == null ? '' : valor).replace(/[&<>"']/g, function(caracter) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[caracter];
        });
    }

    var FrotisSangreModule = {
        namespace: 'FrotisSangreModule',
        abrirFormularioFsp: function(examenId) {
            var examen = (window.examenesOrden || []).find(function(item) {
                return item.id === examenId;
            });
            var body = document.getElementById('modalFrotisBody');
            if (!examen || !body) return false;

            window._frotisEditando = examenId;
            var titulo = document.getElementById('modalFrotisTitulo');
            if (titulo) titulo.textContent = examen.nombre || 'Frotis de Sangre Periférica';

            this.renderFormularioFsp(body);
            var resultado = {};
            try {
                var parsed = JSON.parse(examen.resultado || '{}');
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
                    parsed.modulo === 'frotis_sangre_periferica') {
                    resultado = parsed;
                }
            } catch (error) {
                console.error('[FrotisSangreModule] No se pudo leer el resultado guardado.');
            }
            if (resultado.modulo) this.cargarDatosFsp(resultado);

            var modalEl = document.getElementById('modalFrotisMultiselect');
            if (modalEl && typeof bootstrap !== 'undefined') {
                bootstrap.Modal.getOrCreateInstance(modalEl).show();
            }
            return true;
        },

        guardarFormularioFsp: function() {
            var examenId = window._frotisEditando;
            var examen = (window.examenesOrden || []).find(function(item) {
                return item.id === examenId;
            });
            if (!examen || !document.getElementById('modalFrotisBody')) return false;

            var datos = this.obtenerDatosFsp();
            examen.resultado = JSON.stringify(datos);
            examen.observaciones = datos.observaciones;

            var modalEl = document.getElementById('modalFrotisMultiselect');
            if (modalEl && typeof bootstrap !== 'undefined') {
                var modal = bootstrap.Modal.getInstance(modalEl);
                if (modal) modal.hide();
            }
            window._frotisEditando = null;
            window.renderizarTablaExamenes();
            return true;
        },

        renderFormularioFsp: function(container) {
            if (!container) return false;
            var html = '<div class="fsp-form">' +
                '<h6 class="fw-bold text-primary mt-3 mb-1">Serie Roja (Eritrocitos)</h6>' +
                '<div class="row g-2">' +
                campoTextoFsp('fsp-roja-cantidad', 'Cantidad', 'Ej.: abundantes / 3+') +
                campoTextoFsp('fsp-roja-tamano', 'Tamaño', 'Ej.: normales, grandes, pequeños') +
                campoTextoFsp('fsp-roja-coloracion', 'Coloración', 'Escriba el resultado') +
                campoTextoFsp('fsp-roja-forma', 'Forma', 'Escriba el resultado') +
                campoTextoFsp('fsp-roja-madurez', 'Madurez', 'Escriba el resultado') +
                '</div>' +
                '<h6 class="fw-bold text-primary mt-3 mb-1">Serie Blanca (Leucocitos)</h6>' +
                '<div class="row g-2">' +
                campoTextoFsp('fsp-blanca-cantidad', 'Cantidad', 'Ej.: escasos / 2+') +
                campoTextoFsp('fsp-blanca-morfologia', 'Morfología', 'Escriba el resultado') +
                campoTextoFsp('fsp-blanca-madurez', 'Madurez', 'Escriba el resultado') +
                '</div>' +
                '<h6 class="fw-bold text-primary mt-3 mb-1">Serie Plaquetaria (Plaquetas)</h6>' +
                '<div class="row g-2">' +
                campoTextoFsp('fsp-plaquetas-cantidad', 'Cantidad', 'Ej.: abundantes / 3+') +
                campoTextoFsp('fsp-plaquetas-tamano', 'Tamaño', 'Ej.: normales, grandes, pequeños') +
                campoTextoFsp('fsp-plaquetas-morfologia', 'Morfología', 'Escriba el resultado') +
                '</div>' +
                '<h6 class="fw-bold text-primary mt-3 mb-1">Observaciones</h6>' +
                '<div class="row g-2">' +
                '<div class="col-12"><textarea id="fsp-observaciones" class="form-control form-control-sm" rows="3"></textarea></div>' +
                '</div>' +
                '</div>';
            container.innerHTML = html;
            return true;
        },

        tieneDatosFsp: function(datos) {
            return seccionesReporteFsp(datos).some(function(seccion) {
                return seccion.campos.some(function(campo) {
                    return String(campo[1] == null ? '' : campo[1]).trim() !== '';
                });
            });
        },

        obtenerDatosFsp: function() {
            var g = function(id) { var el = document.getElementById(id); return el ? el.value : ''; };
            var datos = {
                modulo: 'frotis_sangre_periferica',
                serieRoja: {
                    cantidad: g('fsp-roja-cantidad').trim(),
                    tamano: g('fsp-roja-tamano').trim(),
                    coloracion: g('fsp-roja-coloracion').trim(),
                    forma: g('fsp-roja-forma').trim(),
                    madurez: g('fsp-roja-madurez').trim()
                },
                serieBlanca: {
                    cantidad: g('fsp-blanca-cantidad').trim(),
                    morfologia: g('fsp-blanca-morfologia').trim(),
                    madurez: g('fsp-blanca-madurez').trim()
                },
                seriePlaquetaria: {
                    cantidad: g('fsp-plaquetas-cantidad').trim(),
                    tamano: g('fsp-plaquetas-tamano').trim(),
                    morfologia: g('fsp-plaquetas-morfologia').trim()
                },
                observaciones: g('fsp-observaciones').trim()
            };
            return datos;
        },

        cargarDatosFsp: function(datos) {
            if (!datos) return false;
            var s = function(id, val) { var el = document.getElementById(id); if (el) el.value = val == null ? '' : String(val); };
            var r = datos.serieRoja || {};
            var tamanoAnterior = r.tamano || '';
            if (r.tamanoCruces && r.tamanoCruces !== '-') tamanoAnterior += ' ' + r.tamanoCruces;
            var colorAnterior = r.color || '';
            if (r.colorCruces && r.colorCruces !== '-') colorAnterior += ' ' + r.colorCruces;
            s('fsp-roja-cantidad', r.cantidad);
            s('fsp-roja-tamano', tamanoAnterior);
            s('fsp-roja-coloracion', r.coloracion || colorAnterior);
            s('fsp-roja-forma', r.forma);
            s('fsp-roja-madurez', r.madurez);
            var b = datos.serieBlanca || {};
            s('fsp-blanca-cantidad', b.cantidad || b.estimacion);
            s('fsp-blanca-morfologia', b.morfologia || b.neutrofilos);
            s('fsp-blanca-madurez', b.madurez);
            var p = datos.seriePlaquetaria || {};
            s('fsp-plaquetas-cantidad', p.cantidad || p.numero);
            s('fsp-plaquetas-tamano', p.tamano);
            s('fsp-plaquetas-morfologia', p.morfologia);
            s('fsp-observaciones', datos.observaciones);
            return true;
        },

        renderizarReporteFspEnHTML: function(datosFsp) {
            if (!datosFsp) return '';
            var html = '<section class="reporte-area-grupo"><h6 class="reporte-area-titulo">Frotis de Sangre Periférica</h6>' +
                '<div class="pdf-resultado-wrapper"><table class="pdf-reporte-tabla table table-bordered table-sm">' +
                '<thead><tr><th>Ítem</th><th>Resultado</th></tr></thead><tbody>';
            seccionesReporteFsp(datosFsp).forEach(function(seccion) {
                html += '<tr class="pdf-grupo-fila"><th colspan="2">' + escaparHtmlFsp(seccion.titulo) + '</th></tr>';
                seccion.campos.forEach(function(campo) {
                    html += '<tr><td class="fw-semibold">' + escaparHtmlFsp(campo[0]) + '</td><td style="white-space: pre-wrap;">' +
                        escaparHtmlFsp(valorFsp(campo[1])) + '</td></tr>';
                });
            });
            return html + '</tbody></table></div></section>';
        },

        renderizarReporteFspEnPDF: function(doc, datosFsp, startY, onNewPage, pageStartY) {
            if (!doc || !datosFsp) return startY;
            if (typeof doc.autoTable !== 'function') {
                throw new Error('No está disponible la tabla PDF para el Frotis de Sangre Periférica.');
            }
            var anchoPagina = doc.internal.pageSize.getWidth();
            var altoPagina = doc.internal.pageSize.getHeight();
            var margenInferior = 30;
            var y = Number.isFinite(Number(startY)) ? Number(startY) : 10;
            var inicioPagina = Number.isFinite(Number(pageStartY)) ? Number(pageStartY) : 10;

            function nuevaPagina() {
                doc.addPage();
                y = onNewPage ? onNewPage({ pageNumber: doc.getNumberOfPages() }) : inicioPagina;
            }

            if (y + 14 > altoPagina - margenInferior) nuevaPagina();
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.setTextColor(25, 25, 25);
            doc.text('FROTIS DE SANGRE PERIFÉRICA', anchoPagina / 2, y, { align: 'center' });
            y += 5;

            var filas = [];
            seccionesReporteFsp(datosFsp).slice(0, 3).forEach(function(seccion) {
                filas.push([{
                    content: seccion.titulo.toUpperCase(),
                    colSpan: 3,
                    styles: {
                        fillColor: [232, 241, 250],
                        textColor: [31, 78, 104],
                        fontStyle: 'bold'
                    }
                }]);
                seccion.campos.forEach(function(campo) {
                    filas.push([campo[0], valorFsp(campo[1]), '—']);
                });
            });

            var paginaInicial = doc.getNumberOfPages();
            doc.autoTable({
                startY: y,
                head: [['PARÁMETRO', 'RESULTADO', 'VALOR DE REFERENCIA']],
                body: filas,
                theme: 'striped',
                margin: {
                    top: inicioPagina,
                    right: 14,
                    bottom: margenInferior,
                    left: 14
                },
                styles: {
                    font: 'helvetica',
                    fontSize: 8,
                    textColor: [25, 25, 25],
                    lineColor: [220, 229, 237],
                    lineWidth: 0.1,
                    cellPadding: 1.5,
                    overflow: 'linebreak'
                },
                headStyles: {
                    fillColor: [233, 233, 233],
                    textColor: [0, 0, 0],
                    fontStyle: 'bold'
                },
                columnStyles: {
                    0: { cellWidth: 62, fontStyle: 'bold' },
                    1: { cellWidth: 55 },
                    2: { cellWidth: 'auto' }
                },
                rowPageBreak: 'avoid',
                didDrawPage: function() {
                    if (doc.getNumberOfPages() > paginaInicial && typeof onNewPage === 'function') {
                        onNewPage({ pageNumber: doc.getNumberOfPages() });
                    }
                }
            });
            y = doc.lastAutoTable.finalY + 4;

            var observaciones = String(datosFsp.observaciones == null ? '' : datosFsp.observaciones).trim();
            if (observaciones) {
                var anchoTexto = anchoPagina - 28;
                var lineas = doc.splitTextToSize(observaciones, anchoTexto);
                if (!Array.isArray(lineas)) lineas = [String(lineas)];
                if (y + 9 > altoPagina - margenInferior) nuevaPagina();
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8);
                doc.text('OBSERVACIONES', 14, y);
                y += 4.5;
                doc.setFont('helvetica', 'normal');
                lineas.forEach(function(linea) {
                    if (y + 4 > altoPagina - margenInferior) nuevaPagina();
                    doc.text(linea, 14, y);
                    y += 4;
                });
            }
            doc.setTextColor(25, 25, 25);
            return y;
        }
    };

    window.FrotisSangreModule = FrotisSangreModule;
})();
