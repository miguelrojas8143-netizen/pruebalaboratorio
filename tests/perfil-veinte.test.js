'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const {
    asegurarParametrosQuimicaPerfilVeinte,
    asegurarPerfilVeinte,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion
} = require('../database/migracion-catalogo');

const ROOT = path.resolve(__dirname, '..');
const MIEMBROS = [
    'hematologia_completa',
    'quimica_sanguinea_perfil_veinte',
    'examen_orina',
    'examen_heces'
];
const GRUPOS = [
    'Hematología Completa',
    'Química Sanguínea',
    'Orina y Heces',
    'Orina y Heces'
];

test('Perfil Veinte contiene los componentes de la imagen disponibles en el catálogo', () => {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(ROOT));
    const perfil = dataset.perfiles.find((item) => item.id === 'perfil_veinte');
    const miembros = dataset.perfilesExamenes
        .filter((item) => item.perfil_id === 'perfil_veinte')
        .sort((a, b) => a.orden - b.orden);

    assert.ok(perfil);
    assert.equal(perfil.nombre, 'Perfil Veinte');
    assert.deepEqual(miembros.map((item) => item.examen_id), MIEMBROS);
    assert.deepEqual(miembros.map((item) => item.grupo), GRUPOS);
    assert.deepEqual(
        ['colesterol_total', 'colesterol_hdl', 'colesterol_ldl'].map(
            (id) => dataset.examenes.find((item) => item.id === id).nombre
        ),
        ['Colesterol Total', 'Colesterol HDL', 'Colesterol LDL']
    );
    const parametrosQuimica = dataset.parametros
        .filter((item) => item.examen_id === 'quimica_sanguinea_perfil_veinte');
    assert.deepEqual(
        parametrosQuimica.map((item) => item.codigo),
        [
            'trigliceridos', 'colesterol_total', 'colesterol_hdl', 'colesterol_ldl',
            'glicemia_basal', 'calcio', 'fosforo', 'acido_urico', 'creatinina',
            'urea', 'tgo', 'tgp'
        ]
    );
    assert.equal(parametrosQuimica.find((item) => item.codigo === 'calcio').unidad, 'mg/dL');
});

test('La migración sincroniza Perfil Veinte en una base existente', () => {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(ROOT));
    let miembros = [{ perfil_id: 'perfil_veinte', examen_id: 'colesterol_total' }];
    const examenesDisponibles = new Set(MIEMBROS);
    const nombresActualizados = [];
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta.startsWith('INSERT INTO perfiles (')) return { run() {} };
            if (consulta === 'SELECT 1 AS existe FROM examenes WHERE id = ?') {
                return {
                    get(examenId) {
                        return examenesDisponibles.has(examenId) ? { existe: 1 } : undefined;
                    }
                };
            }
            if (consulta.startsWith('UPDATE examenes SET nombre = ?')) {
                return {
                    run(nombre, examenId) {
                        nombresActualizados.push([examenId, nombre]);
                    }
                };
            }
            if (consulta === 'DELETE FROM perfiles_examenes WHERE perfil_id = ?') {
                return {
                    run(perfilId) {
                        miembros = miembros.filter((miembro) => miembro.perfil_id !== perfilId);
                    }
                };
            }
            if (consulta.startsWith('INSERT INTO perfiles_examenes (')) {
                return {
                    run(perfilId, examenId, orden, grupo) {
                        miembros.push({ perfil_id: perfilId, examen_id: examenId, orden, grupo });
                    }
                };
            }
            throw new Error('Consulta SQL no contemplada en la prueba: ' + consulta);
        },
        transaction(callback) {
            return callback;
        }
    };

    const cantidad = asegurarPerfilVeinte(db, ROOT);
    const ids = miembros
        .filter((miembro) => miembro.perfil_id === 'perfil_veinte')
        .sort((a, b) => a.orden - b.orden)
        .map((miembro) => miembro.examen_id);

    assert.equal(cantidad, MIEMBROS.length);
    assert.deepEqual(ids, MIEMBROS);
    assert.deepEqual(
        miembros
            .filter((miembro) => miembro.perfil_id === 'perfil_veinte')
            .sort((a, b) => a.orden - b.orden)
            .map((miembro) => miembro.grupo),
        GRUPOS
    );
    assert.deepEqual(nombresActualizados, MIEMBROS.map((id) => [
        id,
        dataset.examenes.find((item) => item.id === id).nombre
    ]));
});

