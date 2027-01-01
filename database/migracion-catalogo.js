'use strict';

/**
 * Migración automática del catálogo: lee los archivos .js de configuración
 * legacy (catálogo, parámetros y valores de referencia), los normaliza y los
 * puebla en SQLite resolviendo todas las claves foráneas.
 *
 * Diseño:
 *  - Los .js se evalúan en un contexto `node:vm` aislado y con `timeout`, de
 *    modo que el proceso principal nunca los carga ni ejecuta código del
 *    renderer.
 *  - Todas las escrituras ocurren dentro de una única transacción con
 *    `PRAGMA foreign_keys = ON`, prepared statements y UPSERT: el script es
 *    idempotente y se puede reejecutar en cada arranque.
 *  - Nunca se concatena texto en SQL: los valores viajan siempre como
 *    parámetros vinculados.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEsquemaCatalogo, absorberParametrosLegados } = require('./schema');

/** Archivos de configuración que alimentaban el catálogo en el renderer. */
const ARCHIVOS_FUENTE = [
    { archivo: 'public/js/catalogo-base.js', clave: 'catalogo' },
    { archivo: 'public/js/examenes-detallados.js', clave: 'examenesDetallados' },
    { archivo: 'public/js/referencias.js', clave: 'referencias' },
    { archivo: 'public/js/perfiles.js', clave: 'perfiles' }
];

/**
 * Orden de aparición en pantalla para las pruebas compuestas cuyo orden natural
 * de declaración no coincide con el que se muestra en el formulario.
 */
const ORDENES_RENDER = {
    hematologia_completa: [
        'globulos_blancos',
        'neutrofilos_num', 'linfocitos_num', 'eosinofilos_num', 'monocitos_num', 'basofilos_num',
        'neutrofilos_por', 'linfocitos_por', 'eosinofilos_por', 'monocitos_por', 'basofilos_por',
        'plaquetas', 'globulos_rojos', 'hemoglobina', 'hematocrito', 'vcm', 'hcm', 'chcm',
        'rdw_cv', 'vpm', 'pdw', 'plcr'
    ]
};

/** Categorías sintéticas para pruebas que no viven en un área del catálogo. */
const CATEGORIA_PERFILES = { id: 'perfiles', nombre: 'Perfiles', orden: 900 };

const TIPOS_DATO = {
    numerico: 'numerico',
    texto: 'texto',
    calculado: 'numerico',
    calculado_texto: 'texto',
    seleccion_unica: 'seleccion_unica',
    multiselect_cantidad: 'multiselect_cantidad',
    perfil: 'numerico',
    uroanalisis: 'numerico',
    heces: 'texto',
    hemocultivo: 'texto',
    cultivo_secreciones: 'texto',
    antibiograma: 'texto',
    secrecion_vaginal: 'seleccion_unica',
    tipo_sanguineo: 'texto',
    tipo_sanguineo_completo: 'texto'
};

const FORMULARIOS_POR_TIPO = {
    uroanalisis: 'uroanalisis',
    heces: 'heces',
    hemocultivo: 'hemocultivo',
    cultivo_secreciones: 'cultivo_secreciones',
    antibiograma: 'antibiograma'
};

// --------------------------------------------------------------------------
// 1. Lectura de los archivos .js de configuración
// --------------------------------------------------------------------------

/**
 * Evalúa un archivo de configuración del renderer dentro de un contexto aislado.
 * El timeout corta cualquier bucle infinito; el resultado es un objeto plano
 * con las claves que ese archivo publica en `window.App`.
 */
function evaluarArchivoConfiguracion(rutaAbsoluta) {
    const codigo = fs.readFileSync(rutaAbsoluta, 'utf8');
    const sandbox = { window: { App: {} }, console: console };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox, { name: 'catalogo-config:' + path.basename(rutaAbsoluta) });
    vm.runInContext(codigo, sandbox, { filename: rutaAbsoluta, timeout: 5000 });
    return sandbox.window.App;
}

/**
 * Lee y fusiona todos los archivos de configuración.
 * @param {string} raizProyecto carpeta raíz del proyecto
 */
function leerConfiguracionDesdeArchivos(raizProyecto) {
    const configuracion = {
        catalogo: [],
        examenesDetallados: {},
        referencias: {},
        perfiles: {}
    };

    ARCHIVOS_FUENTE.forEach(function(fuente) {
        const ruta = path.join(raizProyecto, fuente.archivo);
        if (!fs.existsSync(ruta)) {
            console.warn('  ! archivo de configuración no encontrado: ' + fuente.archivo);
            return;
        }
        const app = evaluarArchivoConfiguracion(ruta);
        Object.keys(app).forEach(function(clave) {
            const valor = app[clave];
            if (Array.isArray(valor)) {
                configuracion[clave] = (configuracion[clave] || []).concat(valor);
            } else if (valor && typeof valor === 'object') {
                configuracion[clave] = Object.assign(configuracion[clave] || {}, valor);
            }
        });
    });

    return configuracion;
}

// --------------------------------------------------------------------------
// 2. Normalización del dataset
// --------------------------------------------------------------------------

function aSlug(texto) {
    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'general';
}

function aNumero(valor) {
    if (valor === null || valor === undefined || valor === '') return null;
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
}

function aEntero(valor, porDefecto) {
    const n = Number(valor);
    return Number.isFinite(n) ? Math.trunc(n) : porDefecto;
}

function tipoDatoDe(tipo) {
    return TIPOS_DATO[tipo] || 'numerico';
}

function formularioDe(tipo) {
    return FORMULARIOS_POR_TIPO[tipo] || null;
}

/**
 * Convierte la configuración cruda en filas normalizadas listas para SQLite.
 * Es una función pura: no toca la base de datos.
 */
