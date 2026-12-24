'use strict';

const ID_EXAMEN = /^[a-z][a-z0-9_]{0,63}$/;
const ID_PERFIL = /^[a-z][a-z0-9_]{0,63}$/;
const ID_ANTIBIOTICO = /^[a-z][a-z0-9_]{0,63}$/;
const ID_ANTIGENOS_FEBRILES = 'antigenos_febriles';
const TIPOS_EDITABLES = new Set(['numerico', 'texto']);

function textoRequerido(valor, campo, maximo) {
    if (typeof valor !== 'string') throw new Error(campo + ' es obligatorio.');
    const limpio = valor.trim();
    if (!limpio) throw new Error(campo + ' es obligatorio.');
    if (limpio.length > maximo) throw new Error(campo + ' supera el máximo de ' + maximo + ' caracteres.');
    return limpio;
}

function textoOpcional(valor, campo, maximo) {
    if (valor === undefined || valor === null) return '';
    if (typeof valor !== 'string') throw new Error(campo + ' no es válido.');
    const limpio = valor.trim();
    if (limpio.length > maximo) throw new Error(campo + ' supera el máximo de ' + maximo + ' caracteres.');
    return limpio;
}

function numeroOpcional(valor, campo) {
    if (valor === undefined || valor === null || valor === '') return null;
    const numero = Number(valor);
    if (!Number.isFinite(numero)) throw new Error(campo + ' debe ser un número válido.');
    return numero;
}

function slugCategoria(nombre) {
    return nombre.normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'general';
}

function buscarOCrearCategoria(db, nombre) {
    const existente = db.prepare('SELECT id FROM categorias_examenes WHERE nombre = ? COLLATE NOCASE').get(nombre);
    if (existente) return existente.id;

    const baseId = slugCategoria(nombre);
    let id = baseId;
    let sufijo = 2;
    const buscarId = db.prepare('SELECT id, nombre FROM categorias_examenes WHERE id = ?');
    while (true) {
        const colision = buscarId.get(id);
        if (!colision || colision.nombre.toLocaleLowerCase() === nombre.toLocaleLowerCase()) break;
        id = baseId + '_' + sufijo;
        sufijo++;
    }

    db.prepare(`
        INSERT INTO categorias_examenes (id, nombre, orden, activo)
        VALUES (?, ?, COALESCE((SELECT MAX(orden) + 1 FROM categorias_examenes), 0), 1)
        ON CONFLICT(id) DO NOTHING
    `).run(id, nombre);
    const fila = db.prepare('SELECT id FROM categorias_examenes WHERE id = ?').get(id);
    if (!fila) throw new Error('No se pudo crear la categoría.');
    return fila.id;
}

function validarDatosExamen(db, datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
        throw new Error('Los datos del examen no son válidos.');
    }

    const id = textoRequerido(datos.id, 'El código', 64);
    if (!ID_EXAMEN.test(id)) {
        throw new Error('El código debe comenzar con una letra minúscula y solo contener letras, números o guiones bajos.');
    }
    const nombre = textoRequerido(datos.nombre, 'El nombre', 120);
    const categoria = textoRequerido(datos.categoria, 'La categoría', 80);
    const unidad = textoOpcional(datos.unidad, 'La unidad', 40);
    const refTexto = textoOpcional(datos.refTexto, 'La referencia', 240);
    const valorDefecto = textoOpcional(datos.valorDefecto, 'El valor predeterminado', 120);
    const refMin = numeroOpcional(datos.refMin, 'La referencia mínima');
    const refMax = numeroOpcional(datos.refMax, 'La referencia máxima');
    if (refMin !== null && refMax !== null && refMin > refMax) {
        throw new Error('La referencia mínima no puede superar la máxima.');
    }

    const existente = db.prepare(`
        SELECT id, tipo, tipo_formulario, activo
        FROM examenes WHERE id = ?
    `).get(id);
    const tipoSolicitado = datos.tipo;
    let tipo = 'numerico';
    if (existente && !TIPOS_EDITABLES.has(existente.tipo)) {
        tipo = existente.tipo;
    } else if (TIPOS_EDITABLES.has(tipoSolicitado)) {
        tipo = tipoSolicitado;
    } else {
        throw new Error('El tipo de resultado no es válido.');
    }

    return {
        id: id,
        nombre: nombre,
        categoria: categoria,
        unidad: unidad,
        tipo: tipo,
        refMin: refMin,
        refMax: refMax,
        refTexto: refTexto,
        valorDefecto: valorDefecto || null,
        existente: existente
    };
}