test('La inicialización de la base sincroniza Perfil Veinte al arrancar', () => {
    const codigo = fs.readFileSync(path.join(ROOT, 'database/examenes.js'), 'utf8');
    const parametros = codigo.indexOf('asegurarParametrosQuimicaPerfilVeinte(db, raizProyecto)');
    const perfil = codigo.indexOf('asegurarPerfilVeinte(db, raizProyecto)');
    assert.ok(parametros !== -1 && perfil !== -1 && parametros < perfil);
});

test('La migración agrega Química de Perfil Veinte a una base existente', () => {
    const examenes = new Map();
    const parametros = new Map();
    let siguienteParametroId = 1;
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta === 'SELECT 1 FROM examenes WHERE id = ?') {
                return { get(id) { return examenes.has(id) ? { existe: 1 } : undefined; } };
            }
            if (consulta === 'SELECT id FROM categorias_examenes WHERE nombre = ? COLLATE NOCASE') {
                return { get() { return undefined; } };
            }
            if (consulta.startsWith('INSERT INTO categorias_examenes')) {
                return { run(id, nombre, orden) { return { id, nombre, orden }; } };
            }
            if (consulta.startsWith('INSERT INTO examenes')) {
                return { run(examen) { examenes.set(examen.id, examen); } };
            }
            if (consulta.startsWith('INSERT INTO parametros_examen')) {
                return {
                    run(examenId, codigo, nombre, tipoDato, tipoInterfaz, unidad, grupo,
                        valorDefecto, refMin, refMax, refTexto, obligatorio, orden, ordenRender) {
                        const clave = examenId + ':' + codigo;
                        if (parametros.has(clave)) return { changes: 0 };
                        parametros.set(clave, {
                            id: siguienteParametroId++,
                            codigo,
                            examen_id: examenId,
                            nombre,
                            tipo_dato: tipoDato,
                            tipo_interfaz: tipoInterfaz,
                            unidad,
                            grupo,
                            valor_defecto: valorDefecto,
                            ref_min: refMin,
                            ref_max: refMax,
                            ref_texto: refTexto,
                            obligatorio,
                            orden,
                            orden_render: ordenRender
                        });
                        return { changes: 1 };
                    }
                };
            }
            if (consulta === 'SELECT id FROM parametros_examen WHERE examen_id = ? AND codigo = ?') {
                return {
                    get(examenId, codigo) {
                        const parametro = parametros.get(examenId + ':' + codigo);
                        return parametro ? { id: parametro.id } : undefined;
                    }
                };
            }
            if (consulta.startsWith('SELECT COALESCE(MAX(orden), -1) + 1 AS siguiente FROM parametros_examen')) {
                return {
                    get(examenId) {
                        const ordenes = Array.from(parametros.values())
                            .filter((item) => item.examen_id === examenId)
                            .map((item) => item.orden);
                        return { siguiente: ordenes.length ? Math.max(...ordenes) + 1 : 0 };
                    }
                };
            }
            if (consulta.startsWith('SELECT COALESCE(MAX(orden_render), -1) + 1 AS siguiente FROM parametros_examen')) {
                return {
                    get(examenId) {
                        const ordenes = Array.from(parametros.values())
                            .filter((item) => item.examen_id === examenId)
                            .map((item) => item.orden_render);
                        return { siguiente: ordenes.length ? Math.max(...ordenes) + 1 : 0 };
                    }
                };
            }
            if (consulta.startsWith('INSERT INTO opciones_parametro')) {
                return { run() { return { changes: 1 }; } };
            }
            if (consulta.startsWith('UPDATE parametros_examen SET nombre = ?')) {
                return { run() { return { changes: 0 }; } };
            }
            if (consulta === 'SELECT 1 FROM opciones_parametro WHERE parametro_id = ? AND valor = ?') {
                return { get() { return undefined; } };
            }
            if (consulta.startsWith('SELECT COALESCE(MAX(orden), -1) + 1 AS siguiente FROM opciones_parametro')) {
                return { get() { return { siguiente: 0 }; } };
            }
            throw new Error('Consulta SQL no contemplada en la prueba: ' + consulta);
        },
        transaction(callback) {
            return callback;
        }
    };

    const cantidad = asegurarParametrosQuimicaPerfilVeinte(db, ROOT);
    const examen = examenes.get('quimica_sanguinea_perfil_veinte');
    const parametrosQuimica = Array.from(parametros.values());

    assert.equal(cantidad, 12);
    assert.equal(examen.nombre, 'Química Sanguínea');
    assert.equal(parametrosQuimica.length, 12);
    assert.equal(parametrosQuimica.find((item) => item.codigo === 'calcio').unidad, 'mg/dL');
});
