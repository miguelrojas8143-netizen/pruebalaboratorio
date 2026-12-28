/**
 * Construcción y manejo de los campos del formulario de examen de heces.
 * La definición de los campos y sus opciones vive aquí para que la interfaz no
 * dependa de parámetros antiguos guardados en la base de datos.
 * Soporta dos tipos: 'examen_heces' (directo) y 'examen_heces_seriado' (seriado).
 */
(function() {
    'use strict';

    var controles = Object.create(null);
    var tipoExamenActual = 'examen_heces';

    var observacionesPorDefecto = 'No se observaron formas parasitarias en la muestra observada.';

    // Campos base comunes a ambos tipos (Examen Directo de Heces)
    var camposBase = [
        { id: 'colorHeces', nombre: 'Color', tipo: 'seleccion_unica', opciones: ['Marrón', 'Amarillo', 'Rojo', 'Negro', 'Verde'], grupo: 'Examen Macroscópico' },
        { id: 'aspectoHeces', nombre: 'Aspecto', tipo: 'seleccion_unica', opciones: ['Homogéneo', 'Heterogéneo'], grupo: 'Examen Macroscópico' },
        { id: 'consistencia', nombre: 'Consistencia', tipo: 'seleccion_unica', opciones: ['Líquidas', 'Blandas', 'Pastosa', 'Duras'], refTexto: 'Blandas/Pastosas', grupo: 'Examen Macroscópico' },
        { id: 'restosAlimentos', nombre: 'Restos de Alimentos', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], grupo: 'Examen Macroscópico' },
        { id: 'mocoFecal', nombre: 'Moco', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], refTexto: 'Ausente', grupo: 'Examen Macroscópico' },
        { id: 'sangreHeces', nombre: 'Sangre', tipo: 'seleccion_unica', opciones: ['Presente', 'Ausente'], refTexto: 'Ausente', grupo: 'Examen Macroscópico' },
        { id: 'reaccion', nombre: 'Reacción', tipo: 'seleccion_unica', opciones: ['Ácida', 'Alcalina', 'Neutra'], grupo: 'Examen Macroscópico' },
        { id: 'eritrocitosHeces', nombre: 'Eritrocitos', tipo: 'texto', unidad: 'xcpo', refTexto: '0 xcpo', grupo: 'Examen Microscópico' },
        { id: 'leucocitosHeces', nombre: 'Leucocitos', tipo: 'texto', unidad: 'xcpo', refTexto: '0 xcpo', grupo: 'Examen Microscópico' },
        { id: 'cantidadParasitos', nombre: 'Cantidad de parásitos', tipo: 'texto', placeholder: 'Ej. 1-2 xcpo', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'helmintosParasitos', nombre: 'Helmintos', tipo: 'lista', placeholder: 'Ej. Ascaris lumbricoides', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'protozoariosParasitos', nombre: 'Protozoarios', tipo: 'lista', placeholder: 'Ej. Giardia lamblia', refTexto: 'Ausente', grupo: 'Examen Microscópico' },
        { id: 'otrosHeces', nombre: 'Otros', tipo: 'texto', placeholder: 'Blastocystis spp', grupo: 'Examen Microscópico' }
    ];

    // Campos adicionales para examen seriado (al inicio)
    var camposSeriado = [
        { id: 'numeroMuestras', nombre: 'Número de muestras', tipo: 'texto', placeholder: 'Ej: 3 muestras', grupo: 'Datos Iniciales' },
        { id: 'metodoConcentracion', nombre: 'Método de concentración', tipo: 'seleccion_unica', opciones: ['Formol-éter', 'Sedimentación espontánea', 'Sheather', 'Otros'], grupo: 'Datos Iniciales' }
    ];

    var camposObsoletos = [
        'phHeces',
        'glucosaHeces',
        'sustanciasReductoras',
        'leucocitosPMN',
        'leucocitosMononucleados',
        'directoConcentracion',
        'entamoebaColi',
        'floraBacteriana'
    ];

    function getCamposParaTipo(tipo) {
        if (tipo === 'examen_heces_seriado') {
            return camposSeriado.concat(camposBase);
        }
        return camposBase;
    }

    function crearCampo(campo) {
        var columna = document.createElement('div');
        columna.className = 'col-6 col-md-4';

        var etiqueta = document.createElement('label');
        etiqueta.className = 'form-label fw-semibold small';
        etiqueta.htmlFor = campo.id;
        etiqueta.textContent = campo.nombre + ':';
        columna.appendChild(etiqueta);

        if (campo.tipo === 'lista') {
            var listaContainer = document.createElement('div');
            listaContainer.className = 'lista-parasitos';
            columna.appendChild(listaContainer);

            function agregarFila(valor) {
                var fila = document.createElement('div');
                fila.className = 'input-group input-group-sm mb-1';
                var input = document.createElement('input');
                input.type = 'text';
                input.className = 'form-control form-control-sm';
                input.placeholder = campo.placeholder || 'Nombre del parásito';
                input.value = valor || '';
                var btnRemove = document.createElement('button');
                btnRemove.type = 'button';
                btnRemove.className = 'btn btn-outline-danger';
                btnRemove.setAttribute('aria-label', 'Eliminar parásito');
                btnRemove.innerHTML = '<i class="bi bi-x" aria-hidden="true"></i>';
                btnRemove.addEventListener('click', function() {
                    fila.remove();
                    if (listaContainer.querySelectorAll('input').length === 0) agregarFila('');
                });
                fila.appendChild(input);
                fila.appendChild(btnRemove);
                listaContainer.appendChild(fila);
                return input;
            }

            var btnAdd = document.createElement('button');
            btnAdd.type = 'button';
            btnAdd.className = 'btn btn-outline-primary btn-sm mt-1';
            btnAdd.style.fontSize = '0.75rem';
            btnAdd.style.padding = '0.1rem 0.5rem';
            btnAdd.innerHTML = '<i class="bi bi-plus-lg me-1"></i>Añadir Más ➕';
            btnAdd.addEventListener('click', function() { agregarFila(''); });
            columna.appendChild(btnAdd);

            controles[campo.id] = {
                tipo: 'lista',
                container: listaContainer,
                agregarFila: agregarFila,
                getValues: function() {
                    var valores = [];
                    listaContainer.querySelectorAll('input').forEach(function(input) {
                        var v = input.value.trim();
                        if (v) valores.push(v);
                    });
                    return valores;
                }
            };
            // siempre al menos una fila vacía para escribir el primer parásito
            agregarFila('');
        } else {
            var control;
            var entradaManual = null;
            if (campo.tipo === 'seleccion_unica') {
                control = document.createElement('select');
                control.className = 'form-select form-select-sm';
                control.appendChild(new Option('Seleccionar...', ''));
                (campo.opciones || []).forEach(function(opcion) {
                    control.appendChild(new Option(opcion, opcion));
                });
                control.appendChild(new Option('Otro (especificar)', '__manual__'));

                entradaManual = document.createElement('input');
                entradaManual.type = 'text';
                entradaManual.className = 'form-control form-control-sm mt-1';
                entradaManual.placeholder = 'Escriba otro resultado';
                entradaManual.setAttribute('aria-label', campo.nombre + ': otro resultado');
                entradaManual.hidden = true;
                control.addEventListener('change', function() {
                    entradaManual.hidden = control.value !== '__manual__';
                    if (!entradaManual.hidden) entradaManual.focus();
                });
            } else {
                control = document.createElement('input');
                control.type = campo.tipo === 'numerico' ? 'number' : 'text';
                if (campo.tipo === 'numerico') {
                    control.min = '0';
                    control.step = '1';
                    control.inputMode = 'numeric';
                    control.addEventListener('input', function() {
                        validarCampoNumerico(control);
                    });
                }
                control.className = 'form-control form-control-sm';
                control.placeholder = campo.placeholder || 'Escriba el resultado';
            }
            control.classList.add('resultado-campo');
            control.id = campo.id;
            if (entradaManual) entradaManual.classList.add('resultado-campo');
            if (campo.unidad) {
                var grupoEntrada = document.createElement('div');
                grupoEntrada.className = 'input-group input-group-sm';
                grupoEntrada.appendChild(control);
                var sufijo = document.createElement('span');
                sufijo.className = 'input-group-text';
                sufijo.textContent = campo.unidad;
                grupoEntrada.appendChild(sufijo);
                columna.appendChild(grupoEntrada);
            } else {
                columna.appendChild(control);
            }

            if (entradaManual) columna.appendChild(entradaManual);

            controles[campo.id] = { control: control, entradaManual: entradaManual };
        }


        // Referencia de valor esperado (si aplica)
        if (campo.refTexto) {
        var referencia = document.createElement('small');
           referencia.className = 'text-muted d-block mt-1';
            referencia.textContent = 'Ref: ' + campo.refTexto;
          columna.appendChild(referencia);
        }

        return columna;
    }

    function validarCampoNumerico(control) {
        var valor = control.value;
        var enteroValido = valor === '' ||
            (/^\d+$/.test(valor) && Number.isSafeInteger(Number(valor)));
        control.setCustomValidity(enteroValido ? '' : 'Ingrese un número entero mayor o igual a 0.');
        return enteroValido && control.checkValidity();
    }

    function validar() {
        var campos = getCamposParaTipo(tipoExamenActual);
        var entradas = campos.filter(function(campo) { return campo.tipo === 'numerico'; });
        for (var i = 0; i < entradas.length; i += 1) {
            var control = controles[entradas[i].id].control;
            if (!validarCampoNumerico(control)) {
                control.reportValidity();
                return false;
            }
        }
        return true;
    }

    function crearObservaciones(formulario) {
        var contenedor = document.createElement('div');
        contenedor.className = 'mt-3';

        var etiqueta = document.createElement('label');
        etiqueta.htmlFor = 'heces_observaciones';
        etiqueta.className = 'form-label fw-semibold';
        etiqueta.textContent = 'OBSERVACIONES';

        var observaciones = document.createElement('textarea');
        observaciones.id = 'heces_observaciones';
        observaciones.className = 'form-control';
        observaciones.rows = 3;
        observaciones.value = observacionesPorDefecto;

        contenedor.appendChild(etiqueta);
        contenedor.appendChild(observaciones);
        formulario.appendChild(contenedor);
    }

    function construir(tipoExamen) {
        tipoExamenActual = tipoExamen || 'examen_heces';
        var formulario = document.getElementById('formHeces');
        if (!formulario) return false;

        formulario.replaceChildren();
        controles = Object.create(null);
        var campos = getCamposParaTipo(tipoExamenActual);
        var grupos = [];
        campos.forEach(function(campo) {
            var nombreGrupo = campo.grupo || 'General';
            var grupo = grupos.find(function(item) { return item.nombre === nombreGrupo; });
            if (!grupo) {
                grupo = { nombre: nombreGrupo, items: [] };
                grupos.push(grupo);
            }
            grupo.items.push(campo);
        });

        var ordenGrupos = [
            'Datos Iniciales',
            'Examen Macroscópico',
            'Examen Microscópico',
        ];
        grupos.sort(function(a, b) {
            var indiceA = ordenGrupos.indexOf(a.nombre);
            var indiceB = ordenGrupos.indexOf(b.nombre);
            if (indiceA < 0) return indiceB < 0 ? 0 : 1;
            if (indiceB < 0) return -1;
            return indiceA - indiceB;
        });

        grupos.forEach(function(grupo) {
            var titulo = document.createElement('h6');
            titulo.className = 'fw-bold text-primary mt-3 mb-1';
            titulo.textContent = grupo.nombre;
            formulario.appendChild(titulo);

            var fila = document.createElement('div');
            fila.className = 'row g-2';
            grupo.items.forEach(function(campo) {
                fila.appendChild(crearCampo(campo));
            });
            formulario.appendChild(fila);
        });
        crearObservaciones(formulario);
        return true;
    }

    function cargar(datos) {
        var equivalencias = {
            'Líquida': 'Líquidas',
            'Blanda': 'Blandas',
            'Dura': 'Duras'
        };
        // Migración: datos antiguos guardaban la lista de parásitos directamente
        // en helmintos/protozoarios (texto o arreglo). Se migran a la nueva clave
        // *Parasitos y se marca Presente/Ausente automáticamente.
        ['helmintos', 'protozoarios'].forEach(function(id) {
            var valor = datos && datos[id];
            if (Array.isArray(valor)) {
                datos[id + 'Parasitos'] = valor;
                delete datos[id];
                datos[id] = 'Presente';
            } else if (typeof valor === 'string' && valor !== '' &&
                       valor !== 'Presente' && valor !== 'Ausente') {
                datos[id + 'Parasitos'] = [valor];
                delete datos[id];
                datos[id] = 'Presente';
            }
        });
        var campos = getCamposParaTipo(tipoExamenActual);
        campos.forEach(function(campo) {
            var estado = controles[campo.id];
            var valor = datos[campo.id] == null ? '' : String(datos[campo.id]);
            if (campo.tipo === 'lista') {
                var valores = Array.isArray(datos[campo.id])
                    ? datos[campo.id]
                    : (valor ? [valor] : []);
                estado.container.replaceChildren();
                if (valores.length) {
                    valores.forEach(function(v) { estado.agregarFila(String(v)); });
                } else {
                    estado.agregarFila('');
                }
                return;
            }
            if (campo.tipo === 'numerico') {
                valor = valor.replace(/\s*xcpo$/i, '').trim();
                if (!/^\d+$/.test(valor)) valor = '';
            }
            if (campo.id === 'consistencia' && equivalencias[valor]) {
                valor = equivalencias[valor];
            }
            if (estado.control.tagName === 'SELECT') {
                var existe = Array.prototype.some.call(estado.control.options, function(opcion) {
                    return opcion.value === valor && opcion.value !== '__manual__';
                });
                estado.control.value = existe || !valor ? valor : '__manual__';
                estado.entradaManual.value = existe ? '' : valor;
                estado.entradaManual.hidden = estado.control.value !== '__manual__';
            } else {
                estado.control.value = valor;
            }
        });
        var observaciones = document.getElementById('heces_observaciones');
        if (observaciones) {
            observaciones.value = datos.__observaciones == null || String(datos.__observaciones).trim() === ''
                ? observacionesPorDefecto
                : String(datos.__observaciones);
        }
    }