function validarAntigenosFebriles(antigenos) {
    if (!Array.isArray(antigenos)) {
        throw new Error('La configuración de antígenos febriles no es válida.');
    }

    return antigenos.map(function(antigeno, indice) {
        if (!antigeno || typeof antigeno !== 'object' || Array.isArray(antigeno)) {
            throw new Error('El antígeno ' + (indice + 1) + ' no es válido.');
        }
        return {
            nombre: textoRequerido(antigeno.nombre, 'El nombre del antígeno ' + (indice + 1), 120),
            referencia: textoOpcional(antigeno.referencia, 'La referencia del antígeno ' + (indice + 1), 240)
        };
    });
}

function guardarExamenCatalogo(db, datos) {
    const guardar = db.transaction(function() {
        const examen = validarDatosExamen(db, datos);
        const categoriaId = buscarOCrearCategoria(db, examen.categoria);
        if (examen.existente) {
            db.prepare(`
                UPDATE examenes
                SET categoria_id = ?, nombre = ?, unidad = ?, tipo = ?,
                    valor_defecto = ?, ref_min = ?, ref_max = ?, ref_texto = ?,
                    origen = 'usuario'
                WHERE id = ?
            `).run(
                categoriaId, examen.nombre, examen.unidad, examen.tipo,
                examen.valorDefecto, examen.refMin, examen.refMax, examen.refTexto, examen.id
            );
        } else {
            db.prepare(`
                INSERT INTO examenes
                    (id, categoria_id, nombre, unidad, tipo, tipo_formulario, grupo,
                     valor_defecto, ref_min, ref_max, ref_texto, orden, activo, origen)
                VALUES (?, ?, ?, ?, ?, NULL, '', ?, ?, ?, ?, 
                        COALESCE((SELECT MAX(orden) + 1 FROM examenes), 0), 1, 'usuario')
            `).run(
                examen.id, categoriaId, examen.nombre, examen.unidad,
                examen.tipo, examen.valorDefecto, examen.refMin, examen.refMax, examen.refTexto
            );
        }

        if (examen.id === ID_ANTIGENOS_FEBRILES && datos.antigenos !== undefined) {
            const antigenos = validarAntigenosFebriles(datos.antigenos);
            db.prepare('DELETE FROM antigenos_febriles_catalogo WHERE examen_id = ?')
                .run(ID_ANTIGENOS_FEBRILES);
            const insertarAntigeno = db.prepare(`
                INSERT INTO antigenos_febriles_catalogo (examen_id, orden, nombre, referencia)
                VALUES (?, ?, ?, ?)
            `);
            antigenos.forEach(function(antigeno, indice) {
                insertarAntigeno.run(ID_ANTIGENOS_FEBRILES, indice, antigeno.nombre, antigeno.referencia);
            });
        }

        const examenGuardado = db.prepare(`
            SELECT e.id, e.categoria_id, c.nombre AS categoria, e.nombre, e.unidad,
                   e.tipo, e.tipo_formulario, e.grupo, e.valor_defecto,
                   e.ref_min, e.ref_max, e.ref_texto, e.orden, e.activo
            FROM examenes e
            JOIN categorias_examenes c ON c.id = e.categoria_id
            WHERE e.id = ?
        `).get(examen.id);
        if (examen.id === ID_ANTIGENOS_FEBRILES) {
            examenGuardado.antigenos = db.prepare(`
                SELECT nombre, referencia
                FROM antigenos_febriles_catalogo
                WHERE examen_id = ?
                ORDER BY orden
            `).all(examen.id);
        }
        return examenGuardado;
    });

    return guardar();
}