function normalizarConfiguracion(configuracion) {
    const categorias = new Map();
    const examenes = new Map();
    const parametros = [];
    const rangos = [];
    const opcionesExamen = [];
    const opcionesParametro = [];
    const perfiles = [];
    const perfilesExamenes = [];

    function registrarCategoria(nombre) {
        const limpio = String(nombre || 'General').trim() || 'General';
        const id = aSlug(limpio);
        if (!categorias.has(id)) {
            categorias.set(id, { id: id, nombre: limpio, orden: 0 });
        }
        return id;
    }

    function registrarExamen(examen) {
        const id = examen.id;
        if (!id) return null;
        if (!examenes.has(id)) {
            examenes.set(id, {
                id: id,
                categoria_id: registrarCategoria(examen.area),
                nombre: examen.nombre || id,
                unidad: examen.unidad || '',
                tipo: examen.tipo || 'numerico',
                tipo_formulario: examen.tipoFormulario || formularioDe(examen.tipo),
                grupo: examen.grupo || '',
                valor_defecto: examen.valorDefecto === undefined ? null : examen.valorDefecto,
                ref_min: aNumero(examen.refMin),
                ref_max: aNumero(examen.refMax),
                ref_texto: examen.refTexto || '',
                orden: examenes.size
            });
        }
        return examenes.get(id);
    }

    function registrarRangoBase(rango) {
        if (rango.ref_min === null && rango.ref_max === null && !rango.ref_texto) return;
        rangos.push({
            examen_id: rango.examen_id || null,
            parametro_examen_id: rango.parametro_examen_id || null,
            parametro_codigo: rango.parametro_codigo || null,
            sexo: 'ambos',
            categoria_edad: 'adulto',
            edad_min: null,
            edad_max: null,
            ref_min: rango.ref_min,
            ref_max: rango.ref_max,
            ref_texto: rango.ref_texto || '',
            orden: 0
        });
    }

    // --- 2.1 Catálogo base: una fila en `examenes` por prueba ---------------
    (configuracion.catalogo || []).forEach(function(item) {
        const fila = registrarExamen(item);
        if (!fila) return;
        registrarRangoBase({ examen_id: fila.id, ref_min: fila.ref_min, ref_max: fila.ref_max, ref_texto: fila.ref_texto });
        if (Array.isArray(item.opciones)) {
            item.opciones.forEach(function(valor, indice) {
                if (valor === null || valor === undefined || valor === '') return;
                opcionesExamen.push({ examen_id: fila.id, orden: indice, valor: String(valor) });
            });
        }
    });

    // --- 2.2 Pruebas compuestas: una fila en `parametros_examen` por ítem ----
    const examenesDetallados = configuracion.examenesDetallados || {};
    Object.keys(examenesDetallados).forEach(function(examenId) {
        const detalle = examenesDetallados[examenId];
        const items = (detalle && detalle.items) || [];
        if (items.length === 0) return;

        const filaExamen = registrarExamen({
            id: examenId,
            nombre: detalle.nombre || examenId,
            area: (items[0] && items[0].area) || CATEGORIA_PERFILES.nombre,
            tipo: 'perfil'
        });

        const ordenRender = ORDENES_RENDER[examenId];
        items.forEach(function(item, indice) {
            if (!item || !item.id) return;
            const fila = {
                codigo: item.id,
                examen_id: examenId,
                nombre: item.nombre || item.id,
                tipo_dato: tipoDatoDe(item.tipo),
                tipo_interfaz: item.tipo || 'numerico',
                unidad: item.unidad || '',
                grupo: item.grupo || 'General',
                valor_defecto: item.valorDefecto === undefined ? null : item.valorDefecto,
                ref_min: aNumero(item.refMin),
                ref_max: aNumero(item.refMax),
                ref_texto: item.refTexto || '',
                obligatorio: item.obligatorio ? 1 : 0,
                orden: indice,
                orden_render: ordenRender ? Math.max(0, ordenRender.indexOf(item.id)) : indice
            };
            parametros.push(fila);
            registrarRangoBase({
                parametro_examen_id: examenId,
                parametro_codigo: fila.codigo,
                ref_min: fila.ref_min,
                ref_max: fila.ref_max,
                ref_texto: fila.ref_texto
            });
            if (Array.isArray(item.opciones)) {
                item.opciones.forEach(function(valor, i) {
                    if (valor === null || valor === undefined || valor === '') return;
                    opcionesParametro.push({ examen_id: examenId, codigo: fila.codigo, orden: i, valor: String(valor) });
                });
            }
        });

        // Los parámetros NO se registran como pruebas del catálogo: no son
        // seleccionables de forma individual. El historial los resuelve a
        // través de la vista vw_parametros_catalogo.
    });

    // --- 2.3 Valores de referencia por sexo y franja etaria -----------------
    const referencias = configuracion.referencias || {};
    const categoriasEdad = ['adulto', 'pediatrico'];

    Object.keys(referencias.sexSpecific || {}).forEach(function(examenId) {
        const matriz = referencias.sexSpecific[examenId] || {};
        categoriasEdad.forEach(function(categoriaEdad) {
            const porSexo = matriz[categoriaEdad] || {};
            Object.keys(porSexo).forEach(function(sexo) {
                registrarExamen({ id: examenId, nombre: examenId, area: CATEGORIA_PERFILES.nombre });
                rangos.push({
                    examen_id: examenId,
                    parametro_id: null,
                    sexo: sexo,
                    categoria_edad: categoriaEdad,
                    edad_min: categoriaEdad === 'pediatrico' ? 0 : 18,
                    edad_max: categoriaEdad === 'pediatrico' ? 17 : null,
                    ref_min: aNumero(porSexo[sexo].refMin),
                    ref_max: aNumero(porSexo[sexo].refMax),
                    ref_texto: '',
                    orden: 1
                });
            });
        });
    });

    Object.keys(referencias.shared || {}).forEach(function(examenId) {
        const matriz = referencias.shared[examenId] || {};
        categoriasEdad.forEach(function(categoriaEdad) {
            const rango = matriz[categoriaEdad];
            if (!rango) return;
            registrarExamen({ id: examenId, nombre: examenId, area: CATEGORIA_PERFILES.nombre });
            rangos.push({
                examen_id: examenId,
                parametro_id: null,
                sexo: 'ambos',
                categoria_edad: categoriaEdad,
                edad_min: categoriaEdad === 'pediatrico' ? 0 : 18,
                edad_max: categoriaEdad === 'pediatrico' ? 17 : null,
                ref_min: aNumero(rango.refMin),
                ref_max: aNumero(rango.refMax),
                ref_texto: '',
                orden: 1
            });
        });
    });

    // --- 2.4 Perfiles -------------------------------------------------------
    const perfilesDef = configuracion.perfiles || {};
    Object.keys(perfilesDef).forEach(function(perfilId, indicePerfil) {
        const perfil = perfilesDef[perfilId];
        if (!perfil || !perfil.id) return;
        perfiles.push({
            id: perfil.id,
            nombre: perfil.nombre || perfil.id,
            area: perfil.area || CATEGORIA_PERFILES.nombre,
            orden: indicePerfil
        });
        (perfil.examenes || []).forEach(function(miembro, indice) {
            if (!miembro || !miembro.id) return;
            registrarExamen({
                id: miembro.id,
                nombre: miembro.nombre || miembro.id,
                area: miembro.area || CATEGORIA_PERFILES.nombre,
                unidad: miembro.unidad,
                tipo: miembro.tipo,
                refMin: miembro.refMin,
                refMax: miembro.refMax,
                refTexto: miembro.refTexto
            });
            perfilesExamenes.push({
                perfil_id: perfil.id,
                examen_id: miembro.id,
                orden: indice,
                grupo: miembro.grupo || '',
                calculado: miembro.calculado ? 1 : 0,
                formula: miembro.formula || ''
            });
        });
    });

    // --- 2.5 Orden estable de categorías ------------------------------------
    const listaCategorias = Array.from(categorias.values());
    listaCategorias.forEach(function(categoria, indice) {
        categoria.orden = indice;
    });
    if (!categorias.has(CATEGORIA_PERFILES.id)) {
        listaCategorias.push({
            id: CATEGORIA_PERFILES.id,
            nombre: CATEGORIA_PERFILES.nombre,
            orden: CATEGORIA_PERFILES.orden
        });
    } else {
        listaCategorias.forEach(function(categoria) {
            if (categoria.id === CATEGORIA_PERFILES.id) categoria.orden = CATEGORIA_PERFILES.orden;
        });
    }

    return {
        categorias: listaCategorias,
        examenes: Array.from(examenes.values()),
        parametros: parametros,
        rangos: rangos,
        opcionesExamen: opcionesExamen,
        opcionesParametro: opcionesParametro,
        perfiles: perfiles,
        perfilesExamenes: perfilesExamenes
    };
}

// --------------------------------------------------------------------------
// 3. Escritura en SQLite
// --------------------------------------------------------------------------

