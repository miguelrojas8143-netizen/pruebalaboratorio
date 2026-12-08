'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const {
    asegurarPerfilPediatrico,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion
} = require('../database/migracion-catalogo');

const ROOT = path.resolve(__dirname, '..');
const MIEMBROS = [
    'hematologia_completa',
    'creatinina',
    'glicemia_basal',
    'tipo_sanguineo_completo',
    'asto',
    'examen_heces',
    'examen_orina',
    'urea'
];

test('Perfil Pediátrico contiene los exámenes de la imagen', () => {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(ROOT));
    const perfil = dataset.perfiles.find((item) => item.id === 'perfil_pediatrico');
    const miembros = dataset.perfilesExamenes
        .filter((item) => item.perfil_id === 'perfil_pediatrico')
        .sort((a, b) => a.orden - b.orden);

    assert.ok(perfil);
    assert.equal(perfil.nombre, 'Perfil Pediátrico');
    assert.deepEqual(miembros.map((item) => item.examen_id), MIEMBROS);
    const sanguineo = miembros.find((item) => item.examen_id === 'tipo_sanguineo_completo');
    assert.ok(sanguineo);
    assert.equal(sanguineo.grupo, 'Grupo Sanguíneo y Factor Rh');
    assert.equal(
        dataset.examenes.find((item) => item.id === 'hematologia_completa').tipo,
        'perfil'
    );
});

test('Grupo sanguíneo se muestra una sola vez y fuera de Hematología', () => {
    const orden = fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8');
    assert.match(
        orden,
        /var examenesVisibles = window\.examenesOrden\.filter\(function\(examen\) \{\s*return !\(tieneTipoSanguineoCompleto && examen\.id === 'factor_rh'\);/
    );
    assert.match(orden, /examen\.grupoPerfil = 'Grupo Sanguíneo y Factor Rh'/);

    const perfiles = fs.readFileSync(path.join(ROOT, 'public/js/perfiles.js'), 'utf8');
    assert.match(perfiles, /grupo: 'Grupo Sanguíneo y Factor Rh'/);

    const modalPerfil = fs.readFileSync(path.join(ROOT, 'public/js/perfiles-modal.js'), 'utf8');
    assert.match(modalPerfil, /examenId === 'tipo_sanguineo_completo'/);
    assert.match(modalPerfil, /\['grupo_sanguineo_abo', 'factor_rh'\]/);

    const tipoSanguineo = fs.readFileSync(path.join(ROOT, 'public/js/tipo-sanguineo.js'), 'utf8');
    assert.match(tipoSanguineo, /grupo_sanguineo_abo/);
    assert.match(tipoSanguineo, /factor_rh/);
    assert.match(tipoSanguineo, /guardarPacienteExamenes/);
    assert.match(tipoSanguineo, /tipoSanguineoObservaciones/);
    assert.match(tipoSanguineo, /observacionesTexto/);

    const pdf = fs.readFileSync(path.join(ROOT, 'public/js/pdf.js'), 'utf8');
    assert.match(pdf, /tipo_sanguineo_completo/);
    assert.match(pdf, /datosTipoSanguineoGuardados\.observaciones/);
    assert.match(pdf, /escribirObservacionesBioanalista\(observacionesTipoSanguineo\)/);
});

test('La migración sincroniza el Perfil Pediátrico en una base existente', () => {
    let miembros = [{ perfil_id: 'perfil_pediatrico', examen_id: 'glicemia_basal' }];
    const nombresActualizados = [];
    const examenesDisponibles = new Set(MIEMBROS);
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta.startsWith('INSERT INTO perfiles (')) return { run() {} };
            if (consulta === 'SELECT 1 AS existe FROM examenes WHERE id = ?') {
                return { get(examenId) { return examenesDisponibles.has(examenId) ? { existe: 1 } : undefined; } };
            }
            if (consulta.startsWith('UPDATE examenes SET nombre = ?')) {
                return { run(nombre, examenId) { nombresActualizados.push([examenId, nombre]); } };
            }
            if (consulta === 'DELETE FROM perfiles_examenes WHERE perfil_id = ?') {
                return { run(perfilId) { miembros = miembros.filter((miembro) => miembro.perfil_id !== perfilId); } };
            }
            if (consulta.startsWith('INSERT INTO perfiles_examenes (')) {
                return { run(perfilId, examenId, orden, grupo) { miembros.push({ perfil_id: perfilId, examen_id: examenId, orden, grupo }); } };
            }
            throw new Error('Consulta SQL no contemplada en la prueba: ' + consulta);
        },
        transaction(callback) { return callback; }
    };

    const cantidad = asegurarPerfilPediatrico(db, ROOT);
    const ids = miembros
        .filter((miembro) => miembro.perfil_id === 'perfil_pediatrico')
        .sort((a, b) => a.orden - b.orden)
        .map((miembro) => miembro.examen_id);

    assert.equal(cantidad, MIEMBROS.length);
    assert.deepEqual(ids, MIEMBROS);
    assert.equal(nombresActualizados.length, MIEMBROS.length);
});

test('La orden expande el Perfil Pediátrico con hematología compuesta', () => {
    const orden = fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8');
    assert.ok(
        orden.includes("examenId === 'perfil_pediatrico'") &&
        orden.includes("examenPerfil.id === 'hematologia_completa'")
    );
});

test('El PDF imprime Heces y Orina como bloques consecutivos', () => {
    const pdf = fs.readFileSync(path.join(ROOT, 'public/js/pdf.js'), 'utf8');
    assert.ok(pdf.includes("tituloHeces = payload.heces.examenId"));
    assert.ok(pdf.includes("'EXAMEN DE ORINA'"));
    assert.ok(pdf.indexOf("tituloHeces = payload.heces.examenId") < pdf.indexOf("'EXAMEN DE ORINA'"));
    assert.ok(!pdf.includes('y + 12 > pageHeight - 30 && !hecesRendered'));
    assert.ok(pdf.includes('bloqueIndivisible: true'));
    assert.ok(pdf.includes('opciones.bloqueIndivisible === true'));
});

test('El arranque principal sincroniza el Perfil Pediátrico', () => {
    const examenes = fs.readFileSync(path.join(ROOT, 'database/examenes.js'), 'utf8');
    assert.ok(examenes.includes('asegurarPerfilPediatrico,'));
    assert.ok(
        examenes.includes('asegurarPerfilPediatrico(db, raizProyecto);')
    );
});
