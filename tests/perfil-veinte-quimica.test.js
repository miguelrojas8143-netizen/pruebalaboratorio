'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const modulo = require('../public/js/perfil-veinte-quimica');
const {
    guardarExamenesPaciente,
    mapearExamenesGuardados
} = require('../database/examenes');

function crearExamen(id, resultado, referencia) {
    return { id, resultado: resultado || '', referencia: referencia || '' };
}

function crearDesdeCatalogo(id) {
    return { id, nombre: id, resultado: '' };
}

test('la vista de orden carga el agregador antes de orden.js', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../vistas/orden.html'), 'utf8');
    const agregador = html.indexOf('../public/js/perfil-veinte-quimica.js');
    const orden = html.indexOf('../public/js/orden.js');
    const catalogo = fs.readFileSync(path.resolve(__dirname, '../public/js/db-catalogo.js'), 'utf8');

    assert.notEqual(agregador, -1);
    assert.ok(agregador < orden);
    assert.match(catalogo, /'quimica_sanguinea_perfil_veinte'/);
});

test('agrupa Perfil Veinte y preserva valores, referencias y observaciones del preoperatorio', () => {
    const examenes = [
        crearExamen('hematologia_completa', '{}'),
        crearExamen('creatinina', '1.1', '0.6 - 1.2 mg/dL'),
        crearExamen('bioquimica_preoperatoria', JSON.stringify({
            glicemia_basal: '95',
            creatinina: '1.0',
            urea: '22',
            tiempo_protrombina: '12',
            tiempo_tromboplastina: '30',
            __observaciones: 'Muestra adecuada',
            __referencias: {
                glicemia_basal: '70 - 100 mg/dL',
                tiempo_protrombina: '11 - 13.5 seg'
            }
        })),
        crearExamen('trigliceridos', '150', '0 - 160 mg/dL')
    ];

    const resultado = modulo.agrupar(examenes, crearDesdeCatalogo, true);
    const quimica = resultado.find((examen) => examen.id === modulo.idCompuesto);
    const datos = JSON.parse(quimica.resultado);

    assert.equal(resultado.filter((examen) => examen.id === modulo.idCompuesto).length, 1);
    assert.equal(resultado.some((examen) => examen.id === 'bioquimica_preoperatoria'), false);
    assert.equal(resultado.some((examen) => examen.id === 'creatinina'), false);
    assert.equal(resultado.some((examen) => examen.id === 'trigliceridos'), false);
    assert.equal(datos.trigliceridos, '150');
    assert.equal(datos.creatinina, '1.1');
    assert.equal(datos.glicemia_basal, '95');
    assert.equal(datos.urea, '22');
    assert.equal(datos.__observaciones, 'Muestra adecuada');
    assert.equal(datos.__referencias.trigliceridos, '0 - 160 mg/dL');
    assert.equal(datos.__referencias.glicemia_basal, '70 - 100 mg/dL');
    assert.equal(resultado.find((examen) => examen.id === 'tiempo_protrombina').resultado, '12');
    assert.equal(resultado.find((examen) => examen.id === 'tiempo_protrombina').referencia, '11 - 13.5 seg');
    assert.equal(resultado.find((examen) => examen.id === 'tiempo_tromboplastina').resultado, '30');
    assert.equal(resultado.some((examen) => examen.id === 'hematologia_completa'), true);
});

test('no agrupa analitos de otros perfiles si Perfil Veinte no está activo', () => {
    const examenes = [crearExamen('glicemia_basal', '90'), crearExamen('creatinina', '1.0')];
    assert.deepEqual(modulo.agrupar(examenes, crearDesdeCatalogo, false), examenes);
});

test('un formulario químico existente absorbe analitos compartidos sin duplicarlos', () => {
    const examenes = [
        crearExamen(modulo.idCompuesto, JSON.stringify({ glicemia_basal: '88' })),
        crearExamen('glicemia_basal', '95'),
        crearExamen('urea', '20')
    ];

    const resultado = modulo.agrupar(examenes, crearDesdeCatalogo, false);
    const datos = JSON.parse(resultado[0].resultado);

    assert.deepEqual(resultado.map((examen) => examen.id), [modulo.idCompuesto]);
    assert.equal(datos.glicemia_basal, '88');
    assert.equal(datos.urea, '20');
});

test('la base de datos conserva las observaciones del formulario químico al cargarlo', () => {
    const parametros = [{
        codigo: 'glicemia_basal',
        examen_id: modulo.idCompuesto,
        nombre: 'Glicemia',
        unidad: 'mg/dL',
        orden: 0
    }];
    const filasGuardadas = [];
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta.startsWith('SELECT id, nombre, unidad, ref_min')) {
                return { all() { return []; } };
            }
            if (consulta.startsWith('SELECT codigo, examen_id, nombre, unidad, ref_min')) {
                return { all() { return parametros; } };
            }
            if (consulta.startsWith('SELECT codigo FROM parametros_examen WHERE examen_id = ?')) {
                return {
                    all(examenId) {
                        return parametros.filter((item) => item.examen_id === examenId);
                    }
                };
            }
            if (consulta === 'SELECT DISTINCT examen_id FROM parametros_examen') {
                return { all() { return [{ examen_id: modulo.idCompuesto }]; } };
            }
            if (consulta.startsWith('SELECT nombre FROM examenes WHERE id = ?')) {
                return { get() { return { nombre: 'Química Sanguínea' }; } };
            }
            if (consulta.startsWith('SELECT id, nombre FROM examenes WHERE LOWER(TRIM(nombre))')) {
                return { all() { return []; } };
            }
            if (consulta.startsWith('DELETE FROM paciente_examenes')) return { run() {} };
            if (consulta.startsWith('INSERT INTO paciente_examenes')) {
                return { run(...valores) { filasGuardadas.push(valores); } };
            }
            throw new Error('Consulta SQL no contemplada en la prueba: ' + consulta);
        },
        transaction(callback) {
            return callback;
        }
    };

    guardarExamenesPaciente(db, 'orden-veinte', [{
        id: modulo.idCompuesto,
        nombre: 'Química Sanguínea',
        resultado: {
            glicemia_basal: '92',
            __observaciones: 'Muestra revisada por bioanalista.'
        }
    }]);

    const cargados = mapearExamenesGuardados(db, filasGuardadas.map((fila) => ({
        orden_paciente: fila[0],
        nombre_examen: fila[1],
        resultado: fila[2],
        examen_id: fila[3],
        idresultado: fila[4],
        referencia: fila[5],
        grupo_perfil: fila[6]
    })));

    assert.equal(
        JSON.parse(cargados[0].resultado).__observaciones,
        'Muestra revisada por bioanalista.'
    );
    assert.equal(JSON.parse(cargados[0].resultado).glicemia_basal, '92');
});