function actualizarEstadoExamenCatalogo(db, id, activo) {
    if (typeof id !== 'string' || !ID_EXAMEN.test(id)) throw new Error('El código del examen no es válido.');
    if (typeof activo !== 'boolean') throw new Error('El estado solicitado no es válido.');
    const resultado = db.prepare('UPDATE examenes SET activo = ? WHERE id = ?').run(activo ? 1 : 0, id);
    if (resultado.changes === 0) throw new Error('No existe el examen "' + id + '".');
    return { id: id, activo: activo };
}

function eliminarExamenCatalogo(db, id) {
    if (typeof id !== 'string' || !ID_EXAMEN.test(id)) throw new Error('El código del examen no es válido.');
    const resultado = db.prepare('UPDATE examenes SET activo = 0 WHERE id = ?').run(id);
    if (resultado.changes === 0) throw new Error('No existe el examen "' + id + '".');
    return { id: id, activo: false };
}

function listarAntibioticosCatalogo(db, activosSolo = false) {
    return db.prepare(`
        SELECT id, nombre, activo, orden
        FROM antibioticos_catalogo
        ${activosSolo ? 'WHERE activo = 1' : ''}
        ORDER BY orden, nombre COLLATE NOCASE
    `).all();
}

function guardarAntibioticoCatalogo(db, datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
        throw new Error('Los datos del antibiótico no son válidos.');
    }
    const id = textoRequerido(datos.id, 'El código', 64);
    if (!ID_ANTIBIOTICO.test(id)) {
        throw new Error('El código debe comenzar con una letra minúscula y solo contener letras, números o guiones bajos.');
    }
    const nombre = textoRequerido(datos.nombre, 'El nombre del antibiótico', 120);
    const existente = db.prepare('SELECT id FROM antibioticos_catalogo WHERE id = ?').get(id);
    const nombreDuplicado = db.prepare(
        'SELECT id FROM antibioticos_catalogo WHERE nombre = ? COLLATE NOCASE AND id != ?'
    ).get(nombre, id);
    if (nombreDuplicado) throw new Error('Ya existe un antibiótico con ese nombre.');

    if (existente) {
        db.prepare('UPDATE antibioticos_catalogo SET nombre = ? WHERE id = ?').run(nombre, id);
    } else {
        db.prepare(`
            INSERT INTO antibioticos_catalogo (id, nombre, activo, orden)
            VALUES (?, ?, 1, COALESCE((SELECT MAX(orden) + 1 FROM antibioticos_catalogo), 0))
        `).run(id, nombre);
    }
    return db.prepare('SELECT id, nombre, activo, orden FROM antibioticos_catalogo WHERE id = ?').get(id);
}

function actualizarEstadoAntibioticoCatalogo(db, id, activo) {
    if (typeof id !== 'string' || !ID_ANTIBIOTICO.test(id)) {
        throw new Error('El código del antibiótico no es válido.');
    }
    if (typeof activo !== 'boolean') throw new Error('El estado solicitado no es válido.');
    const resultado = db.prepare(
        'UPDATE antibioticos_catalogo SET activo = ? WHERE id = ?'
    ).run(activo ? 1 : 0, id);
    if (resultado.changes === 0) throw new Error('No existe el antibiótico "' + id + '".');
    return { id: id, activo: activo };
}

function eliminarAntibioticoCatalogo(db, id) {
    if (typeof id !== 'string' || !ID_ANTIBIOTICO.test(id)) {
        throw new Error('El código del antibiótico no es válido.');
    }
    const resultado = db.prepare('DELETE FROM antibioticos_catalogo WHERE id = ?').run(id);
    if (resultado.changes === 0) throw new Error('No existe el antibiótico "' + id + '".');
    return { id: id };
}

