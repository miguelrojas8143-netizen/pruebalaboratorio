'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const {
    asegurarCatalogoProteinas,
    asegurarPerfilHepatico,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion
} = require('../database/migracion-catalogo');

const ROOT = path.resolve(__dirname, '..');
const MIEMBROS = [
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
const NOMBRES = [
    'G.G.T.',
    'Proteínas Totales y Albúmina',
    'Bilirrubina Total y Fraccionada',
    'Fosfatasa Alcalina',
    'Transaminasas TGO',
    'Hematología Completa',
    'Transaminasas TGP',
    'Tiempo de Protrombina',
    'Triglicéridos',
    'Deshidrogenasa Láctica'
];

test('Perfil Hepático contiene solo los exámenes de la imagen', () => {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(ROOT));
    const perfil = dataset.perfiles.find((item) => item.id === 'perfil_hepatico');
    const miembros = dataset.perfilesExamenes
        .filter((item) => item.perfil_id === 'perfil_hepatico')
        .sort((a, b) => a.orden - b.orden);

    assert.ok(perfil);
    assert.equal(perfil.nombre, 'Perfil Hepático');
    assert.deepEqual(miembros.map((item) => item.examen_id), MIEMBROS);
    assert.equal(miembros.some((item) => item.examen_id === 'colesterol_total'), false);
    assert.deepEqual(
        MIEMBROS.map((id) => dataset.examenes.find((item) => item.id === id).nombre),
        NOMBRES
    );
    assert.deepEqual(
        dataset.parametros
            .filter((item) => item.examen_id === 'proteinas_totales_albumina')
            .map((item) => item.codigo),
        ['proteinas_totales', 'albumina', 'globulinas', 'relacion_ag']
    );
    const parametrosProteinas = dataset.parametros.filter(
        (item) => item.examen_id === 'proteinas_totales_albumina'
    );
    assert.equal(parametrosProteinas.find((item) => item.codigo === 'globulinas').tipo_interfaz, 'calculado');
    assert.equal(parametrosProteinas.find((item) => item.codigo === 'relacion_ag').tipo_interfaz, 'calculado_texto');
    assert.equal(
        parametrosProteinas.find((item) => item.codigo === 'relacion_ag').nombre,
        'Relación Albúmina/Globulina (A/G)'
    );

    const hematologia = miembros.find((item) => item.examen_id === 'hematologia_completa');
    assert.ok(hematologia);
    assert.equal(
        dataset.examenes.find((item) => item.id === hematologia.examen_id).tipo,
        'perfil'
    );
});

test('La migración sincroniza el Perfil Hepático en una base existente', () => {
    let miembros = [{ perfil_id: 'perfil_hepatico', examen_id: 'colesterol_total' }];
    const nombresActualizados = [];
    const examenesDisponibles = new Set(MIEMBROS);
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

    const cantidad = asegurarPerfilHepatico(db, ROOT);
    const ids = miembros
        .filter((miembro) => miembro.perfil_id === 'perfil_hepatico')
        .sort((a, b) => a.orden - b.orden)
        .map((miembro) => miembro.examen_id);

    assert.equal(cantidad, MIEMBROS.length);
    assert.deepEqual(ids, MIEMBROS);
    assert.deepEqual(nombresActualizados, MIEMBROS.map((id, indice) => [id, NOMBRES[indice]]));
});

test('El formulario de proteínas contiene los cuatro resultados relacionados', () => {
    const examenesGuardados = [];
    const parametrosGuardados = [];
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta.startsWith('SELECT id FROM categorias_examenes')) {
                return { get() { return { id: 'quimica_sanguinea' }; } };
            }
            if (consulta.startsWith('INSERT INTO categorias_examenes')) return { run() {} };
            if (consulta.startsWith('INSERT INTO examenes')) {
                return { run(examen) { examenesGuardados.push(examen); } };
            }
            if (consulta.startsWith('INSERT INTO parametros_examen')) {
                return { run(parametro) { parametrosGuardados.push(parametro); } };
            }
            throw new Error('Consulta SQL no contemplada en la prueba: ' + consulta);
        },
        transaction(callback) {
            return callback;
        }
    };

    asegurarCatalogoProteinas(db, ROOT);
    assert.ok(examenesGuardados.some((examen) => examen.id === 'proteinas_totales_albumina'));
    assert.deepEqual(
        parametrosGuardados
            .filter((parametro) => parametro.examen_id === 'proteinas_totales_albumina')
            .map((parametro) => parametro.codigo),
        ['proteinas_totales', 'albumina', 'globulinas', 'relacion_ag']
    );
});

test('Hematología Completa conserva su formulario detallado dentro del Perfil Hepático', () => {
    const orden = fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8');

    assert.match(
        orden,
        /examenId === 'perfil_hepatico'\)[\s\S]*?examenPerfil\.id === 'hematologia_completa'/
    );
    assert.match(
        fs.readFileSync(path.join(ROOT, 'database/examenes.js'), 'utf8'),
        /asegurarParametrosHematologia\(db, raizProyecto\)/
    );
});