function prepararEscrituras(db) {
    return {
        categoria: db.prepare(`
            INSERT INTO categorias_examenes (id, nombre, orden)
            VALUES (@id, @nombre, @orden)
            ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, orden = excluded.orden
        `),
        examen: db.prepare(`
            INSERT INTO examenes (id, categoria_id, nombre, unidad, tipo, tipo_formulario, grupo,
                                  valor_defecto, ref_min, ref_max, ref_texto, orden)
            VALUES (@id, @categoria_id, @nombre, @unidad, @tipo, @tipo_formulario, @grupo,
                    @valor_defecto, @ref_min, @ref_max, @ref_texto, @orden)
            ON CONFLICT(id) DO UPDATE SET
                categoria_id    = excluded.categoria_id,
                nombre          = excluded.nombre,
                unidad          = excluded.unidad,
                tipo            = excluded.tipo,
                tipo_formulario = excluded.tipo_formulario,
                grupo           = excluded.grupo,
                valor_defecto   = excluded.valor_defecto,
                ref_min         = excluded.ref_min,
                ref_max         = excluded.ref_max,
                ref_texto       = excluded.ref_texto,
                orden           = excluded.orden
            WHERE examenes.origen <> 'usuario'
        `),
        parametro: db.prepare(`
            INSERT INTO parametros_examen (examen_id, codigo, nombre, tipo_dato, tipo_interfaz, unidad, grupo,
                                           valor_defecto, ref_min, ref_max, ref_texto,
                                           obligatorio, orden, orden_render)
            VALUES (@examen_id, @codigo, @nombre, @tipo_dato, @tipo_interfaz, @unidad, @grupo,
                    @valor_defecto, @ref_min, @ref_max, @ref_texto,
                    @obligatorio, @orden, @orden_render)
            ON CONFLICT(examen_id, codigo) DO UPDATE SET
                nombre        = excluded.nombre,
                tipo_dato     = excluded.tipo_dato,
                tipo_interfaz = excluded.tipo_interfaz,
                unidad        = excluded.unidad,
                grupo         = excluded.grupo,
                valor_defecto = excluded.valor_defecto,
                ref_min       = excluded.ref_min,
                ref_max       = excluded.ref_max,
                ref_texto     = excluded.ref_texto,
                obligatorio   = excluded.obligatorio,
                orden         = excluded.orden,
                orden_render  = excluded.orden_render
        `),
        buscarParametro: db.prepare('SELECT id FROM parametros_examen WHERE examen_id = ? AND codigo = ?'),
        borrarParametrosDe: db.prepare('DELETE FROM parametros_examen WHERE examen_id = ?'),
        borrarOpcionesDe: db.prepare('DELETE FROM opciones_examen'),
        borrarRangos: db.prepare('DELETE FROM rangos_referencia'),
        rango: db.prepare(`
            INSERT INTO rangos_referencia (examen_id, parametro_id, sexo, categoria_edad,
                                           edad_min, edad_max, ref_min, ref_max, ref_texto, orden)
            VALUES (@examen_id, @parametro_id, @sexo, @categoria_edad,
                    @edad_min, @edad_max, @ref_min, @ref_max, @ref_texto, @orden)
        `),
        opcionExamen: db.prepare(`
            INSERT INTO opciones_examen (examen_id, orden, valor)
            VALUES (@examen_id, @orden, @valor)
            ON CONFLICT(examen_id, orden) DO UPDATE SET valor = excluded.valor
        `),
        opcionParametro: db.prepare(`
            INSERT INTO opciones_parametro (parametro_id, orden, valor)
            VALUES (@parametro_id, @orden, @valor)
            ON CONFLICT(parametro_id, orden) DO UPDATE SET valor = excluded.valor
        `),
        perfil: db.prepare(`
            INSERT INTO perfiles (id, nombre, area, orden)
            VALUES (@id, @nombre, @area, @orden)
            ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, area = excluded.area, orden = excluded.orden
        `),
        perfilExamen: db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo, calculado, formula)
            VALUES (@perfil_id, @examen_id, @orden, @grupo, @calculado, @formula)
            ON CONFLICT(perfil_id, examen_id) DO UPDATE SET
                orden = excluded.orden,
                grupo = excluded.grupo,
                calculado = excluded.calculado,
                formula = excluded.formula
        `),
        borrarPerfiles: db.prepare('DELETE FROM perfiles_examenes'),
        borrarPerfil: db.prepare('DELETE FROM perfiles')
    };
}

/**
 * Vuelca el dataset normalizado. Los parámetros, sus opciones y sus rangos se
 * reemplazan por examen completo (borrado + inserción) para que quitar un ítem
 * de un .js también se propague a la base de datos.
 */
function volcarDataset(db, dataset) {
    const stmts = prepararEscrituras(db);

    const volcar = db.transaction(function() {
        dataset.categorias.forEach(function(fila) { stmts.categoria.run(fila); });
        dataset.examenes.forEach(function(fila) { stmts.examen.run(fila); });

        // Rangos y opciones se reconstruyen desde cero: el dataset los describe
        // por completo y así la migración es idempotente.
        stmts.borrarRangos.run();
        stmts.borrarOpcionesDe.run();

        const examenesConParametros = new Set();
        const idsParametros = new Map();
        dataset.parametros.forEach(function(fila) {
            if (!examenesConParametros.has(fila.examen_id)) {
                examenesConParametros.add(fila.examen_id);
                stmts.borrarParametrosDe.run(fila.examen_id);
                idsParametros.delete(fila.examen_id);
            }
            stmts.parametro.run(fila);
            const guardado = stmts.buscarParametro.get(fila.examen_id, fila.codigo);
            if (!idsParametros.has(fila.examen_id)) idsParametros.set(fila.examen_id, new Map());
            idsParametros.get(fila.examen_id).set(fila.codigo, guardado.id);
        });

        dataset.opcionesParametro.forEach(function(fila) {
            const mapa = idsParametros.get(fila.examen_id);
            const parametroId = mapa ? mapa.get(fila.codigo) : null;
            if (parametroId) {
                stmts.opcionParametro.run({ parametro_id: parametroId, orden: fila.orden, valor: fila.valor });
            }
        });

        dataset.rangos.forEach(function(fila) {
            let parametroId = null;
            if (fila.parametro_codigo) {
                const mapa = idsParametros.get(fila.parametro_examen_id);
                parametroId = mapa ? mapa.get(fila.parametro_codigo) : null;
                if (!parametroId) return;
            }
            stmts.rango.run({
                examen_id: fila.examen_id,
                parametro_id: parametroId,
                sexo: fila.sexo,
                categoria_edad: fila.categoria_edad,
                edad_min: fila.edad_min,
                edad_max: fila.edad_max,
                ref_min: fila.ref_min,
                ref_max: fila.ref_max,
                ref_texto: fila.ref_texto,
                orden: fila.orden
            });
        });

        dataset.opcionesExamen.forEach(function(fila) { stmts.opcionExamen.run(fila); });

        stmts.borrarPerfiles.run();
        dataset.perfiles.forEach(function(fila) { stmts.perfil.run(fila); });
        dataset.perfilesExamenes.forEach(function(fila) { stmts.perfilExamen.run(fila); });
    });

    volcar();
}

/**
 * Migra el catálogo completo desde los archivos .js de configuración.
 * @returns {{categorias:number, examenes:number, parametros:number, rangos:number, perfiles:number, legacyAbsorbidos:number}}
 */
function migrarCatalogoDesdeArchivos(db, raizProyecto, opciones) {
    const config = opciones && opciones.silencioso;
    if (!config) {
        console.log('📖 Leyendo configuración desde los archivos .js…');
    }

    crearEsquemaCatalogo(db);

    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    volcarDataset(db, dataset);
    const legacyAbsorbidos = absorberParametrosLegados(db);

    const resumen = {
        categorias: dataset.categorias.length,
        examenes: dataset.examenes.length,
        parametros: dataset.parametros.length,
        rangos: dataset.rangos.length,
        perfiles: dataset.perfiles.length,
        legacyAbsorbidos: legacyAbsorbidos
    };

    if (!config) {
        console.log('✅ Catálogo migrado a SQLite:', resumen);
    }
    return resumen;
}

/**
 * Siembra el catálogo solo cuando la tabla está vacía. Se invoca en cada
 * arranque para que una base nueva quede poblada sin pasos manuales.
 */
function asegurarCatalogoPoblado(db, raizProyecto) {
    crearEsquemaCatalogo(db);
    const fila = db.prepare('SELECT COUNT(*) AS total FROM examenes').get();
    if (fila && fila.total > 0) return null;
    return migrarCatalogoDesdeArchivos(db, raizProyecto, { silencioso: true });
}

function asegurarPerfilPreoperatorio(db, raizProyecto) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    const perfil = dataset.perfiles.find(function(item) { return item.id === 'perfil_preoperatorio'; });
    if (!perfil) throw new Error('No se encontró la definición de Perfil Preoperatorio.');

    const miembros = dataset.perfilesExamenes
        .filter(function(item) { return item.perfil_id === perfil.id; })
        .sort(function(a, b) { return a.orden - b.orden; });
    const esperado = [
        'hematologia_completa',
        'uroanalisis',
        'tiempo_tromboplastina',
        'tipo_sanguineo_completo',
        'tiempo_protrombina',
        'creatinina',
        'glicemia_basal',
        'urea',
        'hbsag',
        'hiv',
        'vdrl'
    ];
    if (JSON.stringify(miembros.map(function(item) { return item.examen_id; })) !== JSON.stringify(esperado)) {
        throw new Error('La definición de Perfil Preoperatorio no contiene los exámenes requeridos.');
    }

    const sincronizar = db.transaction(function() {
        db.prepare(`
            INSERT INTO perfiles (id, nombre, area, orden)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                nombre = excluded.nombre,
                area = excluded.area,
                orden = excluded.orden
        `).run(perfil.id, perfil.nombre, perfil.area, perfil.orden);

        const existeExamen = db.prepare('SELECT 1 AS existe FROM examenes WHERE id = ?');
        const actualizarReferenciaVacia = db.prepare(`
            UPDATE examenes
            SET ref_texto = ?
            WHERE id = ? AND TRIM(ref_texto) = ''
        `);
        const insertarMiembro = db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo)
            VALUES (?, ?, ?, ?)
        `);
        db.prepare('DELETE FROM perfiles_examenes WHERE perfil_id = ?').run(perfil.id);
        miembros.forEach(function(miembro) {
            if (!existeExamen.get(miembro.examen_id)) {
                throw new Error('No existe el examen requerido por Perfil Preoperatorio: ' + miembro.examen_id);
            }
            insertarMiembro.run(miembro.perfil_id, miembro.examen_id, miembro.orden, miembro.grupo);
        });
        [
            ['hbsag', 'No reactivo'],
            ['hiv', 'No reactivo'],
            ['vdrl', 'No reactivo']
        ].forEach(function(referencia) {
            actualizarReferenciaVacia.run(referencia[1], referencia[0]);
        });
    });
    sincronizar();
    return miembros.length;
}

