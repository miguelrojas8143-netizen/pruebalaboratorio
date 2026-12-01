'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const PerfilPreoperatorio = require('../public/js/perfil-preoperatorio');
const {
    asegurarCatalogoBioquimicaPreoperatoria,
    asegurarPerfilPreoperatorio,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion
} = require('../database/migracion-catalogo');

const ROOT = path.resolve(__dirname, '..');
const MIEMBROS_PREOPERATORIOS = [
    ['hematologia_completa', 'Hemograma completo'],
    ['uroanalisis', 'Examen general de orina'],
    ['tiempo_tromboplastina', 'Coagulación'],
    ['tipo_sanguineo_completo', 'Grupo sanguíneo'],
    ['tiempo_protrombina', 'Coagulación'],
    ['creatinina', 'Bioquímica sanguínea'],
    ['glicemia_basal', 'Bioquímica sanguínea'],
    ['urea', 'Bioquímica sanguínea'],
    ['hbsag', 'Serologías'],
    ['hiv', 'Serologías'],
    ['vdrl', 'Serologías']
];

test('La vista de orden carga el módulo preoperatorio antes de orden.js', () => {
    const html = fs.readFileSync(path.join(ROOT, 'vistas/orden.html'), 'utf8');
    const modulo = html.indexOf('../public/js/perfil-preoperatorio.js');
    const orden = html.indexOf('../public/js/orden.js');

    assert.notEqual(modulo, -1);
    assert.notEqual(orden, -1);
    assert.ok(modulo < orden);
});

test('Perfil Preoperatorio agrupa los exámenes existentes para agregarlos juntos', () => {
    let miembros = [{ perfil_id: 'perfil_preoperatorio', examen_id: 'tiempo_protrombina' }];
    const examenesDisponibles = new Set(MIEMBROS_PREOPERATORIOS.map(([id]) => id));
    const referencias = new Map([
        ['hbsag', ''],
        ['hiv', ''],
        ['vdrl', '']
    ]);
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta.startsWith('INSERT INTO perfiles (')) {
                return { run() {} };
            }
            if (consulta.startsWith('UPDATE examenes SET ref_texto = ?')) {
                return {
                    run(valor, examenId) {
                        if (referencias.get(examenId) === '') referencias.set(examenId, valor);
                    }
                };
            }
            if (consulta === 'SELECT 1 AS existe FROM examenes WHERE id = ?') {
                return { get(examenId) { return examenesDisponibles.has(examenId) ? { existe: 1 } : undefined; } };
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

    const cantidad = asegurarPerfilPreoperatorio(db, ROOT);
    const idsMiembros = miembros
        .filter((miembro) => miembro.perfil_id === 'perfil_preoperatorio')
        .sort((a, b) => a.orden - b.orden)
        .map((miembro) => miembro.examen_id);

    assert.equal(cantidad, MIEMBROS_PREOPERATORIOS.length);
    assert.deepEqual(idsMiembros, MIEMBROS_PREOPERATORIOS.map(([id]) => id));
    assert.deepEqual(
        miembros
            .filter((miembro) => miembro.perfil_id === 'perfil_preoperatorio')
            .sort((a, b) => a.orden - b.orden)
            .map((miembro) => miembro.grupo),
        MIEMBROS_PREOPERATORIOS.map(([, grupo]) => grupo)
    );
    assert.deepEqual(Array.from(referencias.values()), [
        'No reactivo',
        'No reactivo',
        'No reactivo'
    ]);
});

test('El formulario preoperatorio reúne los cinco analitos de la configuración interna', () => {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(ROOT));
    const perfil = dataset.perfiles.find((item) => item.id === 'perfil_preoperatorio');
    const miembros = dataset.perfilesExamenes
        .filter((item) => item.perfil_id === 'perfil_preoperatorio')
        .sort((a, b) => a.orden - b.orden);
    const parametros = dataset.parametros.filter((item) => item.examen_id === 'bioquimica_preoperatoria');

    assert.ok(perfil);
    assert.deepEqual(
        miembros.map((item) => item.examen_id),
        MIEMBROS_PREOPERATORIOS.map(([id]) => id)
    );
    assert.equal(parametros.length, 5);

    const vih = dataset.examenes.find((item) => item.id === 'hiv');
    assert.ok(vih);
    assert.equal(vih.tipo, 'seleccion_unica');

    const opcionesVih = dataset.opcionesExamen
        .filter((item) => item.examen_id === 'hiv')
        .sort((a, b) => a.orden - b.orden)
        .map((item) => item.valor);
    assert.deepEqual(opcionesVih, ['No reactivo', 'Reactivo', 'Indeterminado']);

    assert.deepEqual(parametros.slice(3).map((item) => item.grupo), [
        'Coagulación',
        'Coagulación'
    ]);
});

test('La migración conserva el formulario compuesto en catálogos existentes', () => {
    const parametrosGuardados = [];
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta.startsWith('SELECT id FROM categorias_examenes')) {
                return { get() { return { id: 'quimica_sanguinea' }; } };
            }
            if (consulta.startsWith('INSERT INTO categorias_examenes')) {
                return { run() {} };
            }
            if (consulta.startsWith('INSERT INTO examenes')) {
                return { run() {} };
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

    asegurarCatalogoBioquimicaPreoperatoria(db, ROOT);
    assert.equal(parametrosGuardados.length, 5);
    assert.equal(parametrosGuardados[0].codigo, 'glicemia_basal');
    assert.equal(parametrosGuardados[4].codigo, 'tiempo_tromboplastina');
});

test('Agrupa los resultados preoperatorios anteriores y conserva los demás exámenes', () => {
    const glicemia = {
        id: 'glicemia_basal',
        resultado: '92',
        referencia: '70 - 100',
        grupoPerfil: 'Bioquímica sanguínea'
    };
    const tp = {
        id: 'tiempo_protrombina',
        resultado: '12',
        grupoPerfil: 'Coagulación'
    };
    const uroanalisis = { id: 'uroanalisis', resultado: '{}' };

    const resultado = PerfilPreoperatorio.agruparBioquimicaPreoperatoria(
        [glicemia, tp, uroanalisis],
        () => ({ id: 'bioquimica_preoperatoria' })
    );
    const formulario = resultado.find((examen) => examen.id === 'bioquimica_preoperatoria');
    const valores = JSON.parse(formulario.resultado);

    assert.equal(resultado.length, 2);
    assert.equal(resultado[0].id, 'bioquimica_preoperatoria');
    assert.equal(resultado[1], uroanalisis);
    assert.equal(valores.glicemia_basal, '92');
    assert.equal(valores.tiempo_protrombina, '12');
    assert.equal(valores.__referencias.glicemia_basal, '70 - 100');
    assert.equal(formulario.grupoPerfil, 'Bioquímica y coagulación');
});

test('Actualiza el formulario existente sin reemplazar resultados ya ingresados', () => {
    const existente = {
        id: 'bioquimica_preoperatoria',
        resultado: JSON.stringify({ glicemia_basal: '88' })
    };
    const heredado = { id: 'glicemia_basal', resultado: '92' };
    const nuevo = { id: 'urea', resultado: '30' };

    const resultado = PerfilPreoperatorio.agruparBioquimicaPreoperatoria(
        [existente, heredado, nuevo],
        () => assert.fail('No debe crear un formulario duplicado')
    );
    const valores = JSON.parse(resultado[0].resultado);

    assert.equal(resultado.length, 1);
    assert.equal(valores.glicemia_basal, '88');
    assert.equal(valores.urea, '30');
});