// Validación y obtención de resultados 
// de los campos del formulario
    function obtenerResultados(datosGuardados) {
        if (!validar()) return null;
        var datos = Object.assign({}, datosGuardados || {});
        camposObsoletos.forEach(function(id) { delete datos[id]; });
        var campos = getCamposParaTipo(tipoExamenActual);
        campos.forEach(function(campo) {
            var estado = controles[campo.id];
            if (campo.tipo === 'lista') {
                var valores = estado.getValues();
                if (valores.length) datos[campo.id] = valores;
                else delete datos[campo.id];
                return;
            }
            var valor = estado.control.tagName === 'SELECT' && estado.control.value === '__manual__'
                ? String(estado.entradaManual.value || '').trim()
                : String(estado.control.value || '').trim();
            if (campo.tipo === 'numerico' && valor) valor += ' ' + campo.unidad;
            if (valor !== '') datos[campo.id] = valor;
            else delete datos[campo.id];
        });
        var observaciones = document.getElementById('heces_observaciones');
        datos.__observaciones = observaciones ? String(observaciones.value || '').trim() : '';
        return datos;
    }

    window.HecesForm = {
        construir: construir,
        cargar: cargar,
        obtenerResultados: obtenerResultados,
        obtenerCampos: function(tipoExamen) {
            var campos = getCamposParaTipo(tipoExamen || tipoExamenActual);
            return campos.map(function(campo) {
                return Object.assign({}, campo, {
                    opciones: campo.opciones ? campo.opciones.slice() : undefined
                });
            });
        },
        validar: validar
    };
})();
