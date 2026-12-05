'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const {
    asegurarPerfilVeinte,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion
} = require('../database/migracion-catalogo');

const ROOT = path.resolve(__dirname, '..');
const MIEMBROS = [
    'hematologia_completa',
    'trigliceridos',
    'colesterol_total',
    'colesterol_hdl',
    'colesterol_ldl',
    'glicemia_basal',
    'calcio',
    'fosforo',
    'acido_urico',
    'creatinina',
    'urea',
    'tgo',
    'tgp',
    'examen_orina',
    'examen_heces'
];
const GRUPOS = [
    'Hematología Completa',
    'Triglicéridos',
    'Colesterol Total y Fraccionado',
    'Colesterol Total y Fraccionado',
    'Colesterol Total y Fraccionado',
    'Glicemia',
    'Calcio - Fósforo',
    'Calcio - Fósforo',
    'Ácido Úrico',
    'Creatinina',
    'Urea',
    'TGO y TGP',
    'TGO y TGP',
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
    assert.match(codigo, /asegurarPerfilVeinte\(db, raizProyecto\)/);
});
