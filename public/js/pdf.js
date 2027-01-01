/**
 * Módulo de generación / impresión del PDF del reporte.
 * La descarga usa jsPDF; la impresión usa el reporte HTML/CSS de la vista.
 * La versión tabular con autoTable queda comentada como referencia futura.
 */
(function() {
    'use strict';

    /* ---------- Helpers ---------- */
    function escapeHtml(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function setText(id, value) {
        var el = document.getElementById(id);
        if (el) el.textContent = value == null ? '' : value;
    }

    function formatearReferencia(texto, unidad) {
        var referencia = String(texto == null ? '' : texto).trim();
        if (!referencia || referencia === '-') return referencia || '-';

        var partes = referencia.split(/\s+\/\s+|\s*;\s*|\s*\|\s*|\r?\n/)
            .map(function(parte) { return parte.replace(/^[-•]\s*/, '').trim(); })
            .filter(Boolean);
        var esLista = partes.length > 1;
        var unidadTexto = String(unidad == null ? '' : unidad).trim();

        return partes.map(function(parte) {
            if (unidadTexto && unidadTexto !== '-' &&
                parte.toLocaleLowerCase().indexOf(unidadTexto.toLocaleLowerCase()) === -1) {
                var coincidencia = parte.match(/^(.*?)([<>≤≥]?\s*-?\d+(?:[.,]\d+)?(?:\s*(?:-|–|—|a)\s*-?\d+(?:[.,]\d+)?)?)(.*)$/i);
                if (coincidencia) {
                    parte = coincidencia[1] + coincidencia[2] + ' ' + unidadTexto + coincidencia[3];
                }
            }
            return (esLista ? '- ' : '') + parte;
        }).join('\n');
    }

    /** Referencia legible de un parámetro, con el rango numérico como respaldo. */
    function referenciaDe(item) {
        if (!item) return '-';
        if (item.sinReferencia) return '';
        var referencia = '';
        if (item.refTexto !== undefined && item.refTexto !== null && String(item.refTexto).trim() !== '') {
            referencia = String(item.refTexto).trim();
        } else if (item.refMin != null && item.refMax != null) {
            referencia = item.refMin + ' - ' + item.refMax;
        }
        return formatearReferencia(referencia || '-', item.unidad);
    }

    function referenciaHtml(texto) {
        return escapeHtml(texto).replace(/\r?\n/g, '<br>');
    }

    /**
     * Normaliza cualquier valor a texto imprimible.
     *
     * Es la barrera que impide los dos síntomas reportados: un `undefined` en la
     * columna Parámetro y un objeto serializado en la columna Resultado.
     * - `null`/`undefined`/vacío  -> '-'
     * - objetos y arreglos        -> se recorren, nunca se imprimen en crudo
     */
    function valorImprimible(valor) {
        if (valor === null || valor === undefined) return '-';
        if (typeof valor === 'number') return isFinite(valor) ? String(valor) : '-';
        if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
        if (typeof valor === 'string') {
            var limpio = valor.trim();
            return limpio === '' ? '-' : limpio;
        }
        if (Array.isArray(valor)) {
            var partes = valor.map(valorImprimible).filter(function(v) { return v !== '-'; });
            return partes.length ? partes.join(', ') : '-';
        }
        if (typeof valor === 'object') {
            // Un objeto que llegó como celda (JSON guardado sin desglosar) se
            // aplana en pares legibles en lugar de imprimirse como '{"a":"b"}'.
            var claves = Object.keys(valor).filter(function(k) {
                return k !== '__referencias' && valorImprimible(valor[k]) !== '-';
            });
            if (!claves.length) return '-';
            return claves.map(function(k) { return k + ': ' + valorImprimible(valor[k]); }).join('; ');
        }
        return String(valor);
    }

    /** Catálogo de una prueba compuesta; `[]` si no existe o no tiene parámetros. */
    function itemsDeExamen(examenId) {
        var detalles = window.App && window.App.examenesDetallados ? window.App.examenesDetallados : null;
        var detalle = detalles ? detalles[examenId] : null;
        return (detalle && detalle.items && detalle.items.length) ? detalle.items : [];
    }

    function esExamenAntigenosFebriles(examen) {
        if (!examen) return false;
        var nombre = String(examen.nombre || examen.nombre_examen || '').trim().toLocaleLowerCase();
        if (examen.id === 'azucares_reductores' ||
            examen.examen_id === 'azucares_reductores' ||
            examen.tipoFormulario === 'azucares_reductores' ||
            nombre === 'azúcares reductores' ||
            nombre === 'azucares reductores') return true;
        return examen.id === 'antigenos_febriles' ||
            examen.examen_id === 'antigenos_febriles' ||
            examen.tipoFormulario === 'antigenos_febriles' ||
            nombre === 'antígenos febriles (widal)' ||
            nombre === 'antigenos febriles (widal)';
    }

    function filasAntigenosFebriles(examen) {
        if (!examen || examen.resultado == null || examen.resultado === '') return [];
        var datos = examen.resultado;
        if (typeof datos === 'string') {
            var texto = datos.trim();
            if (!texto) return [];
            if (texto.charAt(0) !== '{' && texto.charAt(0) !== '[') {
                return [{ nombre: '', resultado: texto, referencia: '' }];
            }
            datos = JSON.parse(texto);
        }
        if (!datos || typeof datos !== 'object') {
            throw new Error('Los resultados guardados de antígenos febriles no contienen una lista válida.');
        }
        var filas = Array.isArray(datos) ? datos : (datos.antigenos || datos.azucares || []);
        if (!Array.isArray(filas)) {
            throw new Error('Los resultados guardados de antígenos febriles no contienen una lista válida.');
        }
        return filas.filter(function(fila) {
            return fila && typeof fila === 'object' &&
                (String(fila.nombre || '').trim() ||
                    String(fila.resultado || '').trim() ||
                    String(fila.referencia || '').trim());
        }).map(function(fila) {
            return {
                nombre: String(fila.nombre || '').trim() || '-',
                resultado: String(fila.resultado || '').trim() || '-',
                referencia: String(fila.referencia || '').trim() || '-'
            };
        });
    }

    /**
     * Ajustes de presentación que dependen del parámetro. Se mantiene fuera del
     * recorrido genérico para que agregar un examen no toque esta función.
     */
    function agregarUnidadCpo(valor) {
        var texto = String(valor).trim();
        return /^\d+$/.test(texto) ? texto + ' xcpo' : texto;
    }

    var DECORADORES_RESULTADO = {
        'examen_heces': {
            'eritrocitosHeces': agregarUnidadCpo,
            'leucocitosHeces': agregarUnidadCpo
        }
    };

    /**
     * Groups the results of a composite exam by its catalog `grupo`, in catalog
     * order, and emits one normalized row per parameter.
     *
     * @param {Object} datos   { clave: valor } con los resultados del examen
     * @param {Array}  items   items del catálogo (id, nombre, unidad, grupo…)
     * @param {string} examenId id del catálogo, para aplicar decoradores
     * @returns {{grupos: Object, ordenGrupos: string[]}}
     */
    function construirGruposDeExamen(datos, items, examenId, omitirVacios) {
        var grupos = {};
        var ordenGrupos = [];
        var decoradores = DECORADORES_RESULTADO[examenId] || {};
        var valores = (datos && typeof datos === 'object') ? datos : {};

        items.forEach(function(item) {
            var bruto = valores[item.id];
            if (omitirVacios && valorImprimible(bruto) === '-') return;

            var grupo = item.grupo || 'General';
            if (!grupos[grupo]) {
                grupos[grupo] = [];
                ordenGrupos.push(grupo);
            }
            var decorado = decoradores[item.id];
            if (decorado && bruto != null && String(bruto).trim() !== '') {
                bruto = decorado(String(bruto));
            }
            // Los campos de listas identificados se imprimen uno por línea
            // para coincidir con el formulario.
            var resultado;
            if (Array.isArray(bruto) &&
                (item.id === 'helmintosParasitos' || item.id === 'protozoariosParasitos' ||
                 item.id === 'ur_cristales' || item.id === 'ur_cilindros')) {
                var partes = bruto.map(function(v) { return valorImprimible(v); })
                    .filter(function(v) { return v !== '-'; });
                resultado = partes.length ? partes.join('\n') : '-';
            } else {
                resultado = valorImprimible(bruto);
            }
            grupos[grupo].push({
                id: item.id,
                nombre: item.nombre || item.id,
                resultado: resultado,
                unidad: valorImprimible(item.unidad),
                refTexto: referenciaDe(item),
                sinReferencia: examenId === 'examen_heces' &&
                    !item.refTexto && item.refMin == null && item.refMax == null,
                refMin: item.refMin,
                refMax: item.refMax
            });
        });

        return { grupos: grupos, ordenGrupos: ordenGrupos };
    }

    /* ---------- Clasificación de resultados ----------*/
    function rangoAdultoDeReferencia(refTexto, categoriaRef) {
        if (categoriaRef !== 'adultas' || !refTexto) return null;

        var referenciaAdulto = String(refTexto).match(/(?:^|[;|])\s*adult[oa]s?\s*:?\s*([^;|]*)/i);
        if (!referenciaAdulto) return null;

        var expresionRango = /(-?\d+(?:[.,]\d+)?)\s*(?:-|–|—|a)\s*(-?\d+(?:[.,]\d+)?)/gi;
        var coincidencia = expresionRango.exec(referenciaAdulto[1]);
        if (!coincidencia || expresionRango.exec(referenciaAdulto[1])) return null;

        var minimo = Number(coincidencia[1].replace(',', '.'));
        var maximo = Number(coincidencia[2].replace(',', '.'));
        if (!Number.isFinite(minimo) || !Number.isFinite(maximo) || minimo > maximo) return null;
        return { refMin: minimo, refMax: maximo };
    }

    function clasificarResultado(examen, categoriaRef) {
        var tieneResultado = String(examen.resultado ?? '').trim() !== '';
        var numResultado = parseFloat(examen.resultado);
        var clase = 'resultado-normal-texto';
        var indicador = '';
        var texto = '-';
        var indicadorExtremo = '';
        var resultadoLineHeightFactor = 0.9;
        var rangoAdulto = rangoAdultoDeReferencia(examen.refTexto, categoriaRef);
        var refMin = rangoAdulto ? rangoAdulto.refMin : examen.refMin;
        var refMax = rangoAdulto ? rangoAdulto.refMax : examen.refMax;

        if (examen.id === 'leucograma_fecal' || examen.tipoFormulario === 'leucograma_fecal') {
            clase = '';
            try {
                var datosLeucograma = typeof examen.resultado === 'string'
                    ? JSON.parse(examen.resultado || '{}')
                    : examen.resultado;
                if (datosLeucograma && typeof datosLeucograma === 'object' && !Array.isArray(datosLeucograma)) {
                    var polimorfonucleares = datosLeucograma.polimorfonucleares;
                    var mononucleares = datosLeucograma.mononucleares;
                    texto = 'Polimorfonucleares: ' + (polimorfonucleares == null ? '-' : polimorfonucleares) +
                        '%\nMononucleares: ' + (mononucleares == null ? '-' : mononucleares) + '%';
                    resultadoLineHeightFactor = 1.35;
                } else {
                    texto = tieneResultado ? examen.resultado : '-';
                }
            } catch (error) {
                texto = tieneResultado ? examen.resultado : '-';
            }
        } else if (examen.tipo === 'multiselect_cantidad') {
            clase = '';
            if (tieneResultado) {
                try {
                    var datosFrotis = JSON.parse(examen.resultado || '{}');
                    var items = Object.keys(datosFrotis).filter(function(k) {
                        return datosFrotis[k] !== '';
                    });
                    if (items.length > 0) {
                        texto = items.map(function(k) {
                            return k + (datosFrotis[k] ? ' — ' + datosFrotis[k] : '');
                        }).join('; ');
                    } else {
                        texto = '-';
                    }
                } catch (e) {
                    texto = examen.resultado || '-';
                }
            }
        } else {
            texto = tieneResultado ? examen.resultado : '-';
            if (examen.tipo === 'texto' || examen.tipo === 'seleccion_unica') {
                clase = '';
            } else if (tieneResultado && !isNaN(numResultado)) {
                if (refMin != null && refMax != null) {
                    var rango = refMax - refMin;
                    var limiteInferiorExtremo = refMin - rango;
                    var limiteSuperiorExtremo = refMax + rango;

                    if (numResultado < refMin) {
                        clase = 'resultado-bajo-texto';
                        indicador = 'bajo';
                        if (numResultado <= limiteInferiorExtremo) {
                            indicadorExtremo = 'VE';
                            clase = 'resultado-ve-texto';
                        }
                    } else if (numResultado > refMax) {
                        clase = 'resultado-alto-texto';
                        indicador = 'alto';
                        if (numResultado >= limiteSuperiorExtremo) {
                            indicadorExtremo = 'VE';
                            clase = 'resultado-ve-texto';
                        }
                    }
                } else if (numResultado < refMin) {
                    clase = 'resultado-bajo-texto';
                    indicador = 'bajo';
                } else if (numResultado > refMax) {
                    clase = 'resultado-alto-texto';
                    indicador = 'alto';
                }
            }
        }

        return {
            texto: texto,
            clase: clase,
            indicador: indicador,
            indicadorExtremo: indicadorExtremo,
            resultadoLineHeightFactor: resultadoLineHeightFactor
        };
    }

    function clasificarFila(examen, categoriaRef) {
        var r = clasificarResultado(examen, categoriaRef);
        var esLeucogramaFecal = examen.id === 'leucograma_fecal' ||
            examen.tipoFormulario === 'leucograma_fecal';
        var refTexto = examen.referencia !== undefined && examen.referencia !== null
            ? examen.referencia
            : examen.refTexto ||
                ((examen.refMin !== undefined && examen.refMax !== undefined && (examen.refMin || examen.refMax))
                    ? examen.refMin + ' - ' + examen.refMax : '-');
        return {
            id: examen.id,
            // `valorImprimible` sustituye nombre y resultado: un examen sin
            // catalogar nunca imprime `undefined` ni su JSON crudo.
            nombre: valorImprimible(examen.nombre || examen.id),
            texto: valorImprimible(r.texto),
            clase: r.clase,
            indicador: r.indicador,
            indicadorExtremo: r.indicadorExtremo,
            resultadoLineHeightFactor: r.resultadoLineHeightFactor,
            unidad: esLeucogramaFecal || examen.id === 'relacion_ag' ? '' : valorImprimible(examen.unidad),
            refTexto: esLeucogramaFecal ? '-' : formatearReferencia(valorImprimible(refTexto), examen.unidad),
            observaciones: String(examen.observaciones || '').trim(),
            esSecrecionVaginal: examen.area === 'Secreción Vaginal'
        };
    }

    function clasificarFilas(examenes, categoriaRef) {
        var filas = [];
        examenes.forEach(function(examen) {
            var esLeucogramaFecal = examen.id === 'leucograma_fecal' ||
                examen.tipoFormulario === 'leucograma_fecal';
            if (esLeucogramaFecal) {
                var datosLeucograma = {};
                try {
                    datosLeucograma = typeof examen.resultado === 'string'
                        ? JSON.parse(examen.resultado || '{}')
                        : (examen.resultado || {});
                } catch (error) {}
                var observaciones = String(examen.observaciones || '').trim();
                var poli = datosLeucograma.polimorfonucleares;
                var mono = datosLeucograma.mononucleares;
                filas.push({
                    id: examen.id,
                    nombre: 'Polimorfonucleares:',
                    texto: poli == null ? '-' : String(poli) + '%',
                    clase: '',
                    indicador: '',
                    indicadorExtremo: '',
                    resultadoLineHeightFactor: 1.35,
                    unidad: '',
                    refTexto: '-',
                    observaciones: '',
                    esLeucogramaFecal: true
                });
                filas.push({
                    id: examen.id,
                    nombre: 'Mononucleares:',
                    texto: mono == null ? '-' : String(mono) + '%',
                    clase: '',
                    indicador: '',
                    indicadorExtremo: '',
                    resultadoLineHeightFactor: 1.35,
                    unidad: '',
                    refTexto: '-',
                    observaciones: observaciones,
                    esLeucogramaFecal: true
                });
                return;
            }
            filas.push(clasificarFila(examen, categoriaRef));
        });
        return filas;
    }

    function dibujarIndicadorDireccion(doc, indicador, x, y) {
        if (indicador !== 'alto' && indicador !== 'bajo') return;
        var centro = x + 1.5;
        doc.setDrawColor(25, 25, 25);
        doc.setLineWidth(0.35);
        if (indicador === 'alto') {
            doc.line(centro, y - 0.2, centro, y - 2.4);
            doc.line(centro, y - 2.4, centro - 0.8, y - 1.6);
            doc.line(centro, y - 2.4, centro + 0.8, y - 1.6);
        } else {
            doc.line(centro, y - 2.4, centro, y - 0.2);
            doc.line(centro, y - 0.2, centro - 0.8, y - 1);
            doc.line(centro, y - 0.2, centro + 0.8, y - 1);
        }
    }

    function expandirExamenesDetallados(examenes) {
        var resultado = [];
        examenes.forEach(function(examen) {
            var detalles = window.App && window.App.examenesDetallados
                ? window.App.examenesDetallados
                : {};
            var detalleId = examen.id;
            var detalle = detalles[detalleId];
            var valores = {};
            try {
                valores = typeof examen.resultado === 'string'
                    ? JSON.parse(examen.resultado || '{}')
                    : (examen.resultado || {});
            } catch (e) {}

            if (!detalle && examen.nombre) {
                detalleId = Object.keys(detalles).find(function(id) {
                    return detalles[id].nombre && detalles[id].nombre.toLowerCase() === String(examen.nombre).toLowerCase();
                });
                detalle = detalleId ? detalles[detalleId] : null;
            }

            if (!detalle && detalles.hematologia_completa && valores && typeof valores === 'object') {
                var coincidenciasPorId = detalles.hematologia_completa.items.filter(function(item) {
                    return Object.prototype.hasOwnProperty.call(valores, item.id);
                }).length;
                if (coincidenciasPorId >= 2) {
                    detalleId = 'hematologia_completa';
                    detalle = detalles.hematologia_completa;
                }
            }

            var coincidenciasHematologia = detalleId === 'hematologia_completa' && detalle && detalle.items
                ? detalle.items.filter(function(item) {
                    return Object.prototype.hasOwnProperty.call(valores, item.id);
                }).length
                : 0;
            var resultadoHematologia = detalleId === 'hematologia_completa' && coincidenciasHematologia >= 2;
            var coincidenciasDetalle = detalle && detalle.items
                ? detalle.items.filter(function(item) {
                    return Object.prototype.hasOwnProperty.call(valores, item.id);
                }).length
                : 0;
            var resultadoCompuesto = coincidenciasDetalle > 0;

            if (!detalle || !detalle.items || !detalle.items.length ||
                (examen.tipo !== 'perfil' && !resultadoHematologia && !resultadoCompuesto)) {
                resultado.push(examen);
                return;
            }

            if (detalleId === 'hematologia_completa') {
                examen.id = detalleId;
                examen.nombre = detalle.nombre;
                examen.area = 'Hematología';
            }
            var referenciasGuardadas = valores.__referencias || {};

            detalle.items.forEach(function(item) {
                if ((detalleId === 'hematologia_completa' || detalleId === 'dengue_igm_igg' ||
                    examen.tipo !== 'perfil') &&
                    valorImprimible(valores[item.id]) === '-') return;
                resultado.push({
                    id: item.id,
                    nombre: item.nombre,
                    area: item.area || examen.area || 'General',
                    unidad: detalleId === 'hematologia_completa' && item.id === 'globulos_rojos'
                        ? 'x10⁶/µL'
                        : (item.unidad || ''),
                    refMin: item.refMin,
                    refMax: item.refMax,
                    refTexto: referenciasGuardadas[item.id] !== undefined
                        ? referenciasGuardadas[item.id]
                        : item.refTexto,
                    tipo: item.tipo === 'calculado' ? 'numerico'
                        : (item.tipo === 'calculado_texto' ? 'texto' : (item.tipo || 'numerico')),
                    resultado: valores[item.id] == null ? '' : String(valores[item.id]),
                    interpretacion: '',
                    grupoPerfil: examen.grupoPerfil,
                    grupo: item.grupo || examen.nombre
                });
            });
        });
        return resultado;
    }

    function normalizarDatosUrocultivo(examen) {
        if (!examen) return null;
        var resultado = examen.resultado;
        var datos;
        if (resultado && typeof resultado === 'object') {
            datos = resultado;
        } else {
            var texto = String(resultado || '');
            try {
                datos = texto.trim().charAt(0) === '{' ? JSON.parse(texto) : { resultadoCultivo: texto };
            } catch (error) {
                datos = { resultadoCultivo: texto };
            }
        }
        if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
            datos = { resultadoCultivo: String(resultado || '') };
        }
        var tieneResultadosCultivo = Array.isArray(datos.resultadosCultivo);
        var microorganismos = Array.isArray(datos.microorganismos) ? datos.microorganismos : [];
        var resultadosCultivo = tieneResultadosCultivo
            ? datos.resultadosCultivo.map(function(item) { return String(item == null ? '' : item); })
            : microorganismos.map(function(item) { return String(item && item.resultadoCultivo || ''); });
        if (!tieneResultadosCultivo && !resultadosCultivo.some(Boolean)) {
            resultadosCultivo = [String(datos.resultadoCultivo || datos.resultado || '')];
        }
        var antibioticos = Array.isArray(datos.antibioticos) ? datos.antibioticos : [];
        var cantidadResultados = Math.max(resultadosCultivo.length, microorganismos.length, antibioticos.length ? 1 : 0);
        microorganismos = Array.from({ length: cantidadResultados }, function(_item, indice) {
            return microorganismos[indice] || { nombre: '' };
        });
        resultadosCultivo = Array.from({ length: cantidadResultados }, function(_item, indice) {
            return resultadosCultivo[indice] || '';
        });
        var metodos = datos.metodos && typeof datos.metodos === 'object' ? datos.metodos : null;
        if (!metodos) {
            metodos = {
                cmi: antibioticos.some(function(abx) {
                    return abx && (abx.cmi || (abx.resultados && Object.keys(abx.resultados).some(function(indice) {
                        return abx.resultados[indice] && abx.resultados[indice].cmi;
                    })));
                }),
                difusion: true
            };
        }
        antibioticos = antibioticos.map(function(abx) {
            var resultados = abx && abx.resultados && typeof abx.resultados === 'object'
                ? abx.resultados
                : {};
            if (!Object.keys(resultados).length && abx) {
                resultados['0'] = { cmi: abx.cmi || '', difusion: abx.difusion || abx.resultado || '' };
            }
            return {
                id: abx && abx.id,
                antibiotico: abx && (abx.antibiotico || abx.nombre || abx.id) || '-',
                resultados: resultados
            };
        });
        return {
            datos: datos,
            resultadoCultivo: String(datos.resultadoCultivo || datos.resultado || ''),
            resultadosCultivo: resultadosCultivo,
            sedimentoUrinario: String(datos.sedimentoUrinario || ''),
            coloracionGram: String(datos.coloracionGram || ''),
            recuentoColonias: String(datos.recuentoColonias || ''),
            antibioticoOmitido: datos.antibiogramaOmitido === true || datos.omitido === true,
            metodos: { cmi: metodos.cmi === true, difusion: metodos.difusion === true },
            microorganismos: microorganismos.map(function(microorganismo) {
                return { nombre: String(microorganismo && microorganismo.nombre || '') };
            }),
            antibioticos: antibioticos,
            observaciones: String(datos.observaciones || '')
        };
    }

    function normalizarDatosHemocultivo(examen) {
        if (!examen) return null;
        var resultado = examen.resultado;
        var datos;
        if (resultado && typeof resultado === 'object') {
            datos = resultado;
        } else {
            var texto = String(resultado || '');
            try {
                datos = texto.trim().charAt(0) === '{' ? JSON.parse(texto) : {};
            } catch (error) {
                datos = {};
            }
        }
        if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
            datos = {};
        }
        var microorganismos = Array.isArray(datos.microorganismos)
            ? datos.microorganismos.map(function(m) { return { nombre: String(m && m.nombre || '') }; })
                .filter(function(m) { return m.nombre.trim() !== ''; })
            : [];
        var antibiograma = Array.isArray(datos.antibiograma)
            ? datos.antibiograma.map(function(a) { return { antibiotico: String(a && a.antibiotico || ''), interpretacion: String(a && a.interpretacion || '') }; })
            : [];
        return {
            examenSolicitado: String(datos.examenSolicitado || 'Hemocultivo.'),
            sitioAnatomico: String(datos.sitioAnatomico || ''),
            volumenMuestra: String(datos.volumenMuestra || ''),
            estadoCultivo: String(datos.estadoCultivo || 'positivo'),
            microorganismos: microorganismos,
            observaciones: String(datos.observaciones || ''),
            incluirAntibiograma: datos.incluirAntibiograma === true && antibiograma.length > 0,
            metodoAntibiograma: String(datos.metodoAntibiograma || 'DIFUSIÓN'),
            antibiograma: antibiograma
        };
    }

    /* ---------- Construcción del payload unificado ---------- */
    function buildPayload(paciente) {
        var examenes = JSON.parse(JSON.stringify(paciente.examenes || []));
        var examenToxoplasmosis = examenes.find(function(examen) {
            return examen.id === 'toxoplasmosis_igm_igg' ||
                examen.examen_id === 'toxoplasmosis_igm_igg';
        });
        var datosToxoplasmosis = {};
        if (examenToxoplasmosis) {
            try {
                datosToxoplasmosis = typeof examenToxoplasmosis.resultado === 'string'
                    ? JSON.parse(examenToxoplasmosis.resultado || '{}')
                    : (examenToxoplasmosis.resultado || {});
            } catch (error) {}
        }
        if (!datosToxoplasmosis || typeof datosToxoplasmosis !== 'object' || Array.isArray(datosToxoplasmosis)) {
            datosToxoplasmosis = {};
        }
        var toxoplasmosisObservaciones = String(datosToxoplasmosis.__observaciones || '').trim();
        var examenQuimicaPerfilVeinte = examenes.find(function(examen) {
            return examen.id === 'quimica_sanguinea_perfil_veinte' ||
                examen.examen_id === 'quimica_sanguinea_perfil_veinte';
        });
        var datosQuimicaPerfilVeinte = {};
        if (examenQuimicaPerfilVeinte) {
            try {
                datosQuimicaPerfilVeinte = typeof examenQuimicaPerfilVeinte.resultado === 'string'
                    ? JSON.parse(examenQuimicaPerfilVeinte.resultado || '{}')
                    : (examenQuimicaPerfilVeinte.resultado || {});
            } catch (error) {}
        }
        if (!datosQuimicaPerfilVeinte || typeof datosQuimicaPerfilVeinte !== 'object' ||
            Array.isArray(datosQuimicaPerfilVeinte)) {
            datosQuimicaPerfilVeinte = {};
        }
        var quimicaSanguineaObservaciones = String(datosQuimicaPerfilVeinte.__observaciones || '').trim();
        var examenesHeces = examenes.find(function(e) {
            return e.tipoFormulario === 'heces' || 
                e.id === 'examen_heces' || e.examen_id === 'examen_heces' ||
                e.id === 'examen_heces_seriado' || e.examen_id === 'examen_heces_seriado';
        });
        var examenesUro = examenes.find(function(e) {
            return e.tipoFormulario === 'uroanalisis' || e.tipo === 'uroanalisis' ||
                e.id === 'uroanalisis' || e.id === 'examen_orina' ||
                e.examen_id === 'uroanalisis' || e.examen_id === 'examen_orina';
        });
        if (!examenesUro) {
            var idsUro = window.App && window.App.examenesDetallados && window.App.examenesDetallados.examen_orina
                ? window.App.examenesDetallados.examen_orina.items.map(function(item) { return item.id; })
                : [];
            examenesUro = examenes.find(function(examen) {
                var valores = {};
                try {
                    valores = typeof examen.resultado === 'string' ? JSON.parse(examen.resultado || '{}') : (examen.resultado || {});
                } catch (error) {}
                return valores && idsUro.some(function(id) { return Object.prototype.hasOwnProperty.call(valores, id); });
            });
        }
        var examenesAb = examenes.find(function(e) {
            return e.tipoFormulario === 'antibiograma' || e.id === 'antibiograma' || e.examen_id === 'antibiograma';
        });
        var examenUrocultivo = examenes.find(function(e) {
            return e.id === 'urocultivo' || e.examen_id === 'urocultivo' ||
                e.tipoFormulario === 'urocultivo';
        });
        var examenHemocultivo = examenes.find(function(e) {
            return e.id === 'hemocultivo' || e.examen_id === 'hemocultivo' ||
                e.tipoFormulario === 'hemocultivo';
        });
        var examenFrotisSangre = examenes.find(function(e) {
            return e.id === 'frotis_sangre' || e.examen_id === 'frotis_sangre' ||
                e.tipoFormulario === 'frotis_sangre_periferica';
        });
        var datosFrotisSangre = null;
        if (examenFrotisSangre) {
            try {
                var resultadoFrotisSangre = typeof examenFrotisSangre.resultado === 'string'
                    ? JSON.parse(examenFrotisSangre.resultado || '{}')
                    : examenFrotisSangre.resultado;
                if (resultadoFrotisSangre && typeof resultadoFrotisSangre === 'object' &&
                    !Array.isArray(resultadoFrotisSangre) &&
                    resultadoFrotisSangre.modulo === 'frotis_sangre_periferica') {
                    datosFrotisSangre = resultadoFrotisSangre;
                }
            } catch (error) {}
        }
        if (datosFrotisSangre && !window.FrotisSangreModule) {
            throw new Error('No se cargó el módulo de reporte de Frotis de Sangre Periférica.');
        }
        var frotisSangre = datosFrotisSangre &&
            window.FrotisSangreModule.tieneDatosFsp(datosFrotisSangre)
            ? datosFrotisSangre
            : null;
        var examenBaciloscopiaBk = examenes.find(function(e) {
            return window.BaciloscopiaBkModule.esExamenBaciloscopiaBk(e);
        });
        var examenCultivoSecreciones = examenes.find(function(e) {
            return window.FrotisVaginalModule.esExamenFrotisVaginal(e);
        });
        var examenSecrecion = examenes.find(function(e) {
            return window.SecrecionModule && window.SecrecionModule.esExamenSecrecion(e);
        });
        var examenAntigenosFebriles = examenes.find(esExamenAntigenosFebriles);
        var antigenosFebriles = filasAntigenosFebriles(examenAntigenosFebriles);
        var antigenosFebrilesObservaciones = examenAntigenosFebriles
            ? String(examenAntigenosFebriles.observaciones || '').trim()
            : '';
        var examenHematologia = examenes.find(function(e) {
            return e.id === 'hematologia_completa';
        });
        var examenesNormales = examenes.filter(function(e) {
            return e !== examenesHeces && e !== examenesUro && e !== examenesAb && e !== examenUrocultivo &&
                e !== examenHemocultivo && (e !== examenFrotisSangre || !datosFrotisSangre) &&
                e !== examenBaciloscopiaBk &&
                e !== examenCultivoSecreciones && e !== examenSecrecion && e !== examenAntigenosFebriles &&
                e.id !== 'grupo_sanguineo_abo' && e.id !== 'factor_rh' &&
                e.tipoFormulario !== 'heces' && e.tipoFormulario !== 'uroanalisis' &&
                e.tipoFormulario !== 'antibiograma' && e.tipoFormulario !== 'urocultivo' &&
                e.tipoFormulario !== 'hemocultivo' && e.tipoFormulario !== 'baciloscopia_bk' &&
                e.tipoFormulario !== 'cultivo_secreciones' && e.tipoFormulario !== 'secrecion_vaginal' &&
                e.tipoFormulario !== 'antigenos_febriles';
        });

        if (!examenesUro) {
            var individules = examenesNormales.filter(function(e) {
                return e.area === 'Uroanálisis' && e.id && String(e.id).indexOf('ur_') === 0;
            });
            if (individules.length > 0) {
                var datosUroMigrados = {};
                individules.forEach(function(e) {
                    datosUroMigrados[e.id] = e.resultado || '';
                });
                examenesUro = {
                    id: 'uroanalisis',
                    nombre: 'Uroanálisis',
                    area: 'Uroanálisis',
                    tipoFormulario: 'uroanalisis',
                    tipo: 'uroanalisis',
                    resultado: JSON.stringify(datosUroMigrados)
                };
                examenesNormales = examenesNormales.filter(function(e) {
                    return !(e.area === 'Uroanálisis' && e.id && String(e.id).indexOf('ur_') === 0);
                });
            }
        }

        examenesNormales = expandirExamenesDetallados(examenesNormales);

        var refAdaptadas = !!paciente.refAdaptadas;
        var categoriaRef = (paciente.edad !== null && paciente.edad !== undefined && paciente.edad !== '' && paciente.edad < 18) ? 'pedagógicas' : 'adultas';

        if (refAdaptadas) {
            window.pacienteReferenciasAdaptadas = true;
            examenesNormales = window.aplicarReferenciasAdaptadas(paciente, examenesNormales);
        }
        if (window.PerfilReumatoide) {
            window.PerfilReumatoide.aplicarConfiguracion(examenesNormales, paciente);
        }

        var ahora = new Date();
        var diasCortos = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        var mesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sept', 'Oct', 'Nov', 'Dic'];
        var fechaEmision = diasCortos[ahora.getDay()] + ' ' + ahora.getDate() +
            ' de ' + mesesCortos[ahora.getMonth()] + ' ' + ahora.getFullYear();

        var header = {
            nombre: paciente.nombre || 'N/A',
            cedula: paciente.cedula || 'N/A',
            edad: paciente.edad ? paciente.edad + ' años' : 'N/A',
            sexo: paciente.sexo === 'M' ? 'Masculino' : (paciente.sexo === 'F' ? 'Femenino' : 'N/A'),
            telefono: paciente.telefono || 'N/A',
            orden: paciente.orden || 'N/A',
            fechaEmision: fechaEmision,
            perfiles: window.detectarPerfilesPaciente(paciente)
        };

        var porArea = {};
        examenesNormales.forEach(function(examen) {
            var area = window.normalizarExamen(examen).area || 'General';
            if (!porArea[area]) porArea[area] = [];
            porArea[area].push(examen);
        });

        var secciones = [];
        Object.keys(porArea).sort().forEach(function(area) {
            var subareas = [];
            var filasVSG = [];

            if (area === 'Uroanálisis') {
                var gruposU = window.agruparUroanalisisPorGrupo(porArea[area]);
                Object.keys(gruposU).forEach(function(grupo) {
                    subareas.push({ titulo: grupo, rows: clasificarFilas(gruposU[grupo], categoriaRef) });
                });
            } else if (area === 'Secreción Vaginal') {
                var examenesSV = porArea[area];
                var notasFrotis = examenesSV.find(function(e) { return e.id === 'notas_frotis'; });
                var examenesSVGraficar = examenesSV.filter(function(e) { return e.id !== 'notas_frotis'; });
                var gruposSV = window.agruparSecrecionVaginalPorGrupo(examenesSVGraficar);
                Object.keys(gruposSV).forEach(function(grupo) {
                    subareas.push({ titulo: grupo, rows: clasificarFilas(gruposSV[grupo], categoriaRef) });
                });
                if (notasFrotis && String(notasFrotis.resultado || '').trim() !== '') {
                    subareas.push({ notas: notasFrotis.resultado || '' });
                }
            } else if (area === 'Hematología') {
                var sep = window.separarVSG(porArea[area]);
                if (sep.otros.length) subareas.push({ rows: clasificarFilas(sep.otros, categoriaRef) });
                filasVSG = sep.vsg;
            } else {
                var examenLeucograma = porArea[area].find(function(examen) {
                    return examen.id === 'leucograma_fecal' ||
                        examen.tipoFormulario === 'leucograma_fecal';
                });
                subareas.push({
                    titulo: examenLeucograma ? 'Leucograma Fecal' : '',
                    rows: clasificarFilas(porArea[area], categoriaRef)
                });
            }

            if (subareas.length) secciones.push({ nombre: area, subareas: subareas });
            if (filasVSG.length) {
                secciones.push({
                    nombre: 'V.S.G. 1 Hora',
                    subareas: [{ rows: clasificarFilas(filasVSG, categoriaRef) }]
                });
            }
        });

        var heces = null;
        var examenHecesId = 'examen_heces';
        if (examenesHeces && window.tieneDatosHeces(examenesHeces)) {
            var datosHeces = JSON.parse(examenesHeces.resultado || '{}');
            examenHecesId = examenesHeces.id === 'examen_heces_seriado' || examenesHeces.examen_id === 'examen_heces_seriado' ? 'examen_heces_seriado' : 'examen_heces';
            var itemsHeces = window.HecesForm && window.HecesForm.obtenerCampos
                ? window.HecesForm.obtenerCampos(examenHecesId)
                : [];
            var gruposHeces = construirGruposDeExamen(datosHeces, itemsHeces, examenHecesId, true);
            heces = {
                datos: datosHeces,
                grupos: gruposHeces.grupos,
                ordenGrupos: gruposHeces.ordenGrupos,
                examenId: examenHecesId,
                observaciones: datosHeces.__observaciones && String(datosHeces.__observaciones).trim()
                    ? datosHeces.__observaciones
                    : 'No se observaron formas parasitarias en la muestra observada.'
            };
        }

        var datosHematologia = {};
        try {
            var resultadoHematologia = examenHematologia && examenHematologia.resultado;
            datosHematologia = typeof resultadoHematologia === 'string'
                ? JSON.parse(resultadoHematologia || '{}')
                : (resultadoHematologia || {});
        } catch (error) {}
        var hematologiaObservaciones = datosHematologia && datosHematologia.__observaciones
            ? datosHematologia.__observaciones
            : '';

        var examenVsg = examenes.find(function(examen) {
            return examen.id === 'vsg' || examen.examen_id === 'vsg';
        });
        var vsgObservaciones = examenVsg && examenVsg.observaciones
            ? String(examenVsg.observaciones).trim()
            : '';

        var examenGrupoSanguineo = examenes.find(function(examen) {
            return examen.id === 'grupo_sanguineo_abo';
        });
        var examenFactorRh = examenes.find(function(examen) {
            return examen.id === 'factor_rh';
        });
        var tipoSanguineoCompleto = examenes.find(function(examen) {
            return examen.id === 'tipo_sanguineo_completo' || examen.examen_id === 'tipo_sanguineo_completo';
        });
        var datosTipoSanguineoGuardados = {};
        if (tipoSanguineoCompleto) {
            try {
                datosTipoSanguineoGuardados = typeof tipoSanguineoCompleto.resultado === 'string'
                    ? JSON.parse(tipoSanguineoCompleto.resultado || '{}')
                    : (tipoSanguineoCompleto.resultado || {});
            } catch (error) {}
        }

        var observacionesDesdeABO = '';
        [examenGrupoSanguineo, examenFactorRh].forEach(function(examen) {
            if (!examen || observacionesDesdeABO) return;
            if (examen.observaciones) {
                observacionesDesdeABO = String(examen.observaciones).trim();
                return;
            }
            if (typeof examen.resultado === 'string' && examen.resultado.trim().charAt(0) === '{') {
                try {
                    var datosLegados = JSON.parse(examen.resultado);
                    if (datosLegados && datosLegados.observaciones) {
                        observacionesDesdeABO = String(datosLegados.observaciones).trim();
                    }
                } catch (error) {}
            }
        });

        var observacionesTipoNormalizadas = '';
        examenes.forEach(function(examen) {
            if (!examen || typeof examen.resultado !== 'string') return;
            if ((examen.id === 'tipo_sanguineo_completo' || examen.examen_id === 'tipo_sanguineo_completo') &&
                examen.resultado.trim().charAt(0) === '{') {
                try {
                    var datosNormalizados = JSON.parse(examen.resultado);
                    if (datosNormalizados && datosNormalizados.__observaciones) {
                        observacionesTipoNormalizadas = String(datosNormalizados.__observaciones).trim();
                    }
                } catch (error) {}
            }
        });

        var tipoSanguineoObservaciones = String(
            (examenGrupoSanguineo && examenGrupoSanguineo.observaciones) ||
            (examenFactorRh && examenFactorRh.observaciones) ||
            observacionesTipoNormalizadas ||
            datosTipoSanguineoGuardados.__observaciones ||
            datosTipoSanguineoGuardados.observaciones ||
            observacionesDesdeABO ||
            (examenGrupoSanguineo && typeof examenGrupoSanguineo.resultado === 'string' && examenGrupoSanguineo.resultado.trim().charAt(0) === '{'
                ? (() => {
                    try {
                        var legadoAbo = JSON.parse(examenGrupoSanguineo.resultado);
                        return legadoAbo.observaciones || '';
                    } catch (error) { return ''; }
                })()
                : '') ||
            (examenFactorRh && typeof examenFactorRh.resultado === 'string' && examenFactorRh.resultado.trim().charAt(0) === '{'
                ? (() => {
                    try {
                        var legadoRh = JSON.parse(examenFactorRh.resultado);
                        return legadoRh.observaciones || '';
                    } catch (error) { return ''; }
                })()
                : '') ||
            ''
        ).trim();

        var uro = null;
        if (examenesUro && window.tieneDatosUroanalisis(examenesUro)) {
            var datosUro = JSON.parse(examenesUro.resultado || '{}');
            var uroCatalogoId = itemsDeExamen(examenesUro.examen_id || 'examen_orina').length
                ? (examenesUro.examen_id || 'examen_orina')
                : 'examen_orina';
            var itemsCatalogoUro = itemsDeExamen(uroCatalogoId);
            if (!itemsCatalogoUro.length && window.UROANALYSIS_FIELDS) itemsCatalogoUro = window.UROANALYSIS_FIELDS;
            var gruposUro = construirGruposDeExamen(datosUro, itemsCatalogoUro, uroCatalogoId, true);
            uro = {
                datos: datosUro,
                grupos: gruposUro.grupos,
                ordenGrupos: gruposUro.ordenGrupos,
                observaciones: datosUro.__observaciones || ''
            };
        }

        var antibiograma = null;
        if (examenesAb && window.tieneDatosAntibiograma(examenesAb)) {
            antibiograma = { datos: JSON.parse(examenesAb.resultado || '{}') };
        }
        var urocultivo = examenUrocultivo && window.examenTieneResultados(examenUrocultivo)
            ? normalizarDatosUrocultivo(examenUrocultivo)
            : null;

        var hemocultivo = examenHemocultivo && window.examenTieneResultados(examenHemocultivo)
            ? normalizarDatosHemocultivo(examenHemocultivo)
            : null;

        var baciloscopia = examenBaciloscopiaBk && window.examenTieneResultados(examenBaciloscopiaBk)
            ? window.BaciloscopiaBkModule.normalizarDatosBk(examenBaciloscopiaBk.resultado)
            : null;

        var cultivoSecreciones = examenCultivoSecreciones && window.examenTieneResultados(examenCultivoSecreciones)
            ? window.FrotisVaginalModule.normalizarDatosFrotisVaginal(examenCultivoSecreciones.resultado)
            : null;

        var secrecion = examenSecrecion && window.examenTieneResultados(examenSecrecion)
            ? window.SecrecionModule.normalizarDatosSecrecion(examenSecrecion.resultado)
            : null;

        var tipoSanguineo = null;
        var aboResultado = datosTipoSanguineoGuardados.abo ||
            (examenGrupoSanguineo ? examenGrupoSanguineo.resultado : '');
        var rhResultado = datosTipoSanguineoGuardados.rh ||
            (examenFactorRh ? examenFactorRh.resultado : '');
        if (aboResultado && rhResultado) {
            tipoSanguineo = {
                abo: aboResultado,
                rh: rhResultado,
                observaciones: tipoSanguineoObservaciones
            };
        }

        var hayResultados = !!tipoSanguineo || examenesNormales.length > 0 ||
            (examenesHeces && window.tieneDatosHeces(examenesHeces)) ||
            (examenesUro && window.tieneDatosUroanalisis(examenesUro)) ||
            !!urocultivo ||
            !!hemocultivo ||
            !!frotisSangre ||
            !!baciloscopia ||
            !!cultivoSecreciones ||
            !!secrecion ||
            !!quimicaSanguineaObservaciones ||
            (examenesAb && window.tieneDatosAntibiograma(examenesAb)) ||
            antigenosFebriles.length > 0 ||
            !!antigenosFebrilesObservaciones;

        return {
            header: header,
            firma: {
                nombre: 'Lcda. Andréina Rondón',
                cargo: 'Bioanalista Responsable',
                colegiados: 'C.B. 17.774 | MPPS 20.913'
            },
            secciones: secciones,
            heces: heces,
            hematologiaObservaciones: hematologiaObservaciones,
            toxoplasmosisObservaciones: toxoplasmosisObservaciones,
            quimicaSanguineaObservaciones: quimicaSanguineaObservaciones,
            vsgObservaciones: vsgObservaciones,
            tipoSanguineoObservaciones: tipoSanguineoObservaciones,
            uro: uro,
            urocultivo: urocultivo,
            hemocultivo: hemocultivo,
            frotisSangre: frotisSangre,
            baciloscopia: baciloscopia,
            cultivoSecreciones: cultivoSecreciones,
            secrecion: secrecion,
            tipoSanguineo: tipoSanguineo,
            antibiograma: antibiograma,
            antigenosFebriles: antigenosFebriles,
            antigenosFebrilesObservaciones: antigenosFebrilesObservaciones,
            refAdaptadas: refAdaptadas,
            categoriaRef: categoriaRef,
            hayResultados: hayResultados
        };
    }

    /* ---------- Renderers para pantalla (Bootstrap) ---------- */
    function renderTablaDom(rows) {
        var esSecrecionVaginal = rows.length > 0 && rows[0].esSecrecionVaginal;
        var esHematologiaCompleta = rows.some(function(row) {
            return row.id === 'globulos_rojos';
        });
        
        var anchoParametro = esHematologiaCompleta ? 30 : 35;
        var headers = '<tr><th width="' + anchoParametro + '%">Parámetro</th>';
        
        if (esSecrecionVaginal) {
            headers += '<th width="65%">Resultado</th>';
        } else {
            // Check if any row has "Triglicéridos" as the name
            var tieneTrigliceridos = rows.some(function(row) {
                return row.nombre && row.nombre.toLowerCase() === 'triglicéridos';
            });
            
            if (tieneTrigliceridos) {
                // For Perfil Veinte, use compact headers
                headers += '<th width="20%">Triglicéridos</th><th width="15%">Unidad</th><th width="30%">Valores de Referencia</th>';
            } else if (esHematologiaCompleta) {
                headers += '<th width="18%">Resultado</th><th width="12%">Unidad</th><th width="40%">Valores de Referencia</th>';
            } else {
                // Default headers for other areas
                headers += '<th width="20%">Resultado</th><th width="15%">Unidad</th><th width="30%">Valores de Referencia</th>';
            }
        }
        
        headers += '</tr>';
        var claseTabla = esHematologiaCompleta ? ' tabla-hematologia-completa' : '';
        var html = '<div class="table-responsive"><table class="table table-bordered' + claseTabla + '"><thead>' + headers + '</thead><tbody>';

        rows.forEach(function(row) {
            var indicadorHtml = row.indicador === 'alto'
                ? '<span aria-hidden="true">↑</span> '
                : (row.indicador === 'bajo' ? '<span aria-hidden="true">↓</span> ' : '');
            if (esSecrecionVaginal) {
                html += '<tr><td class="fw-semibold">' + row.nombre + '</td><td class="' + row.clase + '">' + indicadorHtml + row.texto + '</td></tr>';
            } else {
                var nombre = row.nombre;
                var clase = row.clase;
                var texto = row.texto;
                var unidad = row.unidad;
                var refTexto = row.refTexto;
                
                // Check if this is Triglicéridos to apply the compact layout
                var esTrigliceridos = nombre && nombre.toLowerCase() === 'triglicéridos';
                
                if (esTrigliceridos) {
                    html += '<tr><td class="fw-semibold">' + nombre + '</td><td class="' + clase + '">' + indicadorHtml + texto + '</td><td class="text-muted">' + unidad + '</td><td>' + referenciaHtml(refTexto) + '</td></tr>';
                } else {
                    html += '<tr><td class="fw-semibold">' + nombre + '</td><td class="' + clase + '">' + indicadorHtml + texto + '</td><td class="text-muted">' + unidad + '</td><td>' + referenciaHtml(refTexto) + '</td></tr>';
                }
            }
            if (row.observaciones) {
                html += '<tr class="reporte-observaciones-fila"><td colspan="' +
                    (esSecrecionVaginal ? 2 : 4) + '"><strong>Observaciones:</strong> ' +
                    escapeHtml(row.observaciones) + '</td></tr>';
            }
        });

        html += '</tbody></table></div>';
        return html;
    }

    function renderAreaDom(seccion) {
        var html = '<h6 class="reporte-area-titulo">' + seccion.nombre + '</h6>';
        seccion.subareas.forEach(function(sub) {
            if (sub.titulo) html += '<h6 class="reporte-subarea-titulo mt-3">' + sub.titulo + '</h6>';
            if (sub.rows) {
                html += renderTablaDom(sub.rows);
            }
            if (sub.notas) {
                html += '<h6 class="reporte-subarea-titulo mt-3">Notas y Observaciones</h6>';
                html += '<div class="alert alert-light border rounded mb-0" style="white-space: pre-wrap;">' + escapeHtml(sub.notas) + '</div>';
            }
        });
        return html;
    }

    /**
     * Renderer universal de tablas de resultados.
     *
     * Recibe los grupos ya normalizados por `construirGruposDeExamen` y produce
     * usa el esqueleto Parámetro | Resultado | Unidad | Valores de Referencia,
     * salvo que el examen solicite omitir la unidad.
     *
     * Al no conocer la prueba, este es el único punto que hay que tocar para que
     * un examen nuevo se imprima con el formato limpio: basta con darle un id de
     * catálogo con `items`; no hay que programar su tabla.
     *
     * @param {string} titulo      encabezado del bloque (ej. 'Examen de Heces')
     * @param {Object} grupos      { grupo: [filas] }
     * @param {string[]} ordenGrupos orden de impresión de los grupos
     * @param {Object} [opciones]  { clase, tituloColumnaReferencia, omitirUnidad }
     */
    function renderTablaParametrosDom(titulo, grupos, ordenGrupos, opciones) {
        opciones = opciones || {};
        var omitirUnidad = opciones.omitirUnidad === true;
        var conLineas = opciones.conLineas === true;
        var columnas = omitirUnidad ? 3 : (opciones.columnas === false ? 2 : 4);
        var tituloRef = opciones.tituloColumnaReferencia || 'Valores de Referencia';

        var encabezados = '<th width="35%">Parámetro</th><th width="20%">Resultado</th>';
        if (columnas === 4) {
            encabezados += '<th width="15%">Unidad</th><th width="30%">' + escapeHtml(tituloRef) + '</th>';
        } else if (omitirUnidad) {
            encabezados = '<th width="35%">Parámetro</th><th width="25%">Resultado</th>' +
                '<th width="40%">' + escapeHtml(tituloRef) + '</th>';
        }

        var html = '<div class="pdf-bloque ' + escapeHtml(opciones.clase || '') + '">';
        if (titulo) html += '<h6 class="reporte-area-titulo">' + escapeHtml(titulo) + '</h6>';
        html += '<div class="pdf-resultado-wrapper"><table class="pdf-reporte-tabla table table-bordered table-sm">' +
            '<thead><tr>' + encabezados + '</tr></thead><tbody>';

        (ordenGrupos || []).forEach(function(grupo) {
            var filas = grupos[grupo];
            if (!filas || !filas.length) return;
            html += '<tr class="pdf-grupo-fila"><th colspan="' + columnas + '">' + escapeHtml(grupo) + '</th></tr>';
            filas.forEach(function(fila) {
                var resultadoHtml = escapeHtml(valorImprimible(fila.resultado));
                if (conLineas) resultadoHtml = resultadoHtml.replace(/\r?\n/g, '<br>');
                html += '<tr>' +
                    '<td class="fw-semibold">' + escapeHtml(valorImprimible(fila.nombre)) + '</td>' +
                    '<td class="' + escapeHtml(fila.clase || '') + '">' + resultadoHtml + '</td>';
                if (columnas === 4) {
                    html += '<td class="text-muted">' + escapeHtml(valorImprimible(fila.unidad)) + '</td>' +
                        '<td>' + referenciaHtml(referenciaDe(fila)) + '</td>';
                } else if (omitirUnidad) {
                    html += '<td>' + referenciaHtml(referenciaDe(fila)) + '</td>';
                }
                html += '</tr>';
            });
        });

        return html + '</tbody></table></div></div>';
    }

    function renderHecesDom(heces) {
        if (!heces) return '';
        var titulo = heces.examenId === 'examen_heces_seriado' ? 'Examen de Heces Seriados' : 'Examen de Heces';
        var html = renderTablaParametrosDom(titulo, heces.grupos, heces.ordenGrupos, {
            clase: 'pdf-heces',
            tituloColumnaReferencia: 'Valor de Referencia',
            omitirUnidad: true,
            conLineas: true
        });
        return html + renderObservacionesBioanalista(heces.observaciones);
    }

    function renderObservacionesBioanalista(texto) {
        if (!texto || String(texto).trim() === '') return '';
        return '<h6 class="reporte-subarea-titulo mt-3">OBSERVACIONES</h6>' +
            '<div class="alert alert-light border rounded mb-0" style="white-space: pre-wrap; line-height: 1.5; padding: 0.75rem 1rem;">' +
            escapeHtml(texto) + '</div>';
    }

    function renderUroDom(uro) {
        if (!uro) return '';
        var html = renderTablaParametrosDom('Examen de Orina', uro.grupos, uro.ordenGrupos, {
            clase: 'pdf-uroanalisis',
            tituloColumnaReferencia: 'Valor de Referencia',
            omitirUnidad: true
        });
        return html + renderObservacionesBioanalista(uro.observaciones);
    }

    function renderUrocultivoDom(urocultivo) {
        if (!urocultivo) return '';
        var html = '<section class="pdf-urocultivo">' +
            '<div class="pdf-urocultivo-header"><span>ANÁLISIS MICROBIOLÓGICO</span></div>' +
            '<div class="pdf-urocultivo-examen"><strong>Examen solicitado</strong><span>Urocultivo</span></div>';
        [
            { titulo: 'Sedimento urinario (40x)', valor: urocultivo.sedimentoUrinario },
            { titulo: 'Coloración Gram (100x)', valor: urocultivo.coloracionGram },
            { titulo: 'Recuento de colonias', valor: urocultivo.recuentoColonias }
        ].forEach(function(campo) {
            if (!campo.valor) return;
            html += '<section class="pdf-urocultivo-seccion">' +
                '<h6>' + campo.titulo + '</h6>' +
                '<p class="pdf-urocultivo-resultado">' +
                escapeHtml(campo.valor) + '</p></section>';
        });
        (urocultivo.resultadosCultivo || []).forEach(function(resultado, indice) {
            if (!resultado) return;
            html += '<section class="pdf-urocultivo-seccion">' +
                '<h6>Resultado de cultivo #' + (indice + 1) + '</h6>' +
                '<p class="pdf-urocultivo-resultado">' +
                escapeHtml(resultado) + '</p></section>';
        });
        if (!(urocultivo.resultadosCultivo || []).length && urocultivo.resultadoCultivo) {
            html += '<section class="pdf-urocultivo-seccion">' +
                '<h6>Resultado de cultivo #1</h6>' +
                '<p class="pdf-urocultivo-resultado">' +
                escapeHtml(urocultivo.resultadoCultivo) + '</p></section>';
        }
        var microorganismos = urocultivo.microorganismos || [];
        microorganismos.forEach(function(microorganismo, indice) {
            var seccionMicroorganismo = '';
            if (microorganismo.nombre) {
                seccionMicroorganismo += '<h6>Microorganismo aislado #' + (indice + 1) + '</h6>' +
                    '<p class="pdf-urocultivo-microorganismo">' +
                    escapeHtml(microorganismo.nombre) + '</p>';
            }
            if (!urocultivo.antibioticoOmitido) {
                var metodos = [];
                if (urocultivo.metodos.difusion) metodos.push({ id: 'difusion', nombre: 'Difusión' });
                if (urocultivo.metodos.cmi) metodos.push({ id: 'cmi', nombre: 'CMI' });
                var filas = (urocultivo.antibioticos || []).map(function(abx) {
                    var valores = abx.resultados[String(indice)] || {};
                    return { antibiotico: abx.antibiotico, valores: valores };
                }).filter(function(fila) {
                    return metodos.some(function(metodo) {
                        return String(fila.valores[metodo.id] == null ? '' : fila.valores[metodo.id]).trim() !== '';
                    });
                });
                if (filas.length && metodos.length) {
                    seccionMicroorganismo += '<h6 class="pdf-urocultivo-metodo">Antibiograma · Método: ' +
                        metodos.map(function(metodo) { return escapeHtml(metodo.nombre); }).join(' y ') +
                        '</h6><div class="table-responsive"><table class="table table-sm pdf-urocultivo-tabla">';
                    seccionMicroorganismo += '<thead><tr><th>Antibiótico</th>' +
                        metodos.map(function(metodo) { return '<th>' + escapeHtml(metodo.nombre) + '</th>'; }).join('') +
                        '</tr></thead><tbody>';
                    filas.forEach(function(fila) {
                        seccionMicroorganismo += '<tr><td>' + escapeHtml(fila.antibiotico || '-') + '</td>' +
                            metodos.map(function(metodo) {
                                return '<td>' + escapeHtml(fila.valores[metodo.id] || '-') + '</td>';
                            }).join('') + '</tr>';
                    });
                    seccionMicroorganismo += '</tbody></table></div>';
                }
            }
            if (seccionMicroorganismo) {
                html += '<section class="pdf-urocultivo-seccion">' + seccionMicroorganismo + '</section>';
            }
        });
        if (!urocultivo.antibioticoOmitido) {
            var hayDifusion = (urocultivo.antibioticos || []).some(function(abx) {
                return (urocultivo.microorganismos || []).some(function(_microorganismo, indice) {
                    return urocultivo.metodos.difusion &&
                        String((abx.resultados[String(indice)] || {}).difusion == null
                            ? '' : (abx.resultados[String(indice)] || {}).difusion).trim() !== '';
                });
            });
            var hayCmi = (urocultivo.antibioticos || []).some(function(abx) {
                return (urocultivo.microorganismos || []).some(function(_microorganismo, indice) {
                    return urocultivo.metodos.cmi &&
                        String((abx.resultados[String(indice)] || {}).cmi == null
                            ? '' : (abx.resultados[String(indice)] || {}).cmi).trim() !== '';
                });
            });
            if (hayDifusion) {
                html += '<p class="pdf-urocultivo-leyenda"><strong>S</strong> Sensible' +
                    '<span><strong>I</strong> Intermedio</span>' +
                    '<span><strong>R</strong> Resistente</span></p>';
            }
            if (hayCmi) {
                html += '<p class="pdf-urocultivo-leyenda">CMI: Concentración Mínima Inhibitoria</p>';
            }
        }
        if (urocultivo.observaciones) {
            html += '<section class="pdf-urocultivo-seccion pdf-urocultivo-observaciones">' +
                '<h6>Observaciones</h6><p>' +
                escapeHtml(urocultivo.observaciones) + '</p></section>';
        }
        return html + '</section>';
    }

    function renderHemocultivoDom(hemocultivo) {
        if (!hemocultivo) return '';
        var html = '<section class="pdf-urocultivo pdf-hemocultivo">' +
            '<div class="pdf-urocultivo-header"><span>ANÁLISIS MICROBIOLÓGICO</span></div>';

        [
            { titulo: 'Examen solicitado', valor: hemocultivo.examenSolicitado },
            { titulo: 'Sitio anatómico de la toma de muestra', valor: hemocultivo.sitioAnatomico },
            { titulo: 'Volumen de muestra recolectado', valor: hemocultivo.volumenMuestra }
        ].forEach(function(campo) {
            if (!campo.valor || !String(campo.valor).trim()) return;
            html += '<div class="pdf-urocultivo-examen">' +
                '<strong>' + escapeHtml(campo.titulo) + '</strong>' +
                '<span>' + escapeHtml(campo.valor) + '</span></div>';
        });

        html += '<section class="pdf-urocultivo-seccion">' +
            '<h6>Resultado del cultivo</h6>';
        if (hemocultivo.estadoCultivo === 'negativo') {
            html += '<p class="pdf-urocultivo-resultado">Sin crecimiento bacteriano a los 5 días de incubación.</p>';
        } else {
            html += '<p class="pdf-urocultivo-resultado">Crecimiento de:</p>';
            if (hemocultivo.microorganismos.length) {
                html += '<ol class="pdf-hemocultivo-microorganismos">';
                hemocultivo.microorganismos.forEach(function(microorganismo) {
                    html += '<li>' + escapeHtml(microorganismo.nombre) + '</li>';
                });
                html += '</ol>';
            }
        }
        html += '</section>';

        if (hemocultivo.observaciones && String(hemocultivo.observaciones).trim()) {
            html += '<section class="pdf-urocultivo-seccion pdf-urocultivo-observaciones">' +
                '<h6>Observaciones</h6><p class="pdf-urocultivo-resultado">' +
                escapeHtml(hemocultivo.observaciones) + '</p></section>';
        }

        if (hemocultivo.incluirAntibiograma && hemocultivo.antibiograma.length) {
            html += '<section class="pdf-urocultivo-seccion">' +
                '<h6>Antibiograma · Método: ' + escapeHtml(hemocultivo.metodoAntibiograma) + '</h6>' +
                '<div class="table-responsive"><table class="table table-sm pdf-urocultivo-tabla">' +
                '<thead><tr><th>Antibiótico</th><th>Interpretación</th></tr></thead><tbody>';
            hemocultivo.antibiograma.forEach(function(item) {
                html += '<tr><td>' + escapeHtml(item.antibiotico || '-') + '</td>' +
                    '<td>' + escapeHtml(item.interpretacion || '-') + '</td></tr>';
            });
            html += '</tbody></table></div></section>';
        }
        return html + '</section>';
    }

    function renderAntigenosFebrilesDom(filas, observaciones) {
        filas = filas || [];
        observaciones = String(observaciones || '').trim();
        if (!filas.length && !observaciones) return '';
        var html = '<div class="pdf-bloque"><h6 class="reporte-area-titulo">Antígenos Febriles (Widal)</h6>';
        if (filas.length) {
            html += '<div class="pdf-resultado-wrapper"><table class="pdf-reporte-tabla table table-bordered table-sm">' +
                '<thead><tr><th width="40%">Nombre del Antígeno</th><th width="25%">Resultado</th>' +
                '<th width="35%">Valor de Referencia</th></tr></thead><tbody>';
            filas.forEach(function(fila) {
                html += '<tr><td class="fw-semibold">' + escapeHtml(fila.nombre) + '</td>' +
                    '<td>' + escapeHtml(fila.resultado) + '</td>' +
                    '<td>' + escapeHtml(fila.referencia) + '</td></tr>';
            });
            html += '</tbody></table></div>';
        }
        if (observaciones) html += renderObservacionesBioanalista(observaciones);
        return html + '</div>';
    }

    function renderAntibiogramaDom(ab) {
        if (!ab) return '';
        var d = ab.datos;
        var html = '<h6 class="reporte-area-titulo">Antibiograma</h6>';
        html += '<div class="table-responsive"><table class="table table-bordered table-sm"><thead class="table-light"><tr><th width="40%">Antibiótico</th><th width="25%">Resultado</th><th width="35%">CMI</th></tr></thead><tbody>';
        var antibiotics = d.antibioticos || [];
        if (antibiotics.length > 0) {
            antibiotics.forEach(function(abx) {
                var resultadoClase = '';
                if (abx.resultado === 'Resistente') resultadoClase = 'text-danger fw-bold';
                else if (abx.resultado === 'Sensible') resultadoClase = 'text-success fw-bold';
                html += '<tr><td>' + escapeHtml(abx.antibiotico || '-') + '</td><td class="' + resultadoClase + '">' + escapeHtml(abx.resultado || '-') + '</td><td>' + escapeHtml(abx.cmi || '-') + '</td></tr>';
            });
        } else {
            html += '<tr><td colspan="3" class="text-muted text-center">Sin datos</td></tr>';
        }
        html += '</tbody></table></div>';
        if (d.observaciones && String(d.observaciones).trim() !== '') {
            html += '<h6 class="reporte-subarea-titulo mt-3">Observaciones del Laboratorio</h6>';
            html += '<div class="alert alert-light border rounded mb-0" style="white-space: pre-wrap; line-height: 1.5; padding: 0.75rem 1rem;">' + escapeHtml(d.observaciones) + '</div>';
        }
        return html;
    }
   // Renderers para pantalla (Bootstrap) ---------- */

    function renderDom(payload, root) {
        var h = payload.header;

        setText('reporteNombre', h.nombre);
        setText('reporteCedula', h.cedula);
        setText('reporteEdad', h.edad);
        setText('reporteSexo', h.sexo);
        setText('reporteTelefono', h.telefono);
        setText('ordenNumero', h.orden);
        setText('fechaEmision', h.fechaEmision);

        var perfilBadge = document.getElementById('reportePerfil');
        if (perfilBadge) {
            if (h.perfiles.length > 0) {
                perfilBadge.innerHTML = '<span class="info-label">Perfil(es):</span> <strong>' + h.perfiles.join(', ') + '</strong>';
            } else {
                perfilBadge.innerHTML = '';
            }
        }

        var badgeRef = document.getElementById('reporteRefAdaptadas');
        if (badgeRef) {
            if (payload.refAdaptadas) {
                badgeRef.style.display = 'inline-block';
                badgeRef.textContent = 'Referencias adaptadas (' + payload.categoriaRef + ')';
            } else {
                badgeRef.style.display = 'none';
            }
        }

        var contenedor = document.getElementById('contenedorResultados');
        if (contenedor) contenedor.innerHTML = '';

        payload.secciones.forEach(function(seccion) {
            var s = document.createElement('div');
            s.className = 'reporte-area-grupo';
            s.innerHTML = renderAreaDom(seccion);
            if (seccion.nombre === 'Hematología') {
                s.innerHTML += renderObservacionesBioanalista(payload.hematologiaObservaciones);
            }
            if (seccion.nombre === 'Química Sanguínea') {
                s.innerHTML += renderObservacionesBioanalista(payload.quimicaSanguineaObservaciones);
            }
            var contieneToxoplasmosis = seccion.subareas.some(function(sub) {
                return sub.rows && sub.rows.some(function(row) {
                    return /^Toxoplasmosis\s*\(?\s*Ig[GM]\s*\)?$/i.test(String(row.nombre || ''));
                });
            });
            if (contieneToxoplasmosis) {
                s.innerHTML += renderObservacionesBioanalista(payload.toxoplasmosisObservaciones);
            }
            if (seccion.nombre === 'V.S.G. 1 Hora' && payload.vsgObservaciones) {
                s.innerHTML += renderObservacionesBioanalista(payload.vsgObservaciones);
            }
            if (contenedor) contenedor.appendChild(s);
        });

        if (contenedor && payload.tipoSanguineo) {
            var tipoSanguineo = document.createElement('div');
            tipoSanguineo.className = 'reporte-area-grupo tipo-sanguineo-bloque';
            tipoSanguineo.innerHTML = '<h6 class="reporte-area-titulo">Grupo Sanguíneo y Factor Rh</h6>' +
                '<div class="pdf-resultado-wrapper"><table class="pdf-reporte-tabla table table-bordered table-sm">' +
                '<thead><tr><th>Examen</th><th>Resultado</th><th>Valor de Referencia</th></tr></thead><tbody>' +
                '<tr><td class="fw-semibold">Grupo Sanguíneo (ABO)</td><td>' + escapeHtml(payload.tipoSanguineo.abo) + '</td><td>A, B, AB u O</td></tr>' +
                '<tr><td class="fw-semibold">Factor Rh</td><td>' + escapeHtml(payload.tipoSanguineo.rh) + '</td><td>Positivo o Negativo</td></tr>' +
                '</tbody></table></div>' +
                (payload.tipoSanguineo.observaciones
                    ? renderObservacionesBioanalista(String(payload.tipoSanguineo.observaciones).replace(/\r\n/g, '\n'))
                    : '');
            contenedor.appendChild(tipoSanguineo);
        }

        if (contenedor && (payload.antigenosFebriles.length || payload.antigenosFebrilesObservaciones)) {
            var antigenos = document.createElement('div');
            antigenos.className = 'reporte-area-grupo';
            antigenos.innerHTML = renderAntigenosFebrilesDom(
                payload.antigenosFebriles,
                payload.antigenosFebrilesObservaciones
            );
            contenedor.appendChild(antigenos);
        }

        if (contenedor && payload.urocultivo) {
            var urocultivo = document.createElement('div');
            urocultivo.innerHTML = renderUrocultivoDom(payload.urocultivo);
            contenedor.appendChild(urocultivo);
        }

        if (contenedor && payload.hemocultivo) {
            var hemocultivo = document.createElement('div');
            hemocultivo.innerHTML = renderHemocultivoDom(payload.hemocultivo);
            contenedor.appendChild(hemocultivo);
        }

        if (contenedor && payload.frotisSangre) {
            var frotisSangre = document.createElement('div');
            frotisSangre.innerHTML =
                window.FrotisSangreModule.renderizarReporteFspEnHTML(payload.frotisSangre);
            contenedor.appendChild(frotisSangre);
        }

        if (contenedor && payload.cultivoSecreciones) {
            var cultivoSecreciones = document.createElement('div');
            cultivoSecreciones.innerHTML =
                window.FrotisVaginalModule.renderizarReporteFrotisVaginalEnHTML(payload.cultivoSecreciones);
            contenedor.appendChild(cultivoSecreciones);
        }

        if (contenedor && payload.secrecion) {
            var secrecion = document.createElement('div');
            secrecion.innerHTML =
                window.SecrecionModule.renderizarReporteSecrecionEnHTML(payload.secrecion);
            contenedor.appendChild(secrecion);
        }

        if (contenedor && payload.baciloscopia) {
            var baciloscopia = document.createElement('div');
            baciloscopia.innerHTML = window.BaciloscopiaBkModule.renderizarReporteBkEnHTML(payload.baciloscopia);
            contenedor.appendChild(baciloscopia);
        }

        // El antibiograma es un examen individual y comparte la hoja con las demás áreas.
        if (contenedor && payload.antibiograma) {
            var antibiograma = document.createElement('div');
            antibiograma.className = 'reporte-area-grupo';
            antibiograma.innerHTML = renderAntibiogramaDom(payload.antibiograma);
            contenedor.appendChild(antibiograma);
        }

        var bloqueHeces = document.getElementById('bloqueHeces');
        if (bloqueHeces) bloqueHeces.innerHTML = renderHecesDom(payload.heces);

        var bloqueUro = document.getElementById('bloqueUroanalisis');
        if (bloqueUro) bloqueUro.innerHTML = renderUroDom(payload.uro);

        var bloqueAb = document.getElementById('bloqueAntibiograma');
        if (bloqueAb) bloqueAb.innerHTML = '';
    }

    /*
     * Generacion HTML para html2pdf.js desactivada.
     * El PDF se genera exclusivamente con jsPDF y texto estructurado.
     * La vista previa del reporte usa renderDom() directamente.
     */

    /* ---------- Acciones ---------- */
    function nombreArchivoReporte(nombre, orden, respaldo) {
        function limpiar(valor) {
            return String(valor == null ? '' : valor).trim()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9_-]+/g, '_')
                .replace(/_+/g, '_')
                .replace(/^_+|_+$/g, '');
        }

        var paciente = (limpiar(nombre) || 'Paciente').substring(0, 100);
        var numeroOrden = (limpiar(orden) || limpiar(respaldo) || 'Sin_Orden').substring(0, 30);
        return paciente + '_Orden_' + numeroOrden;
    }

    function leerSeleccionExamenes() {
        var parametros = new URLSearchParams(window.location.search);
        if (!parametros.has('seleccion')) return null;

        var seleccion;
        try {
            seleccion = JSON.parse(parametros.get('seleccion'));
        } catch (error) {
            throw new Error('La selección de exámenes del reporte no es válida.');
        }
        if (!Array.isArray(seleccion) || seleccion.some(function(id) {
            return typeof id !== 'string' && typeof id !== 'number';
        })) {
            throw new Error('La selección de exámenes del reporte no es válida.');
        }
        return seleccion.map(String);
    }

    function filtrarExamenesSeleccionados(paciente, idsSeleccionados) {
        var ids = Object.create(null);
        idsSeleccionados.forEach(function(id) { ids[String(id)] = true; });
        var incluyeGrupoSanguineo = ids.tipo_sanguineo_completo ||
            ids.grupo_sanguineo_abo || ids.factor_rh ||
            ids['Grupo Sanguíneo y Factor Rh'];
        var pacienteFiltrado = Object.assign({}, paciente);
        pacienteFiltrado.examenes = (paciente.examenes || []).filter(function(examen) {
            var id = examen.examen_id || examen.id || examen.nombre;
            if (incluyeGrupoSanguineo &&
                (id === 'grupo_sanguineo_abo' || id === 'factor_rh' ||
                 id === 'tipo_sanguineo_completo' || id === 'Grupo Sanguíneo y Factor Rh')) {
                return true;
            }
            return id !== null && id !== undefined && ids[String(id)];
        });
        return pacienteFiltrado;
    }

    function mapearExamenesParaPdf(filas) {
        return (filas || []).map(function(examen) {
            return {
                id: examen.examen_id || examen.nombre_examen || '',
                nombre: examen.nombre_examen || '',
                examen_id: examen.examen_id || '',
                resultado: examen.resultado || '',
                observaciones: examen.observaciones || '',
                referencia: examen.referencia == null ? null : String(examen.referencia),
                refMin: examen.refMin,
                refMax: examen.refMax,
                refTexto: examen.refTexto,
                unidad: examen.unidad
            };
        });
    }

    async function generarPDF(accion) {
        var ventanaImpresion = null;
        if (accion === 'imprimir') {
            ventanaImpresion = window.open('', '_blank');
            if (!ventanaImpresion) {
                window.Notifications.error('El navegador bloqueó la ventana de vista previa. Permita las ventanas emergentes para este sitio.');
                return;
            }
            ventanaImpresion.document.write('<p style="font-family: Arial; padding: 24px;">Preparando vista previa del PDF...</p>');
            ventanaImpresion.document.close();
        }
        var orden = new URLSearchParams(window.location.search).get('orden') || '';
        var ordenNormalizado = String(orden || '').padStart(3, '0');
        var seleccionExamenes;
        try {
            seleccionExamenes = leerSeleccionExamenes();
        } catch (error) {
            if (ventanaImpresion) ventanaImpresion.close();
            window.Notifications.error(error.message);
            return;
        }
        var result;
        try {
            result = await window.api.obtenerPacientePorOrden(ordenNormalizado);
        } catch (error) {
            if (ventanaImpresion) ventanaImpresion.close();
            console.error('[PdfReport] Error cargando la orden:', error);
            window.Notifications.error('No se pudo cargar la orden para la vista previa: ' + error.message);
            return;
        }
        if (!result.success || !result.paciente) {
            if (ventanaImpresion) ventanaImpresion.close();
            window.Notifications.error('Paciente no encontrado.');
            return;
        }

         var paciente = result.paciente;
         paciente.examenes = mapearExamenesParaPdf(result.examenes);
         // Enriquecer exámenes con datos del catálogo (area, tipo, unidad, referencias)
         paciente.examenes = window.enriquecerExamenesDesdeCatalogo
             ? window.enriquecerExamenesDesdeCatalogo(paciente.examenes)
             : paciente.examenes;
         if (seleccionExamenes !== null) {
             if (seleccionExamenes.length === 0) {
                 if (ventanaImpresion) ventanaImpresion.close();
                 window.Notifications.error('Seleccione al menos un examen para generar el reporte.');
                 return;
             }
             paciente = filtrarExamenesSeleccionados(paciente, seleccionExamenes);
         }
         paciente.id = paciente.id || null;
         paciente.visitas = paciente.visitas || 1;
         paciente.refAdaptadas = paciente.refAdaptadas || false;
         paciente.historial = paciente.historial || [];
         paciente.perfiles = paciente.perfiles || [];
         paciente.telefono = paciente.telefono || '';

          if (!window.jspdf || !window.jspdf.jsPDF) {
             if (ventanaImpresion) ventanaImpresion.close();
             window.Notifications.error('No se pudo cargar el generador PDF. Revise la librería jsPDF.');
             return;
         }

        var nombreSanitizado = nombreArchivoReporte(paciente.nombre, paciente.orden || orden);

        var payload;
        try {
            payload = buildPayload(paciente);
        } catch (error) {
            if (ventanaImpresion) ventanaImpresion.close();
            console.error('[PdfReport] Error preparando resultados:', error);
            window.Notifications.error('No se pudieron preparar los resultados para el reporte: ' + error.message);
            return;
        }
        if (!payload.hayResultados) {
           if (ventanaImpresion) ventanaImpresion.close();
           window.Notifications.error('No hay resultados para mostrar en la vista previa.');
           return;
        }
        var doc;
        try {
            var logoData = await cargarLogoPDF();
            doc = construirPDF(payload, logoData);
        } catch (error) {
            if (ventanaImpresion) ventanaImpresion.close();
            window.Notifications.error('No se pudo generar el PDF: ' + error.message);
            return;
        }
        if (!doc) {
           if (ventanaImpresion) ventanaImpresion.close();
           return;
        }
        doc.setProperties({ title: nombreSanitizado, subject: 'Resultados de laboratorio' });
        if (accion === 'imprimir') {
            ventanaImpresion.location.href = doc.output('bloburl');
        } else {
            doc.save(nombreSanitizado + '.pdf');
        }
    }

    function generarPDFCarnet() {
        var ventanaImpresion = window.open('', '_blank');
        if (!ventanaImpresion) {
            window.Notifications.error('El navegador bloqueó la ventana de vista previa. Permita las ventanas emergentes para este sitio.');
            return;
        }
        if (!window.jspdf || !window.jspdf.jsPDF) {
            ventanaImpresion.close();
            window.Notifications.error('No se pudo cargar el generador PDF. Revise la librería jsPDF.');
            return;
        }

        var doc = new window.jspdf.jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: [85.6, 54]
        });
        var nombre = textoPlano(document.getElementById('carnetNombrePaciente').textContent) || '-';
        var cedula = textoPlano(document.getElementById('carnetCedulaPaciente').textContent) || '-';
        var edad = textoPlano(document.getElementById('carnetEdadPaciente').textContent) || '-';
        var sexo = textoPlano(document.getElementById('carnetSexoPaciente').textContent) || '-';
        var grupo = textoPlano(document.getElementById('carnetResultadoABO').textContent) || '-';
        var factorRh = textoPlano(document.getElementById('carnetResultadoRh').textContent) || '-';
        var fecha = textoPlano(document.getElementById('carnetFecha').textContent) || new Date().toLocaleDateString('es-VE');

        doc.setDrawColor(31, 78, 104);
        doc.setTextColor(23, 33, 43);
        doc.setLineWidth(0.35);
        doc.roundedRect(1, 1, 83.6, 52, 1.2, 1.2);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.2);
        doc.text('UNIDAD MÉDICO QUIRÚRGICA LUZ CORONADO C. A.', 3, 5.5, { maxWidth: 79 });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(3.8);
        doc.text('Calle Principal Casa N° S/N, Barrio Páez. El Nula, Estado Apure, Venezuela', 3, 8, { maxWidth: 79 });
        doc.text('Teléfono: 0416 4740671', 3, 10.2);
        doc.setDrawColor(31, 78, 104);
        doc.line(3, 12, 82.6, 12);

        doc.setTextColor(31, 78, 104);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.text('GRUPO SANGUÍNEO Y FACTOR Rh', 42.8, 16, { align: 'center' });

        doc.setTextColor(23, 33, 43);
        doc.setFontSize(4.5);
        doc.text('PACIENTE', 3, 20);
        doc.setFontSize(5.2);
        doc.text(nombre, 3, 22.2, { maxWidth: 78 });
        doc.setFontSize(4.5);
        doc.text('CÉDULA: ' + cedula, 3, 26);
        doc.text('EDAD: ' + edad, 48, 26);
        doc.text('SEXO: ' + sexo, 66, 26);

        doc.setDrawColor(31, 78, 104);
        doc.roundedRect(3, 29, 38, 7, 1, 1);
        doc.roundedRect(3, 37, 38, 7, 1, 1);
        doc.setTextColor(23, 33, 43);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(4.2);
        doc.text('GRUPO SANGUÍNEO (ABO)', 4.5, 33.3);
        doc.text('FACTOR Rh', 4.5, 41.3);
        doc.setTextColor(31, 78, 104);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(grupo, 39.5, 33.5, { align: 'right', maxWidth: 18 });
        doc.text(factorRh, 39.5, 41.5, { align: 'right', maxWidth: 18 });

        doc.setTextColor(23, 33, 43);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(4);
        doc.text('Fecha: ' + fecha, 3, 48);
        doc.line(48, 42, 80.6, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(4.3);
        doc.text('Lcda. Andréina Rondón', 64.3, 44.5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(3.7);
        doc.text('Bioanalista Responsable', 64.3, 46.5, { align: 'center' });
        doc.setProperties({ title: 'Carnet de grupo sanguíneo - ' + nombre, subject: 'Carnet de grupo sanguíneo y factor Rh' });

        ventanaImpresion.document.write('<p style="font-family:Arial;padding:24px">Preparando vista previa del carnet...</p>');
        ventanaImpresion.document.close();
        ventanaImpresion.location.href = doc.output('bloburl');
    }

    function vistaPrevia() {
        if (new URLSearchParams(window.location.search).get('carnet') === 'tipo-sanguineo') {
            generarPDFCarnet();
            return;
        }
        var areaReporte = document.getElementById('area-imprimir');
        if (!areaReporte || areaReporte.style.display === 'none') {
            window.Notifications.error('No hay resultados visibles para imprimir.');
            return;
        }
        generarPDF('imprimir');
    }

    function textoPlano(valor) {
        return String(valor == null ? '' : valor).replace(/<[^>]*>/g, '').trim();
    }

    /*
     * Generación tabular conservada para una futura versión:
     *
    function agregarTablaPDF(doc, titulo, encabezados, filas, opciones) {
        opciones = opciones || {};
        var filasTabla = filas.slice();
        var yInicial = opciones.y || 20;
        var pageHeight = doc.internal.pageSize.getHeight();
        var espacioInferior = 30;
        if (titulo && opciones.alturaMinima && yInicial + opciones.alturaMinima > pageHeight - espacioInferior) {
            doc.addPage();
            if (opciones.didDrawPage) {
                opciones.didDrawPage({ pageNumber: doc.getNumberOfPages() });
            }
            yInicial = opciones.startY || 56;
        }

        if (titulo) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(31, 78, 104);
            doc.text(titulo.toUpperCase(), 14, yInicial);
            yInicial += 5;
            doc.setTextColor(25, 25, 25);
        }

        doc.autoTable({
            startY: yInicial,
            head: [encabezados],
            body: filasTabla,
            theme: 'grid',
            margin: { top: opciones.marginTop || 43, right: 14, bottom: 30, left: 14 },
            styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.5, textColor: [25, 25, 25] },
            headStyles: { fillColor: [31, 78, 104], textColor: [255, 255, 255], fontStyle: 'bold' },
            alternateRowStyles: { fillColor: [248, 251, 253] },
            columnStyles: opciones.columnStyles || {},
            didDrawPage: opciones.didDrawPage,
            pageBreak: opciones.pageBreak || 'avoid',
            rowPageBreak: 'avoid'
        });
        return doc.lastAutoTable.finalY + 7;
    }
    */

    function agregarResultadosTexto(doc, titulo, resultados, opciones) {
        opciones = opciones || {};
        var pageHeight = doc.internal.pageSize.getHeight();
        var margenInferior = 30;
        var margenIzquierdo = 14;
        var ancho = doc.internal.pageSize.getWidth() - 28;
        var altoLinea = 7.5 * 25.4 / 72 * 0.9;
        var anchoPrueba = opciones.referenciasAnchas ? 56 : 72;
        var anchoResultado = opciones.referenciasAnchas ? 38 : 45;
        var columnas = {
            prueba: { x: margenIzquierdo, ancho: anchoPrueba },
            resultado: { x: margenIzquierdo + anchoPrueba, ancho: anchoResultado },
            referencia: {
                x: margenIzquierdo + anchoPrueba + anchoResultado,
                ancho: ancho - anchoPrueba - anchoResultado
            }
        };
        var y = opciones.y || 20;

        function nuevaPagina() {
            doc.addPage();
            if (opciones.didDrawPage) {
                opciones.didDrawPage({ pageNumber: doc.getNumberOfPages() });
            }
            return opciones.startY || 56;
        }

        function textoCelda(valor, columna, preservarTextoLiteral) {
            var valorTexto = valor === null || valor === undefined || String(valor).trim() === '' ? '-' : valor;
            return doc.splitTextToSize(
                preservarTextoLiteral ? String(valorTexto) : textoPlano(valorTexto),
                columna.ancho - 3
            );
        }

        function escribirTextoConExponentes(texto, x, y, lineHeightFactor) {
            var lineas = Array.isArray(texto) ? texto : [texto];
            lineHeightFactor = lineHeightFactor || 0.9;
            var patronExponente = /x10([³⁶])/g;
            var contieneExponentes = lineas.some(function(linea) {
                return patronExponente.test(linea);
            });
            patronExponente.lastIndex = 0;
            if (!contieneExponentes) {
                doc.text(texto, x, y, { lineHeightFactor: lineHeightFactor });
                return;
            }

            var tamanoBase = 7.5;
            var tamanoExponente = tamanoBase * 0.7;
            var altoLinea = tamanoBase * 25.4 / 72 * lineHeightFactor;
            lineas.forEach(function(linea, indiceLinea) {
                var posicion = 0;
                var posicionX = x;
                var posicionY = y + indiceLinea * altoLinea;
                var coincidencia;
                patronExponente.lastIndex = 0;
                while ((coincidencia = patronExponente.exec(linea)) !== null) {
                    var prefijo = linea.slice(posicion, coincidencia.index + 3);
                    if (prefijo) {
                        doc.text(prefijo, posicionX, posicionY);
                        posicionX += doc.getTextWidth(prefijo);
                    }
                    doc.setFontSize(tamanoExponente);
                    var exponente = coincidencia[1] === '³' ? '3' : '6';
                    doc.text(exponente, posicionX, posicionY - 0.8);
                    posicionX += doc.getTextWidth(exponente);
                    doc.setFontSize(tamanoBase);
                    posicion = patronExponente.lastIndex;
                }
                var sufijo = linea.slice(posicion);
                if (sufijo) doc.text(sufijo, posicionX, posicionY);
            });
        }

        function escribirEncabezados() {
            if (y + 7 > pageHeight - margenInferior) y = nuevaPagina();
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(25, 25, 25);
            doc.text('PARÁMETRO', columnas.prueba.x, y);
            doc.text('RESULTADO', columnas.resultado.x, y);
            doc.text('VALORES DE REFERENCIA', columnas.referencia.x, y);
            y += 3;
            doc.setDrawColor(120, 120, 120);
            doc.setLineWidth(0.25);
            doc.line(margenIzquierdo, y, margenIzquierdo + ancho, y);
            y += 4;
        }

        function prepararFila(resultado) {
            var anchoColumnaIndicador = 6;
            var columnaResultado = {
                x: columnas.resultado.x + anchoColumnaIndicador,
                ancho: columnas.resultado.ancho - anchoColumnaIndicador
            };
            var nombre = textoCelda(resultado.nombre || 'Examen', columnas.prueba);
            var valor = textoCelda(resultado.resultado, columnaResultado, resultado.resultadoLiteral);
            var referencia = textoCelda(resultado.referencia, columnas.referencia);
            var altoLineaResultado = altoLinea * (resultado.resultadoLineHeightFactor || 0.9) / 0.9;
            return {
                nombre: nombre,
                valor: valor,
                referencia: referencia,
                columnaResultado: columnaResultado,
                alto: Math.max(
                    nombre.length * altoLinea,
                    valor.length * altoLineaResultado,
                    referencia.length * altoLinea
                ) + 1.5
            };
        }

        function calcularAltoFila(resultado) {
            return prepararFila(resultado).alto;
        }

function escribirFila(resultado) {
        var fila = prepararFila(resultado);
        var alto = fila.alto;
        if (y + alto > pageHeight - margenInferior) {
            y = nuevaPagina();
            escribirEncabezados();
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(25, 25, 25);
        if (resultado.indicador === 'alto' || resultado.indicador === 'bajo') {
            dibujarIndicadorDireccion(doc, resultado.indicador, columnas.resultado.x, y);
        }
        if (resultado.indicadorExtremo === 'VE') {
            var veX = columnas.resultado.x +
                (resultado.indicador === 'alto' || resultado.indicador === 'bajo' ? 2.5 : 1.5);
            doc.setFontSize(6);
            doc.setTextColor(220, 53, 69);
            doc.setFont('helvetica', 'bold');
            doc.text('VE', veX, y - 0.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(25, 25, 25);
        }
        escribirTextoConExponentes(fila.nombre, columnas.prueba.x, y);
        escribirTextoConExponentes(
            fila.valor,
            fila.columnaResultado.x,
            y,
            resultado.resultadoLineHeightFactor
        );
        escribirTextoConExponentes(fila.referencia, columnas.referencia.x, y);
        y += alto;
    }

        function escribirTitulo() {
            // El título, los encabezados y la primera fila forman un bloque
            // indivisible: si no caben completos, el bloque entero pasa a la
            // hoja siguiente. Así el título nunca queda aislado al final de
            // una página ni se separa del examen que encabeza.
            var altoEncabezados = 7;
            var altoPrimeraFila = resultados.length ? calcularAltoFila(resultados[0]) : 0;
            if (y + 8 + altoEncabezados + altoPrimeraFila > pageHeight - margenInferior) {
                y = nuevaPagina();
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.setTextColor(31, 78, 104);
            doc.text(textoPlano(titulo).toUpperCase(), margenIzquierdo, y);
            y += 8;
        }

        if (titulo) escribirTitulo();
        escribirEncabezados();

        // Agrupar las filas en bloques pequeños: una fila nunca se parte entre dos
        // hojas. Si una fila excede el espacio disponible, comienza completa en la
        // siguiente página y las siguientes filas cortas pueden seguir llenándola.
        resultados.forEach(escribirFila);

        /*
         * Formato anterior por bloques de texto, conservado como referencia:
         *
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(25, 25, 25);
            doc.text(lineas, 14, y);
            y += lineas.length * 3.8;
         */
        return y + 2;
    }

    /**
     * Tabla de resultados en PDF para cualquier examen compuesto.
     *
     * Mismo contrato que `renderTablaParametrosDom`: recibe `{grupos, ordenGrupos}`
     * ya normalizado y dibuja un bloque con encabezados repetidos en cada página
     * y una fila por parámetro. Un examen nuevo no requiere código aquí.
     *
     * @returns {number} coordenada Y libre para seguir dibujando
     */
    function agregarGruposPDF(doc, titulo, grupos, ordenGrupos, opciones) {
        opciones = opciones || {};
        var pageHeight = doc.internal.pageSize.getHeight();
        var margenIzquierdo = 14;
        var margenInferior = 30;
        var ancho = doc.internal.pageSize.getWidth() - 28;
        var altoLinea = 7.5 * 25.4 / 72 * 0.9;
        var omitirUnidad = opciones.omitirUnidad === true;
        var columnas = {
            parametro: { x: margenIzquierdo, ancho: omitirUnidad ? 58 : 51 },
            resultado: { x: margenIzquierdo + (omitirUnidad ? 58 : 51), ancho: omitirUnidad ? 46 : 43 },
            unidad: { x: margenIzquierdo + 94, ancho: 23 },
            referencia: {
                x: margenIzquierdo + (omitirUnidad ? 104 : 117),
                ancho: ancho - (omitirUnidad ? 104 : 117)
            }
        };
        var y = opciones.y || 20;

        function estimarAlturaBloque() {
            var altura = 11;
            (ordenGrupos || []).forEach(function(grupo) {
                var filas = grupos[grupo];
                if (!filas || !filas.length) return;
                altura += 5;
                filas.forEach(function(fila) {
                    var celdas = [
                        doc.splitTextToSize(valorImprimible(fila.nombre), columnas.parametro.ancho - 6),
                        doc.splitTextToSize(valorImprimible(fila.resultado), columnas.resultado.ancho - 4)
                    ];
                    if (!omitirUnidad) {
                        celdas.push(doc.splitTextToSize(valorImprimible(fila.unidad), columnas.unidad.ancho - 4));
                    }
                    celdas.push(doc.splitTextToSize(referenciaDe(fila), columnas.referencia.ancho - 4));
                    altura += Math.max.apply(null, celdas.map(function(celda) { return celda.length; })) * altoLinea + 1.5;
                });
            });
            return altura;
        }

        if (opciones.bloqueIndivisible === true &&
            y + estimarAlturaBloque() > pageHeight - margenInferior) {
            doc.addPage();
            if (opciones.didDrawPage) {
                opciones.didDrawPage({ pageNumber: doc.getNumberOfPages() });
            }
            y = opciones.startY || 56;
        }

        function nuevaPagina() {
            doc.addPage();
            if (opciones.didDrawPage) {
                opciones.didDrawPage({ pageNumber: doc.getNumberOfPages() });
            }
            y = opciones.startY || 56;
            escribirEncabezados();
        }

        function escribirEncabezados() {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            doc.setTextColor(25, 25, 25);
            doc.setFillColor(233, 233, 233);
            doc.rect(margenIzquierdo, y - 3, ancho, 5.5, 'F');
            doc.text('PARÁMETRO', columnas.parametro.x + 2, y);
            doc.text('RESULTADO', columnas.resultado.x + 2, y);
            if (!omitirUnidad) doc.text('UNIDAD', columnas.unidad.x + 2, y);
            doc.text('VALOR DE REFERENCIA', columnas.referencia.x + 2, y);
            y += 5;
        }

        function escribirTituloGrupo(grupo) {
            if (y + 8 > pageHeight - margenInferior) nuevaPagina();
            doc.setFillColor(230, 237, 243);
            doc.rect(margenIzquierdo, y - 3, ancho, 5, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(31, 78, 104);
            doc.text(textoPlano(grupo).toUpperCase(), margenIzquierdo + 2, y);
            y += 5;
        }

        if (y + 12 > pageHeight - margenInferior) {
            doc.addPage();
            if (opciones.didDrawPage) {
                opciones.didDrawPage({ pageNumber: doc.getNumberOfPages() });
            }
            y = opciones.startY || 56;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(31, 78, 104);
        doc.text(textoPlano(titulo).toUpperCase(), margenIzquierdo, y);
        y += 6;
        escribirEncabezados();

        (ordenGrupos || []).forEach(function(grupo) {
            var filas = grupos[grupo];
            if (!filas || !filas.length) return;
            escribirTituloGrupo(grupo);

            if (opciones.bloqueIndivisible === true) {
                var altoGrupoEstimado = 5;
                filas.forEach(function(fila) {
                    var celdasGrupo = [
                        doc.splitTextToSize(valorImprimible(fila.nombre), columnas.parametro.ancho - 6),
                        doc.splitTextToSize(valorImprimible(fila.resultado), columnas.resultado.ancho - 4)
                    ];
                    if (!omitirUnidad) celdasGrupo.push(doc.splitTextToSize(valorImprimible(fila.unidad), columnas.unidad.ancho - 4));
                    celdasGrupo.push(doc.splitTextToSize(referenciaDe(fila), columnas.referencia.ancho - 4));
                    altoGrupoEstimado += Math.max.apply(null, celdasGrupo.map(function(celda) { return celda.length; })) * altoLinea + 1.5;
                });
                if (y + altoGrupoEstimado > pageHeight - margenInferior) {
                    doc.addPage();
                    if (opciones.didDrawPage) opciones.didDrawPage({ pageNumber: doc.getNumberOfPages() });
                    y = opciones.startY || 56;
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(9);
                    doc.setTextColor(31, 78, 104);
                    doc.text(textoPlano(titulo).toUpperCase(), margenIzquierdo, y);
                    y += 6;
                    escribirEncabezados();
                    escribirTituloGrupo(grupo);
                }
            }

            filas.forEach(function(fila) {
                // Sin `textoPlano`: un resultado puede contener de forma literal
                // algo como "<observado>" y jsPDF no interpreta HTML, así que
                // quitar etiquetas perdería el dato clínico.
                var celdas = [
                    doc.splitTextToSize(valorImprimible(fila.nombre), columnas.parametro.ancho - 6),
                    doc.splitTextToSize(valorImprimible(fila.resultado), columnas.resultado.ancho - 4)
                ];
                if (!omitirUnidad) {
                    celdas.push(doc.splitTextToSize(valorImprimible(fila.unidad), columnas.unidad.ancho - 4));
                }
                celdas.push(doc.splitTextToSize(referenciaDe(fila), columnas.referencia.ancho - 4));
                var alto = Math.max.apply(null, celdas.map(function(c) { return c.length; })) * altoLinea + 1.5;
                if (y + alto > pageHeight - margenInferior) {
                    if (opciones.bloqueIndivisible === true) {
                        doc.addPage();
                        if (opciones.didDrawPage) {
                            opciones.didDrawPage({ pageNumber: doc.getNumberOfPages() });
                        }
                        y = opciones.startY || 56;
                        doc.setFont('helvetica', 'bold');
                        doc.setFontSize(9);
                        doc.setTextColor(31, 78, 104);
                        doc.text(textoPlano(titulo).toUpperCase(), margenIzquierdo, y);
                        y += 6;
                        escribirEncabezados();
                        escribirTituloGrupo(grupo);
                    } else {
                        nuevaPagina();
                        escribirTituloGrupo(grupo);
                    }
                }
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7.5);
                doc.setTextColor(25, 25, 25);
                doc.text(celdas[0], columnas.parametro.x + 2, y, { lineHeightFactor: 0.9 });
                doc.text(celdas[1], columnas.resultado.x + 2, y, { lineHeightFactor: 0.9 });
                if (!omitirUnidad) {
                    doc.text(celdas[2], columnas.unidad.x + 2, y, { lineHeightFactor: 0.9 });
                }
                doc.text(celdas[omitirUnidad ? 2 : 3], columnas.referencia.x + 2, y, { lineHeightFactor: 0.9 });
                if (opciones.mostrarLineasFilas !== false) {
                    doc.setDrawColor(210, 215, 220);
                    doc.setLineWidth(0.2);
                    doc.line(margenIzquierdo, y + alto - 1.5, margenIzquierdo + ancho, y + alto - 1.5);
                }
                y += alto;
            });
        });

        return y + 2;
    }

    function construirPDF(payload, logoData) {
        if (!window.jspdf || !window.jspdf.jsPDF) return null;
        var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
        var pageWidth = doc.internal.pageSize.getWidth();
        var pageHeight = doc.internal.pageSize.getHeight();
        var anchoContenido = pageWidth - 28;
        var h = payload.header;

        function encabezadoPagina(data) {
            var logoX = 8;
            var logoY = 7;
            var logoSize = 31;
            if (logoData) {
                try {
                    doc.addImage(logoData, 'PNG', logoX, logoY, logoSize, logoSize);
                } catch (e) {}
            }
            doc.setTextColor(25, 25, 25);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10.5);
            doc.text('UNIDAD MÉDICO QUIRÚRGICA', 42, 16);
            doc.text('LUZ CORONADO C. A.', 42, 21);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            doc.text('Calle Principal Casa N° S/N Barrio Páez. El Nula, Estado Apure, Venezuela', 42, 26);
            doc.text('RIF: J-412745735  |  Teléfono: 0416 4740671', 42, 30);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.text('Fecha de Emisión:', pageWidth - 14, 17, { align: 'right' });
            doc.setFont('helvetica', 'normal');
            doc.text(textoPlano(h.fechaEmision), pageWidth - 14, 22, { align: 'right' });
            doc.text('Orden N° ' + textoPlano(h.orden), pageWidth - 14, 27, { align: 'right' });
            doc.setDrawColor(31, 78, 104);
            doc.setLineWidth(0.5);
            doc.line(14, 36, pageWidth - 14, 36);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(tamanoFuentePaciente);
            doc.setTextColor(25, 25, 25);
            doc.text(lineasPaciente, 14, 43);
            var lineaSeparadoraY = 43 + (lineasPaciente.length * 3.5) + 1;
            doc.setDrawColor(190, 200, 210);
            doc.setLineWidth(0.25);
            doc.line(14, lineaSeparadoraY, pageWidth - 14, lineaSeparadoraY);
            doc.setFontSize(7);
            doc.setTextColor(90, 90, 90);
            doc.text('Página ' + data.pageNumber, pageWidth / 2, pageHeight - 8, { align: 'center' });
            doc.setDrawColor(0, 0, 0);
            doc.setLineWidth(0.3);
            doc.line(pageWidth / 2 - 30, pageHeight - 22, pageWidth / 2 + 30, pageHeight - 22);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7);
            doc.setTextColor(25, 25, 25);
            doc.text('Lcda. Andréina Rondón', pageWidth / 2, pageHeight - 18, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.5);
            doc.text('Bioanalista Responsable  |  C.B. 17.774  |  MPPS 20.913', pageWidth / 2, pageHeight - 14, { align: 'center' });
        }

        doc.setProperties({ title: 'Reporte de resultados - ' + textoPlano(h.nombre) + '-' + textoPlano(h.orden), subject: 'Resultados de laboratorio' });
        var datosPaciente = 'Paciente: ' + textoPlano(h.nombre) +
            '  |  Cédula: ' + textoPlano(h.cedula) +
            '  |  Edad: ' + textoPlano(h.edad) +
            '  |  Sexo: ' + textoPlano(h.sexo) + 
            '  |  Teléfono: ' + textoPlano(h.telefono);
        var anchoDisponiblePaciente = pageWidth - 28;
        // Ajustar tamaño de fuente para que el texto del paciente quepa en una línea
        doc.setFont('helvetica', 'normal');//
        doc.setFontSize(7.5);
        var anchoPaciente = doc.getTextWidth(datosPaciente);
        var tamanoFuentePaciente = anchoPaciente > anchoDisponiblePaciente
            ? 7.5 * anchoDisponiblePaciente / anchoPaciente
            : 7.5;
        var lineasPaciente = [datosPaciente];
        // Dividir en varias líneas si es necesario
        var yDespuesEncabezado = 43 + (lineasPaciente.length * 3.5) + 1 + 8;
        encabezadoPagina({ pageNumber: 1 });
        var y = yDespuesEncabezado;
        doc.setFont('helvetica', 'bold');// para títulos de secciones
        doc.setFontSize(11);// tamaño de fuente para títulos de secciones
        doc.text('', pageWidth / 2, y, { align: 'center' });// espacio para posibles títulos de sección
        y += 1;// espacio después del encabezado del reporte
      

        // Función para escribir observaciones del bioanalista en el PDF
        function escribirObservacionesBioanalista(texto, titulo) {
            if (!texto || String(texto).trim() === '') return;
            var lineas = doc.splitTextToSize(String(texto), pageWidth - 28);
            if (y + 12 > pageHeight - 30) {
                doc.addPage();
                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                y = yDespuesEncabezado;
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(31, 78, 104);
            doc.text(titulo || 'OBSERVACIONES', 14, y + 4);
            y += 8;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(25, 25, 25);
            lineas.forEach(function(linea) {
                if (y + 3.6 > pageHeight - 30) {
                    doc.addPage();
                    encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                    y = yDespuesEncabezado;
                }
                doc.text(linea, 14, y);
                y += 3.6;
            });
            y += 2;
        }

        function escribirAntibiogramaUrocultivo(urocultivo) {
            if (y + 12 > pageHeight - 30) {
                doc.addPage();
                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                y = yDespuesEncabezado;
            }
            var anchoContenido = pageWidth - 28;
            doc.setFillColor(232, 241, 250);
            doc.setDrawColor(190, 210, 230);
            doc.roundedRect(14, y - 4, anchoContenido, 9, 1.5, 1.5, 'FD');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            doc.setTextColor(31, 78, 104);
            doc.text('ANÁLISIS MICROBIOLÓGICO', pageWidth / 2, y + 1.5, { align: 'center' });
            y += 10;

            function escribirTituloSeccion(titulo) {
                if (y + 8 > pageHeight - 30) {
                    doc.addPage();
                    encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                    y = yDespuesEncabezado;
                }
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8);
                doc.setTextColor(31, 78, 104);
                doc.text(titulo.toLocaleUpperCase('es'), 14, y + 3);
                doc.setDrawColor(215, 224, 233);
                doc.setLineWidth(0.2);
                doc.line(14, y + 4.5, pageWidth - 14, y + 4.5);
                y += 8;
            }

            function escribirDato(etiqueta, valor) {
                if (valor == null || String(valor).trim() === '') return;
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8);
                var anchoValor = anchoContenido - 48;
                var lineas = doc.splitTextToSize(String(valor), anchoValor);
                lineas.forEach(function(linea, indice) {
                    if (y + 4 > pageHeight - 30) {
                        doc.addPage();
                        encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                        y = yDespuesEncabezado;
                    }
                    if (indice === 0) {
                        doc.setFont('helvetica', 'bold');
                        doc.setFontSize(8);
                        doc.setTextColor(75, 90, 106);
                        doc.text(etiqueta + ':', 14, y);
                        doc.setFont('helvetica', 'normal');
                        doc.setTextColor(25, 25, 25);
                    }
                    doc.text(linea, 58, y);
                    y += 4;
                });
                y += 2;
            }

            escribirDato('Examen solicitado', 'Urocultivo');
            [
                { titulo: 'Sedimento urinario (40x)', valor: urocultivo.sedimentoUrinario },
                { titulo: 'Coloración Gram (100x)', valor: urocultivo.coloracionGram },
                { titulo: 'Recuento de colonias', valor: urocultivo.recuentoColonias }
            ].forEach(function(campo) {
                if (!campo.valor) return;
                escribirTituloSeccion(campo.titulo);
                escribirDato(campo.titulo, campo.valor);
            });
            (urocultivo.resultadosCultivo || []).forEach(function(resultado, indice) {
                if (!resultado) return;
                if (indice === 0 || !urocultivo.resultadosCultivo[indice - 1]) {
                    escribirTituloSeccion('Resultado del cultivo');
                }
                escribirDato('Resultado #' + (indice + 1), resultado);
            });
            if (!(urocultivo.resultadosCultivo || []).length && urocultivo.resultadoCultivo) {
                escribirTituloSeccion('Resultado del cultivo');
                escribirDato('Resultado #1', urocultivo.resultadoCultivo);
            }
            var tieneMicroorganismos = (urocultivo.microorganismos || []).some(function(microorganismo) {
                return String(microorganismo.nombre || '').trim() !== '';
            });
            if (tieneMicroorganismos) escribirTituloSeccion('Microorganismos aislados');
            (urocultivo.microorganismos || []).forEach(function(microorganismo, indice) {
                if (microorganismo.nombre) {
                    escribirDato('#' + (indice + 1), microorganismo.nombre);
                }
            });
            if (urocultivo.antibioticoOmitido) {
                escribirTituloSeccion('Antibiograma');
                escribirDato('Antibiograma', 'Omitido');
            }

            var metodosActivos = [];
            if (urocultivo.metodos.difusion) metodosActivos.push({ id: 'difusion', nombre: 'Difusión' });
            if (urocultivo.metodos.cmi) metodosActivos.push({ id: 'cmi', nombre: 'CMI' });
            var metodosImpresos = Object.create(null);
            if (!urocultivo.antibioticoOmitido) {
                (urocultivo.microorganismos || []).forEach(function(microorganismo, indice) {
                    var registros = (urocultivo.antibioticos || []).map(function(abx) {
                        var valores = abx.resultados[String(indice)] || {};
                        return { abx: abx, valores: valores };
                    });
                    var metodos = metodosActivos.filter(function(metodo) {
                        return registros.some(function(registro) {
                            return String(registro.valores[metodo.id] == null
                                ? '' : registro.valores[metodo.id]).trim() !== '';
                        });
                    });
                    var filas = registros.filter(function(registro) {
                        return metodos.some(function(metodo) {
                            return String(registro.valores[metodo.id] == null
                                ? '' : registro.valores[metodo.id]).trim() !== '';
                        });
                    });
                    if (!metodos.length || !filas.length) return;

                    if (y + 10 > pageHeight - 30) {
                        doc.addPage();
                        encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                        y = yDespuesEncabezado;
                    }
                    if (!metodosImpresos.titulo) {
                        escribirTituloSeccion('Antibiograma');
                        metodosImpresos.titulo = true;
                    }
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(7.5);
                    doc.setTextColor(31, 78, 104);
                    doc.text('Método: ' + metodos.map(function(metodo) { return metodo.nombre; }).join(' y ') +
                        ' · Microorganismo #' + (indice + 1), 14, y + 3);
                    y += 6;

                    var encabezados = ['Antibiótico'].concat(metodos.map(function(metodo) {
                        metodosImpresos[metodo.id] = true;
                        return metodo.nombre;
                    }));
                    var cuerpo = filas.map(function(registro) {
                        return [registro.abx.antibiotico].concat(metodos.map(function(metodo) {
                            var valor = registro.valores[metodo.id];
                            return valor == null || String(valor).trim() === '' ? '-' : valor;
                        }));
                    });
                    var anchoTabla = pageWidth - 28;
                    var anchoAntibiotico = metodos.length === 1 ? anchoTabla * 0.62 : anchoTabla * 0.5;
                    var anchoMetodo = (anchoTabla - anchoAntibiotico) / metodos.length;
                    var columnas = { 0: { cellWidth: anchoAntibiotico } };
                    metodos.forEach(function(_metodo, indiceMetodo) {
                        columnas[indiceMetodo + 1] = { cellWidth: anchoMetodo };
                    });
                    var paginaInicial = doc.getNumberOfPages();
                    doc.autoTable({
                        startY: y,
                        head: [encabezados],
                        body: cuerpo,
                        theme: 'striped',
                        margin: { top: yDespuesEncabezado, right: 14, bottom: 30, left: 14 },
                        styles: {
                            font: 'helvetica',
                            fontSize: 8,
                            cellPadding: 2,
                            overflow: 'linebreak',
                            textColor: [25, 25, 25],
                            lineWidth: 0.1
                        },
                        headStyles: {
                            fillColor: [31, 78, 104],
                            textColor: [255, 255, 255],
                            fontStyle: 'bold'
                        },
                        alternateRowStyles: { fillColor: [248, 251, 253] },
                        columnStyles: columnas,
                        tableWidth: anchoTabla,
                        showHead: 'everyPage',
                        rowPageBreak: 'avoid',
                        didDrawPage: function() {
                            if (doc.getNumberOfPages() > paginaInicial) {
                                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                            }
                        }
                    });
                    y = doc.lastAutoTable.finalY + 5;
                });
            }
            if (metodosImpresos.difusion) {
                escribirDato('Interpretación', 'S: Sensible  |  I: Intermedio  |  R: Resistente');
            }
            if (metodosImpresos.cmi) {
                escribirDato('CMI', 'Concentración Mínima Inhibitoria');
            }
            if (urocultivo.observaciones) {
                escribirTituloSeccion('Observaciones');
                escribirDato('Observaciones', urocultivo.observaciones);
            }
        }

        function escribirHemocultivo(datos) {
            if (y + 12 > pageHeight - 30) {
                doc.addPage();
                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                y = yDespuesEncabezado;
            }
            var anchoContenido = pageWidth - 28;

            doc.setFillColor(232, 241, 250);
            doc.setDrawColor(190, 210, 230);
            doc.roundedRect(14, y - 4, anchoContenido, 9, 1.5, 1.5, 'FD');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            doc.setTextColor(31, 78, 104);
            doc.text('ANÁLISIS MICROBIOLÓGICO', pageWidth / 2, y + 1.5, { align: 'center' });
            y += 10;

            function escribirDatoHemo(etiqueta, valor) {
                if (valor == null || String(valor).trim() === '') return;
                if (y + 8 > pageHeight - 30) {
                    doc.addPage();
                    encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                    y = yDespuesEncabezado;
                }
                var textoEtiqueta = etiqueta + ':';
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8);
                var xValor = 14 + doc.getTextWidth(textoEtiqueta) + 3;
                var enLinea = pageWidth - 14 - xValor >= 35;
                var anchoValor = enLinea ? pageWidth - 14 - xValor : anchoContenido;
                var lineas = doc.splitTextToSize(String(valor).trim(), anchoValor);
                if (!enLinea) {
                    doc.setTextColor(75, 90, 106);
                    doc.text(textoEtiqueta, 14, y);
                    y += 4;
                }
                lineas.forEach(function(linea, indice) {
                    if (y + 4 > pageHeight - 30) {
                        doc.addPage();
                        encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                        y = yDespuesEncabezado;
                    }
                    if (enLinea && indice === 0) {
                        doc.setTextColor(75, 90, 106);
                        doc.text(textoEtiqueta, 14, y);
                    }
                    doc.setFont('helvetica', 'normal');
                    doc.setTextColor(25, 25, 25);
                    doc.text(linea, enLinea ? xValor : 14, y);
                    doc.setFont('helvetica', 'bold');
                    y += 4;
                });
                y += 2;
            }

            // 1. Datos de la Muestra
            escribirDatoHemo('EXAMEN SOLICITADO', datos.examenSolicitado);
            escribirDatoHemo('SITIO ANATÓMICO DE LA TOMA DE MUESTRA', datos.sitioAnatomico);
            escribirDatoHemo('VOLUMEN DE MUESTRA RECOLECTADO', datos.volumenMuestra);

            // 2. Resultado del Cultivo
            if (y + 8 > pageHeight - 30) {
                doc.addPage();
                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                y = yDespuesEncabezado;
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(75, 90, 106);
            var labelResultado = 'RESULTADO DEL CULTIVO:';
            doc.text(labelResultado, 14, y);
            var anchoRes = doc.getTextWidth(labelResultado);

            doc.setFont('helvetica', 'normal');
            if (datos.estadoCultivo === 'negativo') {
                doc.text(' Negativo (Sin crecimiento bacteriano a los 5 días de incubación).', 14 + anchoRes, y);
                y += 8;
            } else {
                doc.text(' Crecimiento de:', 14 + anchoRes, y);
                y += 5;
                (datos.microorganismos || []).forEach(function(micro, idx) {
                    if (y + 6 > pageHeight - 30) {
                        doc.addPage();
                        encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                        y = yDespuesEncabezado;
                    }
                    doc.setFont('courier', 'bold');
                    doc.setFontSize(9);
                    var prefijo = '#' + (idx + 1) + ':';
                    doc.text(prefijo, 14, y);
                    var anchoPrefijo = doc.getTextWidth(prefijo);
                    doc.setFont('courier', 'bolditalic');
                    var textoMicroorganismo = doc.splitTextToSize(
                        micro.nombre,
                        anchoContenido - anchoPrefijo - 1
                    );
                    textoMicroorganismo.forEach(function(linea, indice) {
                        if (indice > 0) {
                            if (y + 6 > pageHeight - 30) {
                                doc.addPage();
                                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                                y = yDespuesEncabezado;
                            }
                            doc.text(linea, 14 + anchoPrefijo + 1, y);
                        } else {
                            doc.text(linea, 14 + anchoPrefijo + 1, y);
                        }
                        y += 6;
                    });
                });
                y += 3;
            }

            // 3. Observaciones
            if (datos.observaciones) {
                if (y + 12 > pageHeight - 30) {
                    doc.addPage();
                    encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                    y = yDespuesEncabezado;
                }
                doc.setFont('courier', 'normal');
                doc.setFontSize(8);
                doc.text('OBSERVACIONES:', 14, y);
                y += 6;
                var parrafos = datos.observaciones.split('\n');
                parrafos.forEach(function(parrafo) {
                    if (parrafo.trim() === '') {
                        y += 3;
                        return;
                    }
                    var lineas = doc.splitTextToSize(parrafo, anchoContenido);
                    lineas.forEach(function(linea) {
                        if (y + 5 > pageHeight - 30) {
                            doc.addPage();
                            encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                            y = yDespuesEncabezado;
                        }
                        doc.text(linea, 14, y);
                        y += 4.2;
                    });
                });
                y += 4;
            }

            // 4. Antibiograma (AL FINAL, solo si está activo)
            if (datos.incluirAntibiograma && (datos.antibiograma || []).length > 0) {
                if (y + 20 > pageHeight - 30) {
                    doc.addPage();
                    encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                    y = yDespuesEncabezado;
                }
                y += 2;
                doc.setFont('courier', 'normal');
                doc.setFontSize(9);
                doc.text('ANTIBIOGRAMA - Método : ' + (datos.metodoAntibiograma || 'DIFUSIÓN'), 14, y);
                y += 7;

                var colDosPuntosX = 14 + 68;
                var colResultadoX = 14 + 73;

                (datos.antibiograma || []).forEach(function(item) {
                    if (y + 5 > pageHeight - 30) {
                        doc.addPage();
                        encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                        y = yDespuesEncabezado;
                    }
                    doc.text(item.antibiotico, 14, y);
                    doc.text(':', colDosPuntosX, y);
                    doc.text(item.interpretacion, colResultadoX, y);
                    y += 4.5;
                });
                y += 4;
            }
        }

        // Escribir resultados de cada sección y subárea
        payload.secciones.forEach(function(seccion) {
            var alturaSeccion = 12;
            seccion.subareas.forEach(function(sub) {
                if (sub.rows) {
                    sub.rows.forEach(function(row) {
                        var nombre = doc.splitTextToSize(textoPlano(row.nombre || 'Examen'), 69);
                        var valor = doc.splitTextToSize(textoPlano(row.texto || row.resultado || ''), 42);
                        var referencia = doc.splitTextToSize(textoPlano(row.refTexto || '-'), 69);
                        alturaSeccion += Math.max(nombre.length, valor.length, referencia.length) * 4.1 + 2;
                    });
                }
                if (sub.notas) alturaSeccion += 20;
            });
            if (y + alturaSeccion > pageHeight - 30) {
                doc.addPage();
                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                y = yDespuesEncabezado;
            }

            seccion.subareas.forEach(function(sub) {
                if (sub.rows) {
                    var tituloSeccion = seccion.nombre === 'Perfiles'
                        ? (sub.titulo || '')
                        : seccion.nombre + (sub.titulo ? ' - ' + sub.titulo : '');
                    var filasPdf = sub.rows.map(function(row) {
                        var tipoToxoplasmosis = String(row.nombre || '').match(
                            /^Toxoplasmosis\s*\(?\s*(Ig[GM])\s*\)?$/i
                        );
                        var resultado = row.unidad && row.unidad !== '-'
                            ? row.texto + ' ' + row.unidad
                            : row.texto;
                        var observaciones = String(row.observaciones || '').trim();
                        if (observaciones && !row.esLeucogramaFecal) {
                            resultado += '\nObservaciones: ' + observaciones;
                        }
                        return {
                            nombre: tipoToxoplasmosis ? 'Toxoplasmosis' : row.nombre,
                            resultado: tipoToxoplasmosis
                                ? 'Ig' + tipoToxoplasmosis[1].slice(-1).toUpperCase() + ' ' + resultado
                                : resultado,
                            resultadoLiteral: !!observaciones && !row.esLeucogramaFecal,
                            resultadoLineHeightFactor: row.resultadoLineHeightFactor,
                            referencia: formatearReferencia(row.refTexto, row.unidad),
                            indicador: row.indicador
                        };
                    });
                    var esToxoplasmosis = filasPdf.some(function(fila) {
                        return fila.nombre === 'Toxoplasmosis' && /^Ig[GM]\s/.test(fila.resultado);
                    });
                    var esHematologiaCompleta = sub.rows.some(function(row) {
                        return row.id === 'globulos_rojos';
                    });
                    y = agregarResultadosTexto(doc, tituloSeccion, filasPdf, {
                        y: y,
                        didDrawPage: encabezadoPagina,
                        startY: yDespuesEncabezado,
                        referenciasAnchas: seccion.nombre === 'Perfiles' || esToxoplasmosis || esHematologiaCompleta
                    });
                    var filaLeucograma = sub.rows.find(function(row) {
                        return row.esLeucogramaFecal &&
                            String(row.observaciones || '').trim();
                    });
                    if (filaLeucograma && String(filaLeucograma.observaciones || '').trim()) {
                        escribirObservacionesBioanalista(
                            filaLeucograma.observaciones,
                            'OBSERVACIONES'
                        );
                    }
                    var contieneToxoplasmosis = sub.rows.some(function(row) {
                        return /^Toxoplasmosis\s*\(?\s*Ig[GM]\s*\)?$/i.test(String(row.nombre || ''));
                    });
                    if (contieneToxoplasmosis) {
                        escribirObservacionesBioanalista(
                            payload.toxoplasmosisObservaciones,
                            'OBSERVACIONES'
                        );
                    }
                }
                if (sub.notas) {
                    y = agregarResultadosTexto(doc, seccion.nombre + ' - Notas y Observaciones', [{
                        nombre: 'Observación',
                        resultado: sub.notas,
                        unidad: '-',
                        referencia: '-'
                    }], { y: y, didDrawPage: encabezadoPagina, startY: yDespuesEncabezado });
                }
            });
            y += 2;
            if (seccion.nombre === 'Hematología') {
                escribirObservacionesBioanalista(payload.hematologiaObservaciones);
            }
            if (seccion.nombre === 'Química Sanguínea') {
                escribirObservacionesBioanalista(
                    payload.quimicaSanguineaObservaciones,
                    'OBSERVACIONES'
                );
            }
        });

        if (payload.tipoSanguineo) {
            var observacionesTipoSanguineo = String(payload.tipoSanguineo.observaciones || '').replace(/\r\n/g, '\n').trim();
            var lineasObservacionesTipo = observacionesTipoSanguineo
                ? observacionesTipoSanguineo.split(/\r?\n/).reduce(function(total, linea) {
                    return total + Math.max(1, doc.splitTextToSize(textoPlano(linea || ' '), anchoContenido - 6).length);
                }, 0)
                : 0;
            var altoBloqueTipoSanguineo = 8 + 7 + 15 + (lineasObservacionesTipo ? 12 + lineasObservacionesTipo * 4 : 0);
            if (y + altoBloqueTipoSanguineo > pageHeight - 30) {
                doc.addPage();
                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                y = yDespuesEncabezado;
            }
            y = agregarResultadosTexto(doc, 'Grupo Sanguíneo y Factor Rh', [
                { nombre: 'Grupo Sanguíneo (ABO)', resultado: payload.tipoSanguineo.abo, referencia: 'A, B, AB u O' },
                { nombre: 'Factor Rh', resultado: payload.tipoSanguineo.rh, referencia: 'Positivo o Negativo' }
            ], { y: y, didDrawPage: encabezadoPagina, startY: yDespuesEncabezado });
            if (payload.tipoSanguineo.observaciones) {
                escribirObservacionesBioanalista(observacionesTipoSanguineo);
            }
            y += 4;
        }

        if (payload.antigenosFebriles.length) {
            var paginaInicialAntigenos = doc.getNumberOfPages();
            doc.autoTable({
                startY: y,
                head: [['Nombre del Antígeno', 'Resultado', 'Valor de Referencia']],
                body: payload.antigenosFebriles.map(function(fila) {
                    return [fila.nombre, fila.resultado, fila.referencia];
                }),
                theme: 'striped',
                margin: { top: yDespuesEncabezado, right: 14, bottom: 30, left: 14 },
                styles: {
                    font: 'helvetica',
                    fontSize: 8,
                    cellPadding: 2.5,
                    textColor: [25, 25, 25],
                    lineWidth: 0
                },
                headStyles: {
                    fillColor: [31, 78, 104],
                    textColor: [255, 255, 255],
                    fontStyle: 'bold',
                    lineWidth: 0
                },
                alternateRowStyles: { fillColor: [248, 251, 253] },
                columnStyles: {
                    0: { cellWidth: 73 },
                    1: { cellWidth: 45 },
                    2: { cellWidth: 64 }
                },
                tableLineWidth: 0,
                showHead: 'everyPage',
                rowPageBreak: 'avoid',
                didDrawPage: function() {
                    if (doc.getNumberOfPages() > paginaInicialAntigenos) {
                        encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                    }
                }
            });
            y = doc.lastAutoTable.finalY + 7;
        }

        if (payload.urocultivo) {
            escribirAntibiogramaUrocultivo(payload.urocultivo);
        }

        if (payload.baciloscopia) {
            if (!window.BaciloscopiaBkModule) {
                throw new Error('No se cargó el módulo de reporte de Baciloscopía BK.');
            }
            y = window.BaciloscopiaBkModule.renderizarReporteBkEnPDF(
                doc,
                payload.baciloscopia,
                y,
                function(datosPagina) {
                    encabezadoPagina(datosPagina);
                    return yDespuesEncabezado;
                }
            );
        }

        if (payload.hemocultivo) {
            escribirHemocultivo(payload.hemocultivo);
        }

        if (payload.frotisSangre) {
            y = window.FrotisSangreModule.renderizarReporteFspEnPDF(
                doc,
                payload.frotisSangre,
                y,
                function(datosPagina) {
                    encabezadoPagina(datosPagina);
                    return yDespuesEncabezado;
                },
                yDespuesEncabezado
            );
        }

        if (payload.cultivoSecreciones) {
            y = window.FrotisVaginalModule.renderizarReporteFrotisVaginalEnPDF(
                doc,
                payload.cultivoSecreciones,
                y,
                function(datosPagina) {
                    encabezadoPagina(datosPagina);
                    return yDespuesEncabezado;
                },
                yDespuesEncabezado
            );
        }

        if (payload.secrecion) {
            y = window.SecrecionModule.renderizarReporteSecrecionEnPDF(
                doc,
                payload.secrecion,
                y,
                function(datosPagina) {
                    encabezadoPagina(datosPagina);
                    return yDespuesEncabezado;
                },
                yDespuesEncabezado
            );
        }

        if (payload.antibiograma) {
            var abx = payload.antibiograma.datos.antibioticos || [];
            y = agregarResultadosTexto(doc, 'ANTIBIOGRAMA', abx.map(function(a) {
                return {
                    nombre: a.antibiotico,
                    resultado: a.resultado,
                    referencia: a.cmi ? 'CMI: ' + a.cmi : '-'
                };
            }), { y: y, didDrawPage: encabezadoPagina, startY: yDespuesEncabezado });
            if (abx.length === 0) {
                y = agregarResultadosTexto(doc, '', [{
                    nombre: 'Antibiótico',
                    resultado: '-',
                    unidad: 'CMI',
                    referencia: '-'
                }], { y: y, didDrawPage: encabezadoPagina, startY: yDespuesEncabezado });
            }
            if (payload.antibiograma.datos.observaciones &&
                String(payload.antibiograma.datos.observaciones).trim() !== '') {
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8.5);
                doc.setTextColor(31, 78, 104);
                doc.text('OBSERVACIONES DEL LABORATORIO', 14, y + 4);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8);
                doc.setTextColor(25, 25, 25);
                y += 5;
                y = agregarResultadosTexto(doc, '', [{
                    nombre: 'Observación',
                    resultado: payload.antibiograma.datos.observaciones,
                    unidad: '-',
                    referencia: '-'
                }], { y: y, didDrawPage: encabezadoPagina, startY: yDespuesEncabezado });
            }
        }

        var hecesRendered = false;
        if (payload.heces) {
                // Heces es un examen compacto: solo se cambia de hoja si realmente
            // no queda espacio suficiente para empezar el bloque completo.
            if (y + 12 > pageHeight - 30) {
                doc.addPage();
                encabezadoPagina({ pageNumber: doc.getNumberOfPages() });
                y = yDespuesEncabezado;
            }
            var tituloHeces = payload.heces.examenId === 'examen_heces_seriado' ? 'Examen de Heces Seriados' : 'Examen de Heces';
            y = agregarGruposPDF(doc, tituloHeces, payload.heces.grupos, payload.heces.ordenGrupos, {
                y: y,
                didDrawPage: encabezadoPagina,
                startY: yDespuesEncabezado,
                mostrarLineasFilas: false,
                omitirUnidad: true,
                bloqueIndivisible: true
            });
            escribirObservacionesBioanalista(payload.heces.observaciones);
            hecesRendered = true;
        }
        if (payload.uro) {
            // Heces y orina forman parte de una misma hoja cuando caben.
            // La función de grupos vuelve a comprobar el espacio real antes
            // de abrir una nueva página, por lo que no se fuerza un salto
            // únicamente porque el bloque anterior haya terminado.
            y = agregarGruposPDF(doc, 'EXAMEN DE ORINA', payload.uro.grupos, payload.uro.ordenGrupos, {
                y: y,
                didDrawPage: encabezadoPagina,
                startY: yDespuesEncabezado,
                mostrarLineasFilas: false,
                omitirUnidad: true,
                bloqueIndivisible: true
            });
            escribirObservacionesBioanalista(payload.uro.observaciones);
        }

        return doc;
    }
    /* ---------- Función para cargar el logo del PDF ---------- */
    function cargarLogoPDF() {
        return Promise.resolve("data:image/png;base64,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");
    }
    function descargarPDF() {
        generarPDF('descargar');
    }

    async function generarDesdePayload(payload, accion, nombreArchivo) {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            window.Notifications.error('No se pudo cargar el generador PDF. Revise la librería jsPDF.');
            return;
        }

        var ventanaImpresion = null;
        if (accion === 'imprimir') {
            ventanaImpresion = window.open('', '_blank');
            if (!ventanaImpresion) {
                window.Notifications.error('El navegador bloqueó la ventana de vista previa. Permita las ventanas emergentes para este sitio.');
                return;
            }
            ventanaImpresion.document.write('<p style="font-family: Arial; padding: 24px;">Preparando vista previa del PDF...</p>');
            ventanaImpresion.document.close();
        }

        var logoData = await cargarLogoPDF();
        var doc = construirPDF(payload, logoData);
        if (!doc) {
            if (ventanaImpresion) ventanaImpresion.close();
            return;
        }

        var nombreFinal = nombreArchivoReporte(payload.header.nombre, payload.header.orden, nombreArchivo);
        doc.setProperties({ title: nombreFinal, subject: 'Resultados de laboratorio' });

        if (accion === 'imprimir') {
            ventanaImpresion.location.href = doc.output('bloburl');
        } else {
            doc.save(nombreFinal + '.pdf');
        }
    }

    window.PdfReport = {
        buildPayload: buildPayload,
        leerSeleccionExamenes: leerSeleccionExamenes,
        filtrarExamenesSeleccionados: filtrarExamenesSeleccionados,
        renderDom: renderDom,
        construirPDF: construirPDF,
        generarPDF: generarPDF,
        generarDesdePayload: generarDesdePayload,
        vistaPrevia: vistaPrevia,
        descargarPDF: descargarPDF,
        mapearExamenesParaPdf: mapearExamenesParaPdf,
        // Núcleo reutilizable: un examen futuro sólo necesita un id de catálogo
        // con `items`; estas tres funciones resuelven agrupación y tabla.
        itemsDeExamen: itemsDeExamen,
        construirGruposDeExamen: construirGruposDeExamen,
        renderTablaParametrosDom: renderTablaParametrosDom,
        agregarGruposPDF: agregarGruposPDF,
        valorImprimible: valorImprimible,
        formatearReferencia: formatearReferencia
    };

    window.vistaPrevia = vistaPrevia;
    window.descargarPDF = descargarPDF;
})();