function asegurarPerfilHepatico(db, raizProyecto) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    const perfil = dataset.perfiles.find(function(item) { return item.id === 'perfil_hepatico'; });
    if (!perfil) throw new Error('No se encontró la definición de Perfil Hepático.');

    const miembros = dataset.perfilesExamenes
        .filter(function(item) { return item.perfil_id === perfil.id; })
        .sort(function(a, b) { return a.orden - b.orden; });
    const esperado = [
        'ggt',
        'proteinas_totales_albumina',
        'bilirrubina_total_fraccionada',
        'fosfatasa_alcalina',
        'tgo',
        'hematologia_completa',
        'tgp',
        'tiempo_protrombina',
        'trigliceridos',
        'ldh'
    ];
    if (JSON.stringify(miembros.map(function(item) { return item.examen_id; })) !== JSON.stringify(esperado)) {
        throw new Error('La definición de Perfil Hepático no contiene los exámenes requeridos.');
    }

    const sincronizar = db.transaction(function() {
        db.prepare(`
            INSERT INTO perfiles (id, nombre, area, orden)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                nombre = excluded.nombre,
                area = excluded.area,
                orden = excluded.orden
        `).run(perfil.id, perfil.nombre, perfil.area, perfil.orden);

        const existeExamen = db.prepare('SELECT 1 AS existe FROM examenes WHERE id = ?');
        const actualizarNombreExamen = db.prepare(`
            UPDATE examenes
            SET nombre = ?
            WHERE id = ? AND origen <> 'usuario'
        `);
        const insertarMiembro = db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo)
            VALUES (?, ?, ?, ?)
        `);
        db.prepare('DELETE FROM perfiles_examenes WHERE perfil_id = ?').run(perfil.id);
        miembros.forEach(function(miembro) {
            if (!existeExamen.get(miembro.examen_id)) {
                throw new Error('No existe el examen requerido por Perfil Hepático: ' + miembro.examen_id);
            }
            const examen = dataset.examenes.find(function(item) { return item.id === miembro.examen_id; });
            if (!examen) {
                throw new Error('No se encontró la definición de catálogo para el examen: ' + miembro.examen_id);
            }
            actualizarNombreExamen.run(examen.nombre, miembro.examen_id);
            insertarMiembro.run(miembro.perfil_id, miembro.examen_id, miembro.orden, miembro.grupo);
        });
    });
    sincronizar();
    return miembros.length;
}

function asegurarPerfilPrenatal(db, raizProyecto) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    const perfil = dataset.perfiles.find(function(item) { return item.id === 'perfil_prenatal'; });
    if (!perfil) throw new Error('No se encontró la definición de Perfil Prenatal.');

    const miembros = dataset.perfilesExamenes
        .filter(function(item) { return item.perfil_id === perfil.id; })
        .sort(function(a, b) { return a.orden - b.orden; });
    const esperado = [
        'hematologia_completa',
        'tipo_sanguineo_completo',
        'glicemia_basal',
        'vdrl',
        'examen_orina',
        'toxoplasmosis_igm_igg',
        'hiv',
        'creatinina',
        'urea',
        'hbsag'
    ];
    if (JSON.stringify(miembros.map(function(item) { return item.examen_id; })) !== JSON.stringify(esperado)) {
        throw new Error('La definición de Perfil Prenatal no contiene los exámenes requeridos.');
    }

    const sincronizar = db.transaction(function() {
        db.prepare(`
            INSERT INTO perfiles (id, nombre, area, orden)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                nombre = excluded.nombre,
                area = excluded.area,
                orden = excluded.orden
        `).run(perfil.id, perfil.nombre, perfil.area, perfil.orden);

        const existeExamen = db.prepare('SELECT 1 AS existe FROM examenes WHERE id = ?');
        const actualizarNombreExamen = db.prepare(`
            UPDATE examenes
            SET nombre = ?
            WHERE id = ? AND origen <> 'usuario'
        `);
        const insertarMiembro = db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo)
            VALUES (?, ?, ?, ?)
        `);
        db.prepare('DELETE FROM perfiles_examenes WHERE perfil_id = ?').run(perfil.id);
        miembros.forEach(function(miembro) {
            if (!existeExamen.get(miembro.examen_id)) {
                throw new Error('No existe el examen requerido por Perfil Prenatal: ' + miembro.examen_id);
            }
            const examen = dataset.examenes.find(function(item) { return item.id === miembro.examen_id; });
            if (!examen) {
                throw new Error('No se encontró la definición de catálogo para el examen: ' + miembro.examen_id);
            }
            actualizarNombreExamen.run(examen.nombre, miembro.examen_id);
            insertarMiembro.run(miembro.perfil_id, miembro.examen_id, miembro.orden, miembro.grupo);
        });
    });
    sincronizar();
    return miembros.length;
}

function asegurarPerfilPediatrico(db, raizProyecto) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    const perfil = dataset.perfiles.find(function(item) { return item.id === 'perfil_pediatrico'; });
    if (!perfil) throw new Error('No se encontró la definición de Perfil Pediátrico.');

    const miembros = dataset.perfilesExamenes
        .filter(function(item) { return item.perfil_id === perfil.id; })
        .sort(function(a, b) { return a.orden - b.orden; });
    const esperado = [
        'hematologia_completa',
        'creatinina',
        'glicemia_basal',
        'tipo_sanguineo_completo',
        'asto',
        'examen_heces',
        'examen_orina',
        'urea'
    ];
    if (JSON.stringify(miembros.map(function(item) { return item.examen_id; })) !== JSON.stringify(esperado)) {
        throw new Error('La definición de Perfil Pediátrico no contiene los exámenes requeridos.');
    }

    const sincronizar = db.transaction(function() {
        db.prepare(`
            INSERT INTO perfiles (id, nombre, area, orden)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                nombre = excluded.nombre,
                area = excluded.area,
                orden = excluded.orden
        `).run(perfil.id, perfil.nombre, perfil.area, perfil.orden);

        const existeExamen = db.prepare('SELECT 1 AS existe FROM examenes WHERE id = ?');
        const actualizarNombreExamen = db.prepare(`
            UPDATE examenes
            SET nombre = ?
            WHERE id = ? AND origen <> 'usuario'
        `);
        const insertarMiembro = db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo)
            VALUES (?, ?, ?, ?)
        `);
        db.prepare('DELETE FROM perfiles_examenes WHERE perfil_id = ?').run(perfil.id);
        miembros.forEach(function(miembro) {
            if (!existeExamen.get(miembro.examen_id)) {
                throw new Error('No existe el examen requerido por Perfil Pediátrico: ' + miembro.examen_id);
            }
            const examen = dataset.examenes.find(function(item) { return item.id === miembro.examen_id; });
            if (!examen) {
                throw new Error('No se encontró la definición de catálogo para el examen: ' + miembro.examen_id);
            }
            actualizarNombreExamen.run(examen.nombre, miembro.examen_id);
            insertarMiembro.run(miembro.perfil_id, miembro.examen_id, miembro.orden, miembro.grupo);
        });
    });
    sincronizar();
    return miembros.length;
}

function asegurarPerfilReumatoide(db, raizProyecto) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    const perfil = dataset.perfiles.find(function(item) { return item.id === 'perfil_reumatoide'; });
    if (!perfil) throw new Error('No se encontró la definición de Perfil Reumatoide.');

    const miembros = dataset.perfilesExamenes
        .filter(function(item) { return item.perfil_id === perfil.id; })
        .sort(function(a, b) { return a.orden - b.orden; });
    const esperado = [
        'hematologia_completa',
        'factor_reumatoide',
        'vsg',
        'vdrl',
        'proteina_c_reactiva',
        'asto',
        'acido_urico'
    ];
    if (JSON.stringify(miembros.map(function(item) { return item.examen_id; })) !== JSON.stringify(esperado)) {
        throw new Error('La definición de Perfil Reumatoide no contiene los exámenes requeridos.');
    }

    const sincronizar = db.transaction(function() {
        db.prepare(`
            INSERT INTO perfiles (id, nombre, area, orden)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                nombre = excluded.nombre,
                area = excluded.area,
                orden = excluded.orden
        `).run(perfil.id, perfil.nombre, perfil.area, perfil.orden);

        const existeExamen = db.prepare('SELECT 1 AS existe FROM examenes WHERE id = ?');
        const insertarMiembro = db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo)
            VALUES (?, ?, ?, ?)
        `);
        db.prepare('DELETE FROM perfiles_examenes WHERE perfil_id = ?').run(perfil.id);
        miembros.forEach(function(miembro) {
            if (!existeExamen.get(miembro.examen_id)) {
                throw new Error('No existe el examen requerido por Perfil Reumatoide: ' + miembro.examen_id);
            }
            insertarMiembro.run(miembro.perfil_id, miembro.examen_id, miembro.orden, miembro.grupo);
        });
    });
    sincronizar();
    return miembros.length;
}