function validarPerfilCatalogo(db, datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
        throw new Error('Los datos del perfil no son válidos.');
    }

    const id = textoRequerido(datos.id, 'El código', 64);
    if (!ID_PERFIL.test(id)) {
        throw new Error('El código debe comenzar con una letra minúscula y solo contener letras, números o guiones bajos.');
    }
    const nombre = textoRequerido(datos.nombre, 'El nombre', 120);
    const area = textoOpcional(datos.area, 'El área', 80) || 'Perfiles';

    const componentes = datos.componentes;
    if (!Array.isArray(componentes) || componentes.length === 0) {
        throw new Error('Debe agregar al menos un componente al perfil.');
    }

    const componentesValidos = [];
    const codigosVistos = new Set();
    componentes.forEach(function(componente, indice) {
        if (!componente || typeof componente !== 'object' || Array.isArray(componente)) {
            throw new Error('El componente ' + (indice + 1) + ' no es válido.');
        }
        const codigo = textoRequerido(componente.codigo, 'El código del componente ' + (indice + 1), 64);
        if (!ID_EXAMEN.test(codigo)) {
            throw new Error('El código del componente ' + (indice + 1) + ' no es válido.');
        }
        if (codigosVistos.has(codigo)) {
            throw new Error('El componente "' + codigo + '" está duplicado en el perfil.');
        }
        codigosVistos.add(codigo);

        const nombreComponente = textoRequerido(componente.nombre, 'El nombre del componente ' + (indice + 1), 120);
        const unidad = textoOpcional(componente.unidad, 'La unidad del componente ' + (indice + 1), 40);
        const tipo = textoOpcional(componente.tipo, 'El tipo del componente ' + (indice + 1), 40) || 'numerico';
        const grupo = textoOpcional(componente.grupo, 'El grupo del componente ' + (indice + 1), 80) || '';
        const refMin = numeroOpcional(componente.refMin, 'La referencia mínima del componente ' + (indice + 1));
        const refMax = numeroOpcional(componente.refMax, 'La referencia máxima del componente ' + (indice + 1));
        if (refMin !== null && refMax !== null && refMin > refMax) {
            throw new Error('La referencia mínima no puede superar la máxima en el componente "' + nombreComponente + '".');
        }
        const refTexto = textoOpcional(componente.refTexto, 'La referencia del componente ' + (indice + 1), 240);
        const calculado = !!componente.calculado;
        const formula = textoOpcional(componente.formula, 'La fórmula del componente ' + (indice + 1), 240);

        componentesValidos.push({
            codigo: codigo,
            nombre: nombreComponente,
            unidad: unidad,
            tipo: tipo,
            grupo: grupo,
            refMin: refMin,
            refMax: refMax,
            refTexto: refTexto,
            orden: indice,
            grupo_perfil: grupo,
            calculado: calculado,
            formula: formula
        });
    });

    const existente = db.prepare('SELECT id, nombre, area, activo FROM perfiles WHERE id = ?').get(id);
    return {
        id: id,
        nombre: nombre,
        area: area,
        componentes: componentesValidos,
        existente: existente
    };
}

