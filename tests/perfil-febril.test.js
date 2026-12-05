'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const {
    asegurarPerfilFebril,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion
} = require('../database/migracion-catalogo');

const ROOT = path.resolve(__dirname, '..');
const MIEMBROS = [
    'hematologia_completa',
    'mono_test',
    'antigenos_febriles',
    'vsg',
    'asto',
    'examen_orina',
    'proteina_c_reactiva'
];

test('Perfil Febril contiene los siete exámenes mostrados', () => {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(ROOT));
    const perfil = dataset.perfiles.find((item) => item.id === 'perfil_febril');
    const miembros = dataset.perfilesExamenes
        .filter((item) => item.perfil_id === 'perfil_febril')
        .sort((a, b) => a.orden - b.orden);
    const monoTest = dataset.examenes.find((item) => item.id === 'mono_test');

    assert.ok(perfil);
    assert.equal(perfil.nombre, 'Perfil Febril');
    assert.deepEqual(miembros.map((item) => item.examen_id), MIEMBROS);
    assert.equal(monoTest.nombre, 'Mono Test');
    assert.equal(monoTest.tipo, 'seleccion_unica');
    assert.deepEqual(
        dataset.opcionesExamen
            .filter((item) => item.examen_id === 'mono_test')
            .sort((a, b) => a.orden - b.orden)
            .map((item) => item.valor),
        ['Positivo', 'Negativo']
    );
});

test('La migración agrega Mono Test al catálogo y sincroniza los miembros', () => {
    let miembros = [{ perfil_id: 'perfil_febril', examen_id: 'vsg' }];
    const examenesDisponibles = new Set(MIEMBROS.filter((id) => id !== 'mono_test'));
    let monoTestInsertado;
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta.startsWith('SELECT id FROM categorias_examenes')) {
                return { get() { return { id: 'inmunologia' }; } };
            }
            if (consulta.startsWith('INSERT INTO categorias_examenes')) return { run() {} };
            if (consulta === 'DELETE FROM opciones_examen WHERE examen_id = ?') {
                return { run() {} };
            }
            if (consulta.startsWith('INSERT INTO opciones_examen (')) {
                return { run() {} };
            }
            if (consulta.startsWith('INSERT INTO examenes')) {
                return {
                    run(examen) {
                        monoTestInsertado = examen;
                        examenesDisponibles.add(examen.id);
                    }
                };
            }
            if (consulta.startsWith('INSERT INTO perfiles (')) return { run() {} };
            if (consulta === 'SELECT 1 AS existe FROM examenes WHERE id = ?') {
                return {
                    get(examenId) {
                        return examenesDisponibles.has(examenId) ? { existe: 1 } : undefined;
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

    const cantidad = asegurarPerfilFebril(db, ROOT);
    const ids = miembros
        .filter((miembro) => miembro.perfil_id === 'perfil_febril')
        .sort((a, b) => a.orden - b.orden)
        .map((miembro) => miembro.examen_id);

    assert.equal(cantidad, MIEMBROS.length);
    assert.deepEqual(ids, MIEMBROS);
    assert.equal(monoTestInsertado.id, 'mono_test');
    assert.equal(monoTestInsertado.tipo, 'seleccion_unica');
    assert.equal(monoTestInsertado.categoria_id, 'inmunologia');
});

test('La inicialización sincroniza Perfil Febril y conserva Hematología como examen compuesto', () => {
    const inicializacion = fs.readFileSync(path.join(ROOT, 'database/examenes.js'), 'utf8');
    const orden = fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8');

    assert.match(inicializacion, /asegurarPerfilFebril\(db, raizProyecto\)/);
    assert.match(
        orden,
        /examenId === 'perfil_febril'[\s\S]*?examenPerfil\.id === 'hematologia_completa'/
    );
});