function asegurarPerfilVeinte(db, raizProyecto) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    const perfil = dataset.perfiles.find(function(item) { return item.id === 'perfil_veinte'; });
    if (!perfil) throw new Error('No se encontró la definición de Perfil Veinte.');

    const miembros = dataset.perfilesExamenes
        .filter(function(item) { return item.perfil_id === perfil.id; })
        .sort(function(a, b) { return a.orden - b.orden; });
    const esperado = [
        'hematologia_completa',
        'quimica_sanguinea_perfil_veinte',
        'examen_orina',
        'examen_heces'
    ];
    if (JSON.stringify(miembros.map(function(item) { return item.examen_id; })) !== JSON.stringify(esperado)) {
        throw new Error('La definición de Perfil Veinte no contiene los exámenes requeridos.');
    }

    const sincronizar = db.transaction(function() {
        db.prepare(`
            INSERT INTO perfiles (id, nombre, area, orden)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                nombre = excluded.nombre,
                area = excluded.area,
                orden = excluded.orden
        `).run(perfil.id, perfil.nombre, perfil.area, perfil.orden);

        const existeExamen = db.prepare('SELECT 1 AS existe FROM examenes WHERE id = ?');
        const actualizarNombreExamen = db.prepare(`
            UPDATE examenes
            SET nombre = ?
            WHERE id = ? AND origen <> 'usuario'
        `);
        const insertarMiembro = db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo)
            VALUES (?, ?, ?, ?)
        `);
        db.prepare('DELETE FROM perfiles_examenes WHERE perfil_id = ?').run(perfil.id);
        miembros.forEach(function(miembro) {
            if (!existeExamen.get(miembro.examen_id)) {
                throw new Error('No existe el examen requerido por Perfil Veinte: ' + miembro.examen_id);
            }
            const examen = dataset.examenes.find(function(item) { return item.id === miembro.examen_id; });
            if (!examen) {
                throw new Error('No se encontró la definición de catálogo para el examen: ' + miembro.examen_id);
            }
            actualizarNombreExamen.run(examen.nombre, miembro.examen_id);
            insertarMiembro.run(miembro.perfil_id, miembro.examen_id, miembro.orden, miembro.grupo);
        });
    });
    sincronizar();
    return miembros.length;
}

function asegurarPerfilFebril(db, raizProyecto) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    const perfil = dataset.perfiles.find(function(item) { return item.id === 'perfil_febril'; });
    if (!perfil) throw new Error('No se encontró la definición de Perfil Febril.');

    const miembros = dataset.perfilesExamenes
        .filter(function(item) { return item.perfil_id === perfil.id; })
        .sort(function(a, b) { return a.orden - b.orden; });
    const esperado = [
        'hematologia_completa',
        'mono_test',
        'antigenos_febriles',
        'vsg',
        'asto',
        'examen_orina',
        'proteina_c_reactiva'
    ];
    if (JSON.stringify(miembros.map(function(item) { return item.examen_id; })) !== JSON.stringify(esperado)) {
        throw new Error('La definición de Perfil Febril no contiene los exámenes requeridos.');
    }

    const examenMonoTest = dataset.examenes.find(function(item) { return item.id === 'mono_test'; });
    const categoriaMonoTest = examenMonoTest && dataset.categorias.find(function(item) {
        return item.id === examenMonoTest.categoria_id;
    });
    if (!examenMonoTest || examenMonoTest.tipo !== 'seleccion_unica' || !categoriaMonoTest) {
        throw new Error('La definición de Mono Test en el catálogo no es válida.');
    }
    const opcionesMonoTest = dataset.opcionesExamen.filter(function(opcion) {
        return opcion.examen_id === 'mono_test';
    });
    if (opcionesMonoTest.length !== 2 ||
        opcionesMonoTest[0].valor !== 'Positivo' ||
        opcionesMonoTest[1].valor !== 'Negativo') {
        throw new Error('Mono Test debe ofrecer exactamente Positivo/Negativo.');
    }

    const sincronizar = db.transaction(function() {
        const categoriaExistente = db.prepare(
            'SELECT id FROM categorias_examenes WHERE nombre = ? COLLATE NOCASE'
        ).get(categoriaMonoTest.nombre);
        const categoriaId = categoriaExistente ? categoriaExistente.id : categoriaMonoTest.id;
        db.prepare(`
            INSERT INTO categorias_examenes (id, nombre, orden)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, orden = excluded.orden
        `).run(categoriaId, categoriaMonoTest.nombre, categoriaMonoTest.orden);

        db.prepare(`
            INSERT INTO examenes
                (id, categoria_id, nombre, unidad, tipo, tipo_formulario, grupo,
                 valor_defecto, ref_min, ref_max, ref_texto, orden)
            VALUES
                (@id, @categoria_id, @nombre, @unidad, @tipo, @tipo_formulario, @grupo,
                 @valor_defecto, @ref_min, @ref_max, @ref_texto, @orden)
            ON CONFLICT(id) DO UPDATE SET
                categoria_id = excluded.categoria_id,
                nombre = excluded.nombre,
                unidad = excluded.unidad,
                tipo = excluded.tipo,
                tipo_formulario = excluded.tipo_formulario,
                grupo = excluded.grupo,
                valor_defecto = excluded.valor_defecto,
                ref_min = excluded.ref_min,
                ref_max = excluded.ref_max,
                ref_texto = excluded.ref_texto,
                orden = excluded.orden
            WHERE examenes.origen <> 'usuario'
        `).run(Object.assign({}, examenMonoTest, { categoria_id: categoriaId }));

        db.prepare('DELETE FROM opciones_examen WHERE examen_id = ?').run('mono_test');
        opcionesMonoTest.forEach(function(opcion) {
            db.prepare(`
                INSERT INTO opciones_examen (examen_id, orden, valor)
                VALUES (?, ?, ?)
            `).run(opcion.examen_id, opcion.orden, opcion.valor);
        });

        db.prepare(`
            INSERT INTO perfiles (id, nombre, area, orden)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                nombre = excluded.nombre,
                area = excluded.area,
                orden = excluded.orden
        `).run(perfil.id, perfil.nombre, perfil.area, perfil.orden);

        const existeExamen = db.prepare('SELECT 1 AS existe FROM examenes WHERE id = ?');
        const insertarMiembro = db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo)
            VALUES (?, ?, ?, ?)
        `);
        db.prepare('DELETE FROM perfiles_examenes WHERE perfil_id = ?').run(perfil.id);
        miembros.forEach(function(miembro) {
            if (!existeExamen.get(miembro.examen_id)) {
                throw new Error('No existe el examen requerido por Perfil Febril: ' + miembro.examen_id);
            }
            insertarMiembro.run(miembro.perfil_id, miembro.examen_id, miembro.orden, miembro.grupo);
        });
    });
    sincronizar();
    return miembros.length;
}

