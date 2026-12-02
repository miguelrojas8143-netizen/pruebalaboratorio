'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const {
    asegurarPerfilReumatoide,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion
} = require('../database/migracion-catalogo');
const PerfilReumatoide = require('../public/js/perfil-reumatoide');

const ROOT = path.resolve(__dirname, '..');
const MIEMBROS = [
    'hematologia_completa',
    'factor_reumatoide',
    'vsg',
    'vdrl',
    'proteina_c_reactiva',
    'asto',
    'acido_urico'
];

test('Perfil Reumatoide contiene los siete exámenes definidos', () => {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(ROOT));
    const perfil = dataset.perfiles.find((item) => item.id === 'perfil_reumatoide');
    const miembros = dataset.perfilesExamenes
        .filter((item) => item.perfil_id === 'perfil_reumatoide')
        .sort((a, b) => a.orden - b.orden);

    assert.ok(perfil);
    assert.equal(perfil.nombre, 'Perfil Reumatoide');
    assert.deepEqual(miembros.map((item) => item.examen_id), MIEMBROS);
});

test('La migración sincroniza el Perfil Reumatoide en una base existente', () => {
    let miembros = [{ perfil_id: 'perfil_reumatoide', examen_id: 'vdrl' }];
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

    const cantidad = asegurarPerfilReumatoide(db, ROOT);
    const ids = miembros
        .filter((miembro) => miembro.perfil_id === 'perfil_reumatoide')
        .sort((a, b) => a.orden - b.orden)
        .map((miembro) => miembro.examen_id);

    assert.equal(cantidad, MIEMBROS.length);
    assert.deepEqual(ids, MIEMBROS);
});

test('El perfil mantiene Hematología completa, referencias adaptadas y VDRL cualitativo', () => {
    const examenes = MIEMBROS.map((id) => ({
        id,
        grupoPerfil: 'Perfil Reumatoide',
        refMin: 0,
        refMax: 200
    }));

    PerfilReumatoide.aplicarConfiguracion(examenes, { edad: 62, sexo: 'F' });

    const vsg = examenes.find((examen) => examen.id === 'vsg');
    const vdrl = examenes.find((examen) => examen.id === 'vdrl');
    assert.equal(vsg.refTexto, 'Mujeres >50: aprox. <30 mm/h. Verificar referencia del laboratorio.');
    assert.equal(vsg.refMin, null);
    assert.equal(vsg.refMax, null);
    assert.equal(vdrl.tipo, 'seleccion_unica');
    assert.deepEqual(vdrl.opciones, ['No reactivo', 'Reactivo']);
    assert.equal(vdrl.refTexto, 'No reactivo');
    assert.equal(PerfilReumatoide.esPruebaConReferenciaConfigurable(vsg), true);

    const orden = fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8');
    assert.match(orden, /examenId === 'perfil_reumatoide'\)[\s\S]*?examenPerfil\.id === 'hematologia_completa'/);

    const vistaOrden = fs.readFileSync(path.join(ROOT, 'vistas/orden.html'), 'utf8');
    assert.match(vistaOrden, /perfil-reumatoide\.js[\s\S]*?orden\.js/);
});