function guardarPerfilCatalogo(db, datos) {
    const guardar = db.transaction(function() {
        const perfil = validarPerfilCatalogo(db, datos);

        if (perfil.existente) {
            db.prepare(`
                UPDATE perfiles
                SET nombre = ?, area = ?
                WHERE id = ?
            `).run(perfil.nombre, perfil.area, perfil.id);
        } else {
            db.prepare(`
                INSERT INTO perfiles (id, nombre, area, orden, activo)
                VALUES (?, ?, ?, COALESCE((SELECT MAX(orden) + 1 FROM perfiles), 0), 1)
            `).run(perfil.id, perfil.nombre, perfil.area);
        }

        db.prepare('DELETE FROM perfiles_examenes WHERE perfil_id = ?').run(perfil.id);
        const insertarMiembro = db.prepare(`
            INSERT INTO perfiles_examenes (perfil_id, examen_id, orden, grupo, calculado, formula)
            VALUES (?, ?, ?, ?, ?, ?)
        `);
        perfil.componentes.forEach(function(componente) {
            insertarMiembro.run(perfil.id, componente.codigo, componente.orden, componente.grupo_perfil,
                componente.calculado ? 1 : 0, componente.formula || '');
        });

        return db.prepare(`
            SELECT id, nombre, area, orden, activo FROM perfiles WHERE id = ?
        `).get(perfil.id);
    });

    return guardar();
}

function actualizarEstadoPerfilCatalogo(db, id, activo) {
    if (typeof id !== 'string' || !ID_PERFIL.test(id)) throw new Error('El código del perfil no es válido.');
    if (typeof activo !== 'boolean') throw new Error('El estado solicitado no es válido.');
    const resultado = db.prepare('UPDATE perfiles SET activo = ? WHERE id = ?').run(activo ? 1 : 0, id);
    if (resultado.changes === 0) throw new Error('No existe el perfil "' + id + '".');
    return { id: id, activo: activo };
}

function eliminarPerfilCatalogo(db, id) {
    if (typeof id !== 'string' || !ID_PERFIL.test(id)) throw new Error('El código del perfil no es válido.');
    const resultado = db.prepare('DELETE FROM perfiles WHERE id = ?').run(id);
    if (resultado.changes === 0) throw new Error('No existe el perfil "' + id + '".');
    return { id: id };
}

function listarPerfilesCatalogoAdmin(db) {
    const perfiles = db.prepare(`
        SELECT p.id, p.nombre, p.area, p.orden, p.activo,
               COUNT(pe.examen_id) AS total_componentes
        FROM perfiles p
        LEFT JOIN perfiles_examenes pe ON pe.perfil_id = p.id
        GROUP BY p.id
        ORDER BY p.orden, p.nombre
    `).all();

    const componentesPorPerfil = {};
    const filasComponentes = db.prepare(`
        SELECT pe.perfil_id, pe.examen_id, pe.orden, pe.grupo, pe.calculado, pe.formula,
               e.nombre AS nombre_examen, e.unidad, e.tipo,
               e.ref_min, e.ref_max, e.ref_texto
        FROM perfiles_examenes pe
        JOIN examenes e ON e.id = pe.examen_id
        ORDER BY pe.perfil_id, pe.orden
    `).all();
    filasComponentes.forEach(function(fila) {
        if (!componentesPorPerfil[fila.perfil_id]) componentesPorPerfil[fila.perfil_id] = [];
        componentesPorPerfil[fila.perfil_id].push({
            codigo: fila.examen_id,
            nombre: fila.nombre_examen,
            unidad: fila.unidad || '',
            tipo: fila.tipo || 'numerico',
            grupo: fila.grupo || '',
            refMin: fila.ref_min,
            refMax: fila.ref_max,
            refTexto: fila.ref_texto || '',
            orden: fila.orden,
            grupo_perfil: fila.grupo || '',
            calculado: !!fila.calculado,
            formula: fila.formula || ''
        });
    });

    return perfiles.map(function(perfil) {
        return Object.assign({}, perfil, {
            componentes: componentesPorPerfil[perfil.id] || []
        });
    });
}

module.exports = {
    guardarExamenCatalogo,
    actualizarEstadoExamenCatalogo,
    eliminarExamenCatalogo,
    listarAntibioticosCatalogo,
    guardarAntibioticoCatalogo,
    actualizarEstadoAntibioticoCatalogo,
    eliminarAntibioticoCatalogo,
    guardarPerfilCatalogo,
    actualizarEstadoPerfilCatalogo,
    eliminarPerfilCatalogo,
    listarPerfilesCatalogoAdmin
};