function asegurarCatalogoCompuesto(db, raizProyecto, opciones) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const dataset = normalizarConfiguracion(configuracion);
    const idsExamenes = new Set(opciones.idsExamenes);
    const examenes = dataset.examenes.filter(function(examen) { return idsExamenes.has(examen.id); });
    const parametros = dataset.parametros.filter(function(parametro) {
        return parametro.examen_id === opciones.examenCompuestoId;
    });
    if (examenes.length !== idsExamenes.size || parametros.length !== opciones.cantidadParametros) {
        throw new Error('La configuración de ' + opciones.nombre + ' está incompleta.');
    }

    const categoria = dataset.categorias.find(function(item) {
        return item.nombre === 'Química Sanguínea';
    });
    if (!categoria) throw new Error('No se encontró la categoría Química Sanguínea.');

    const sincronizar = db.transaction(function() {
        const categoriaExistente = db.prepare(
            'SELECT id FROM categorias_examenes WHERE nombre = ? COLLATE NOCASE'
        ).get(categoria.nombre);
        const categoriaId = categoriaExistente ? categoriaExistente.id : categoria.id;
        db.prepare(`
            INSERT INTO categorias_examenes (id, nombre, orden)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, orden = excluded.orden
        `).run(categoriaId, categoria.nombre, categoria.orden);

        const guardarExamen = db.prepare(`
            INSERT INTO examenes
                (id, categoria_id, nombre, unidad, tipo, tipo_formulario, grupo,
                 valor_defecto, ref_min, ref_max, ref_texto, orden)
            VALUES
                (@id, @categoria_id, @nombre, @unidad, @tipo, @tipo_formulario, @grupo,
                 @valor_defecto, @ref_min, @ref_max, @ref_texto, @orden)
            ON CONFLICT(id) DO UPDATE SET
                categoria_id = excluded.categoria_id,
                nombre = excluded.nombre,
                unidad = excluded.unidad,
                tipo = excluded.tipo,
                tipo_formulario = excluded.tipo_formulario,
                grupo = excluded.grupo,
                valor_defecto = excluded.valor_defecto,
                ref_min = excluded.ref_min,
                ref_max = excluded.ref_max,
                ref_texto = excluded.ref_texto,
                orden = excluded.orden
            WHERE examenes.origen <> 'usuario'
        `);
        examenes.forEach(function(examen) {
            guardarExamen.run(Object.assign({}, examen, { categoria_id: categoriaId }));
        });

        const guardarParametro = db.prepare(`
            INSERT INTO parametros_examen
                (examen_id, codigo, nombre, tipo_dato, tipo_interfaz, unidad, grupo,
                 valor_defecto, ref_min, ref_max, ref_texto, obligatorio, orden, orden_render)
            VALUES
                (@examen_id, @codigo, @nombre, @tipo_dato, @tipo_interfaz, @unidad, @grupo,
                 @valor_defecto, @ref_min, @ref_max, @ref_texto, @obligatorio, @orden, @orden_render)
            ON CONFLICT(examen_id, codigo) DO UPDATE SET
                nombre = excluded.nombre,
                tipo_dato = excluded.tipo_dato,
                tipo_interfaz = excluded.tipo_interfaz,
                unidad = excluded.unidad,
                grupo = excluded.grupo,
                valor_defecto = excluded.valor_defecto,
                ref_min = excluded.ref_min,
                ref_max = excluded.ref_max,
                ref_texto = excluded.ref_texto,
                obligatorio = excluded.obligatorio,
                orden = excluded.orden,
                orden_render = excluded.orden_render
        `);
        parametros.forEach(function(parametro) { guardarParametro.run(parametro); });
    });
    sincronizar();
}

function asegurarCatalogoProteinas(db, raizProyecto) {
    asegurarCatalogoCompuesto(db, raizProyecto, {
        idsExamenes: ['proteinas_totales', 'albumina', 'proteinas_totales_fraccionadas'],
        examenCompuestoId: 'proteinas_totales_fraccionadas',
        cantidadParametros: 4,
        nombre: 'proteínas'
    });
    asegurarCatalogoCompuesto(db, raizProyecto, {
        idsExamenes: ['proteinas_totales_albumina'],
        examenCompuestoId: 'proteinas_totales_albumina',
        cantidadParametros: 4,
        nombre: 'proteínas totales y albúmina'
    });
}

function asegurarCatalogoBioquimicaPreoperatoria(db, raizProyecto) {
    asegurarCatalogoCompuesto(db, raizProyecto, {
        idsExamenes: ['bioquimica_preoperatoria'],
        examenCompuestoId: 'bioquimica_preoperatoria',
        cantidadParametros: 5,
        nombre: 'bioquímica y coagulación preoperatoria'
    });
}

function asegurarCatalogoBilirrubinas(db, raizProyecto) {
    asegurarCatalogoCompuesto(db, raizProyecto, {
        idsExamenes: ['bilirrubina_total', 'bilirrubina_directa', 'bilirrubina_total_fraccionada'],
        examenCompuestoId: 'bilirrubina_total_fraccionada',
        cantidadParametros: 3,
        nombre: 'bilirrubinas'
    });
}

function asegurarCatalogoPSA(db, raizProyecto) {
    asegurarCatalogoCompuesto(db, raizProyecto, {
        idsExamenes: ['psa_total', 'psa_libre', 'psa_total_fraccionada'],
        examenCompuestoId: 'psa_total_fraccionada',
        cantidadParametros: 3,
        nombre: 'PSA'
    });
}

function asegurarCatalogoToxoplasmosis(db, raizProyecto) {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(raizProyecto));
    const examen = dataset.examenes.find(function(item) { return item.id === 'toxoplasmosis_igm_igg'; });
    const parametros = dataset.parametros.filter(function(item) {
        return item.examen_id === 'toxoplasmosis_igm_igg';
    });
    if (!examen || parametros.length !== 2 || parametros.some(function(item) {
        return item.tipo_interfaz !== 'numerico' || !item.obligatorio;
    })) {
        throw new Error('La configuración del panel Toxoplasmosis IgG/IgM está incompleta.');
    }

    const categoria = dataset.categorias.find(function(item) { return item.id === examen.categoria_id; });
    if (!categoria) throw new Error('No se encontró la categoría del panel Toxoplasmosis IgG/IgM.');

    const sincronizar = db.transaction(function() {
        const categoriaExistente = db.prepare(
            'SELECT id FROM categorias_examenes WHERE nombre = ? COLLATE NOCASE'
        ).get(categoria.nombre);
        const categoriaId = categoriaExistente ? categoriaExistente.id : categoria.id;
        db.prepare(`
            INSERT INTO categorias_examenes (id, nombre, orden)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, orden = excluded.orden
        `).run(categoriaId, categoria.nombre, categoria.orden);

        db.prepare(`
            INSERT INTO examenes
                (id, categoria_id, nombre, unidad, tipo, tipo_formulario, grupo,
                 valor_defecto, ref_min, ref_max, ref_texto, orden)
            VALUES
                (@id, @categoria_id, @nombre, @unidad, @tipo, @tipo_formulario, @grupo,
                 @valor_defecto, @ref_min, @ref_max, @ref_texto, @orden)
            ON CONFLICT(id) DO UPDATE SET
                categoria_id = excluded.categoria_id,
                nombre = excluded.nombre,
                unidad = excluded.unidad,
                tipo = excluded.tipo,
                tipo_formulario = excluded.tipo_formulario,
                grupo = excluded.grupo,
                valor_defecto = excluded.valor_defecto,
                ref_min = excluded.ref_min,
                ref_max = excluded.ref_max,
                ref_texto = excluded.ref_texto,
                orden = excluded.orden
            WHERE examenes.origen <> 'usuario'
        `).run(Object.assign({}, examen, { categoria_id: categoriaId }));

        db.prepare('DELETE FROM parametros_examen WHERE examen_id = ?').run(examen.id);
        const guardarParametro = db.prepare(`
            INSERT INTO parametros_examen
                (examen_id, codigo, nombre, tipo_dato, tipo_interfaz, unidad, grupo,
                 valor_defecto, ref_min, ref_max, ref_texto, obligatorio, orden, orden_render)
            VALUES
                (@examen_id, @codigo, @nombre, @tipo_dato, @tipo_interfaz, @unidad, @grupo,
                 @valor_defecto, @ref_min, @ref_max, @ref_texto, @obligatorio, @orden, @orden_render)
        `);
        parametros.forEach(function(parametro) { guardarParametro.run(parametro); });
    });
    sincronizar();
    return parametros.length;
}

function asegurarCatalogoDengue(db, raizProyecto) {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(raizProyecto));
    const examen = dataset.examenes.find(function(item) { return item.id === 'dengue_igm_igg'; });
    const parametros = dataset.parametros.filter(function(item) {
        return item.examen_id === 'dengue_igm_igg';
    });
    if (!examen || parametros.length !== 2 ||
        parametros.some(function(item) { return item.tipo_interfaz !== 'seleccion_unica' || !item.obligatorio; })) {
        throw new Error('La configuración del panel Dengue IgM/IgG está incompleta.');
    }

    const categoria = dataset.categorias.find(function(item) { return item.id === examen.categoria_id; });
    if (!categoria) throw new Error('No se encontró la categoría del panel Dengue IgM/IgG.');

    const sincronizar = db.transaction(function() {
        const categoriaExistente = db.prepare(
            'SELECT id FROM categorias_examenes WHERE nombre = ? COLLATE NOCASE'
        ).get(categoria.nombre);
        const categoriaId = categoriaExistente ? categoriaExistente.id : categoria.id;
        db.prepare(`
            INSERT INTO categorias_examenes (id, nombre, orden)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, orden = excluded.orden
        `).run(categoriaId, categoria.nombre, categoria.orden);

        db.prepare(`
            INSERT INTO examenes
                (id, categoria_id, nombre, unidad, tipo, tipo_formulario, grupo,
                 valor_defecto, ref_min, ref_max, ref_texto, orden)
            VALUES
                (@id, @categoria_id, @nombre, @unidad, @tipo, @tipo_formulario, @grupo,
                 @valor_defecto, @ref_min, @ref_max, @ref_texto, @orden)
            ON CONFLICT(id) DO UPDATE SET
                categoria_id = excluded.categoria_id,
                nombre = excluded.nombre,
                unidad = excluded.unidad,
                tipo = excluded.tipo,
                tipo_formulario = excluded.tipo_formulario,
                grupo = excluded.grupo,
                valor_defecto = excluded.valor_defecto,
                ref_min = excluded.ref_min,
                ref_max = excluded.ref_max,
                ref_texto = excluded.ref_texto,
                orden = excluded.orden
            WHERE examenes.origen <> 'usuario'
        `).run(Object.assign({}, examen, { categoria_id: categoriaId }));

        const guardarParametro = db.prepare(`
            INSERT INTO parametros_examen
                (examen_id, codigo, nombre, tipo_dato, tipo_interfaz, unidad, grupo,
                 valor_defecto, ref_min, ref_max, ref_texto, obligatorio, orden, orden_render)
            VALUES
                (@examen_id, @codigo, @nombre, @tipo_dato, @tipo_interfaz, @unidad, @grupo,
                 @valor_defecto, @ref_min, @ref_max, @ref_texto, @obligatorio, @orden, @orden_render)
            ON CONFLICT(examen_id, codigo) DO UPDATE SET
                nombre = excluded.nombre,
                tipo_dato = excluded.tipo_dato,
                tipo_interfaz = excluded.tipo_interfaz,
                unidad = excluded.unidad,
                grupo = excluded.grupo,
                valor_defecto = excluded.valor_defecto,
                ref_min = excluded.ref_min,
                ref_max = excluded.ref_max,
                ref_texto = excluded.ref_texto,
                obligatorio = excluded.obligatorio,
                orden = excluded.orden,
                orden_render = excluded.orden_render
        `);
        const parametroIds = db.prepare(
            'SELECT id FROM parametros_examen WHERE examen_id = ? AND codigo = ?'
        );
        const borrarOpciones = db.prepare('DELETE FROM opciones_parametro WHERE parametro_id = ?');
        const guardarOpcion = db.prepare(
            'INSERT INTO opciones_parametro (parametro_id, orden, valor) VALUES (?, ?, ?)'
        );

        parametros.forEach(function(parametro) {
            guardarParametro.run(parametro);
            const fila = parametroIds.get(parametro.examen_id, parametro.codigo);
            if (!fila) throw new Error('No se pudo guardar el parámetro ' + parametro.codigo + ' de Dengue.');
            borrarOpciones.run(fila.id);
            dataset.opcionesParametro.filter(function(opcion) {
                return opcion.examen_id === parametro.examen_id && opcion.codigo === parametro.codigo;
            }).forEach(function(opcion) {
                guardarOpcion.run(fila.id, opcion.orden, opcion.valor);
            });
        });
    });
    sincronizar();
}

function asegurarCatalogoVIH(db, raizProyecto) {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(raizProyecto));
    const examen = dataset.examenes.find(function(item) { return item.id === 'hiv'; });
    if (!examen || examen.tipo !== 'seleccion_unica' || examen.unidad) {
        throw new Error('V.I.H. debe ser un examen de selección sin unidad.');
    }
    const opciones = dataset.opcionesExamen
        .filter(function(item) { return item.examen_id === 'hiv'; })
        .sort(function(a, b) { return a.orden - b.orden; });
    if (opciones.length !== 3 || opciones.some(function(item, indice) {
        return item.valor !== ['No reactivo', 'Reactivo', 'Indeterminado'][indice];
    })) {
        throw new Error('V.I.H. debe ofrecer No reactivo, Reactivo e Indeterminado.');
    }

    const sincronizar = db.transaction(function() {
        const buscarExamen = db.prepare('SELECT origen FROM examenes WHERE id = ?');
        const guardarExamen = db.prepare(`
            UPDATE examenes
            SET nombre = ?, unidad = ?, tipo = ?, tipo_formulario = ?,
                ref_min = ?, ref_max = ?, ref_texto = ?
            WHERE id = ? AND origen <> 'usuario'
        `);
        const borrarOpciones = db.prepare('DELETE FROM opciones_examen WHERE examen_id = ?');
        const guardarOpcion = db.prepare(`
            INSERT INTO opciones_examen (examen_id, orden, valor)
            VALUES (?, ?, ?)
        `);

        const existente = buscarExamen.get('hiv');
        if (!existente || existente.origen === 'usuario') return;
        guardarExamen.run(
            examen.nombre,
            examen.unidad,
            examen.tipo,
            'seleccion_unica',
            examen.ref_min,
            examen.ref_max,
            'No reactivo',
            'hiv'
        );
        borrarOpciones.run('hiv');
        opciones.forEach(function(opcion) {
            guardarOpcion.run(opcion.examen_id, opcion.orden, opcion.valor);
        });
    });
    sincronizar();
}

function asegurarCatalogoHelicobacter(db, raizProyecto) {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(raizProyecto));
    const ids = ['helicobacter_igm', 'helicobacter_total', 'helicobacter_heces'];
    const examenes = ids.map(function(id) {
        return dataset.examenes.find(function(item) { return item.id === id; });
    });
    const examenIgm = examenes[0];
    if (!examenIgm || examenIgm.tipo !== 'numerico' || examenIgm.unidad ||
        examenIgm.ref_min !== null || examenIgm.ref_max !== null || examenIgm.ref_texto) {
        throw new Error('Helicobacter Pylori IgM debe ser numérico y no tener unidad ni referencia.');
    }
    examenes.slice(1).forEach(function(examen) {
        if (!examen || examen.tipo !== 'seleccion_unica' || examen.unidad ||
            examen.ref_min !== null || examen.ref_max !== null || examen.ref_texto) {
            throw new Error('Helicobacter Pylori total y antígeno deben ser cualitativos sin unidad ni referencia.');
        }
        const opciones = dataset.opcionesExamen.filter(function(item) { return item.examen_id === examen.id; });
        if (opciones.length !== 2 ||
            opciones.some(function(item) { return item.valor !== 'Positivo' && item.valor !== 'Negativo'; })) {
            throw new Error(examen.nombre + ' debe ofrecer Positivo/Negativo.');
        }
    });

    const sincronizar = db.transaction(function() {
        const buscarCategoria = db.prepare(
            'SELECT id FROM categorias_examenes WHERE nombre = ? COLLATE NOCASE'
        );
        const buscarExamen = db.prepare('SELECT origen FROM examenes WHERE id = ?');
        const guardarCategoria = db.prepare(`
            INSERT INTO categorias_examenes (id, nombre, orden)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, orden = excluded.orden
        `);
        const guardarExamen = db.prepare(`
            INSERT INTO examenes
                (id, categoria_id, nombre, unidad, tipo, tipo_formulario, grupo,
                 valor_defecto, ref_min, ref_max, ref_texto, orden)
            VALUES
                (@id, @categoria_id, @nombre, @unidad, @tipo, @tipo_formulario, @grupo,
                 @valor_defecto, @ref_min, @ref_max, @ref_texto, @orden)
            ON CONFLICT(id) DO UPDATE SET
                categoria_id = excluded.categoria_id,
                nombre = excluded.nombre,
                unidad = excluded.unidad,
                tipo = excluded.tipo,
                tipo_formulario = excluded.tipo_formulario,
                grupo = excluded.grupo,
                valor_defecto = excluded.valor_defecto,
                ref_min = excluded.ref_min,
                ref_max = excluded.ref_max,
                ref_texto = excluded.ref_texto,
                orden = excluded.orden
            WHERE examenes.origen <> 'usuario'
        `);
        const borrarOpciones = db.prepare('DELETE FROM opciones_examen WHERE examen_id = ?');
        const guardarOpcion = db.prepare(
            'INSERT INTO opciones_examen (examen_id, orden, valor) VALUES (?, ?, ?)'
        );
        const borrarRangos = db.prepare('DELETE FROM rangos_referencia WHERE examen_id = ?');

        examenes.forEach(function(examen) {
            const categoria = dataset.categorias.find(function(item) { return item.id === examen.categoria_id; });
            if (!categoria) throw new Error('No se encontró la categoría de ' + examen.nombre + '.');
            const existente = buscarCategoria.get(categoria.nombre);
            const categoriaId = existente ? existente.id : categoria.id;
            guardarCategoria.run(categoriaId, categoria.nombre, categoria.orden);

            const examenExistente = buscarExamen.get(examen.id);
            if (examenExistente && examenExistente.origen === 'usuario') return;
            guardarExamen.run(Object.assign({}, examen, { categoria_id: categoriaId }));

            borrarRangos.run(examen.id);
            borrarOpciones.run(examen.id);
            dataset.opcionesExamen.filter(function(opcion) { return opcion.examen_id === examen.id; })
                .forEach(function(opcion) {
                    guardarOpcion.run(opcion.examen_id, opcion.orden, opcion.valor);
                });
        });
    });
    sincronizar();
}

/**
 * Añade al catálogo existente los parámetros de un examen compuesto que falten.
 * Es aditivo para no borrar parámetros ni opciones personalizados en bases
 * que ya contienen resultados.
 */
function asegurarParametrosExamen(db, raizProyecto, examenId, nombreExamen) {
    const configuracion = leerConfiguracionDesdeArchivos(raizProyecto);
    const detalle = configuracion.examenesDetallados && configuracion.examenesDetallados[examenId];
    const items = detalle && Array.isArray(detalle.items) ? detalle.items : [];
    if (items.length === 0) {
        throw new Error('No se encontraron parámetros configurados para ' + nombreExamen + '.');
    }

    let examenExiste = db.prepare('SELECT 1 FROM examenes WHERE id = ?').get(examenId);
    if (!examenExiste) {
        const dataset = normalizarConfiguracion(configuracion);
        const examen = dataset.examenes.find(function(item) { return item.id === examenId; });
        if (!examen) {
            throw new Error('No se encontró ' + examenId + ' en la configuración del catálogo.');
        }
        const categoria = dataset.categorias.find(function(item) { return item.id === examen.categoria_id; });
        if (!categoria) {
            throw new Error('No se encontró la categoría de ' + nombreExamen + '.');
        }

        const agregarExamen = db.transaction(function() {
            const categoriaExistente = db.prepare(
                'SELECT id FROM categorias_examenes WHERE nombre = ? COLLATE NOCASE'
            ).get(categoria.nombre);
            const categoriaId = categoriaExistente ? categoriaExistente.id : categoria.id;
            db.prepare(`
                INSERT INTO categorias_examenes (id, nombre, orden)
                VALUES (?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, orden = excluded.orden
            `).run(categoriaId, categoria.nombre, categoria.orden);
            db.prepare(`
                INSERT INTO examenes
                    (id, categoria_id, nombre, unidad, tipo, tipo_formulario, grupo,
                     valor_defecto, ref_min, ref_max, ref_texto, orden)
                VALUES
                    (@id, @categoria_id, @nombre, @unidad, @tipo, @tipo_formulario, @grupo,
                     @valor_defecto, @ref_min, @ref_max, @ref_texto, @orden)
                ON CONFLICT(id) DO NOTHING
            `).run(Object.assign({}, examen, { categoria_id: categoriaId }));
        });
        agregarExamen();

        examenExiste = db.prepare('SELECT 1 FROM examenes WHERE id = ?').get(examenId);
        if (!examenExiste) {
            throw new Error('No existe ' + examenId + ' en el catálogo SQLite.');
        }
    }

    const insertarParametro = db.prepare(`
        INSERT INTO parametros_examen
            (examen_id, codigo, nombre, tipo_dato, tipo_interfaz, unidad, grupo,
             valor_defecto, ref_min, ref_max, ref_texto, obligatorio, orden, orden_render)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(examen_id, codigo) DO NOTHING
    `);
    const insertarOpcionSiFalta = db.prepare(`
        INSERT INTO opciones_parametro (parametro_id, orden, valor)
        SELECT ?, ?, ?
        WHERE NOT EXISTS (
            SELECT 1 FROM opciones_parametro WHERE parametro_id = ? AND valor = ?
        )
        ON CONFLICT(parametro_id, orden) DO NOTHING
    `);
    const buscarParametro = db.prepare(
        'SELECT id FROM parametros_examen WHERE examen_id = ? AND codigo = ?'
    );
    const actualizarParametroLegado = db.prepare(`
        UPDATE parametros_examen
        SET nombre = ?, tipo_dato = ?, tipo_interfaz = ?, unidad = ?, grupo = ?
        WHERE examen_id = ? AND codigo = ? AND tipo_interfaz = 'texto'
    `);
    const buscarOpcion = db.prepare(
        'SELECT 1 FROM opciones_parametro WHERE parametro_id = ? AND valor = ?'
    );
    const siguienteOrden = db.prepare(
        'SELECT COALESCE(MAX(orden), -1) + 1 AS siguiente FROM parametros_examen WHERE examen_id = ?'
    );
    const siguienteOrdenRender = db.prepare(
        'SELECT COALESCE(MAX(orden_render), -1) + 1 AS siguiente FROM parametros_examen WHERE examen_id = ?'
    );
    const siguienteOrdenOpcion = db.prepare(
        'SELECT COALESCE(MAX(orden), -1) + 1 AS siguiente FROM opciones_parametro WHERE parametro_id = ?'
    );

    const sincronizar = db.transaction(function() {
        let agregados = 0;
        let orden = siguienteOrden.get(examenId).siguiente;
        let ordenRender = siguienteOrdenRender.get(examenId).siguiente;

        items.forEach(function(item) {
            if (!item || !item.id) return;
            const insercion = insertarParametro.run(
                examenId,
                item.id,
                item.nombre || item.id,
                tipoDatoDe(item.tipo),
                item.tipo || 'numerico',
                item.unidad || '',
                item.grupo || 'General',
                item.valorDefecto === undefined ? null : item.valorDefecto,
                aNumero(item.refMin),
                aNumero(item.refMax),
                item.refTexto || '',
                item.obligatorio ? 1 : 0,
                orden,
                ordenRender
            );
            if (insercion.changes > 0) {
                agregados += 1;
                orden += 1;
                ordenRender += 1;
            } else if (item.tipo === 'seleccion_unica') {
                actualizarParametroLegado.run(
                    item.nombre || item.id,
                    tipoDatoDe(item.tipo),
                    item.tipo,
                    item.unidad || '',
                    item.grupo || 'General',
                    examenId,
                    item.id
                );
            }

            const parametro = buscarParametro.get(examenId, item.id);
            if (!parametro || !Array.isArray(item.opciones)) return;
            let ordenOpcion = siguienteOrdenOpcion.get(parametro.id).siguiente;
            item.opciones.forEach(function(valor) {
                if (valor === null || valor === undefined || valor === '') return;
                const opcion = String(valor);
                const existe = buscarOpcion.get(parametro.id, opcion);
                if (existe) return;
                insertarOpcionSiFalta.run(parametro.id, ordenOpcion, opcion, parametro.id, opcion);
                ordenOpcion += 1;
            });
        });
        return agregados;
    });

    return sincronizar();
}

function asegurarParametrosUroanalisis(db, raizProyecto) {
    return asegurarParametrosExamen(db, raizProyecto, 'examen_orina', 'el examen de orina');
}

function asegurarParametrosHeces(db, raizProyecto) {
    return asegurarParametrosExamen(db, raizProyecto, 'examen_heces', 'el examen de heces');
}

function asegurarParametrosHecesSeriado(db, raizProyecto) {
    return asegurarParametrosExamen(db, raizProyecto, 'examen_heces_seriado', 'el examen de heces seriado');
}

function asegurarParametrosHematologia(db, raizProyecto) {
    return asegurarParametrosExamen(db, raizProyecto, 'hematologia_completa', 'Hematología Completa');
}

function asegurarParametrosQuimicaPerfilVeinte(db, raizProyecto) {
    return asegurarParametrosExamen(
        db,
        raizProyecto,
        'quimica_sanguinea_perfil_veinte',
        'Química Sanguínea'
    );
}

module.exports = {
    ARCHIVOS_FUENTE,
    ORDENES_RENDER,
    evaluarArchivoConfiguracion,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion,
    migrarCatalogoDesdeArchivos,
    asegurarCatalogoPoblado,
    asegurarCatalogoProteinas,
    asegurarCatalogoBioquimicaPreoperatoria,
    asegurarPerfilPreoperatorio,
    asegurarCatalogoBilirrubinas,
    asegurarCatalogoPSA,
    asegurarCatalogoDengue,
    asegurarCatalogoToxoplasmosis,
    asegurarCatalogoVIH,
    asegurarCatalogoHelicobacter,
    asegurarPerfilHepatico,
    asegurarPerfilPrenatal,
    asegurarPerfilPediatrico,
    asegurarPerfilReumatoide,
    asegurarPerfilVeinte,
    asegurarPerfilFebril,
    asegurarParametrosHematologia,
    asegurarParametrosQuimicaPerfilVeinte,
    asegurarParametrosUroanalisis,
    asegurarParametrosHeces,
    asegurarParametrosHecesSeriado,
    aSlug,
    aEntero
};
