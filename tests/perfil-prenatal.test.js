'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const {
    asegurarPerfilPrenatal,
    leerConfiguracionDesdeArchivos,
    normalizarConfiguracion
} = require('../database/migracion-catalogo');
const {
    guardarExamenesPaciente,
    mapearExamenesGuardados
} = require('../database/examenes');

const ROOT = path.resolve(__dirname, '..');
const MIEMBROS = [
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

test('Perfil Prenatal contiene los exámenes de la imagen', () => {
    const dataset = normalizarConfiguracion(leerConfiguracionDesdeArchivos(ROOT));
    const perfil = dataset.perfiles.find((item) => item.id === 'perfil_prenatal');
    const miembros = dataset.perfilesExamenes
        .filter((item) => item.perfil_id === 'perfil_prenatal')
        .sort((a, b) => a.orden - b.orden);

    assert.ok(perfil);
    assert.equal(perfil.nombre, 'Perfil Pre-Natal');
    assert.deepEqual(miembros.map((item) => item.examen_id), MIEMBROS);
    assert.equal(
        dataset.examenes.find((item) => item.id === 'hematologia_completa').tipo,
        'perfil'
    );
    assert.equal(
        dataset.examenes.find((item) => item.id === 'toxoplasmosis_igm_igg').tipo,
        'perfil'
    );
    const parametrosToxoplasmosis = dataset.parametros
        .filter((item) => item.examen_id === 'toxoplasmosis_igm_igg')
        .sort((a, b) => a.orden_render - b.orden_render);
    assert.deepEqual(parametrosToxoplasmosis.map((item) => item.codigo), ['toxoplasmosis_igg', 'toxoplasmosis_igm']);
    assert.deepEqual(parametrosToxoplasmosis.map((item) => item.tipo_interfaz), ['numerico', 'numerico']);
    assert.deepEqual(parametrosToxoplasmosis.map((item) => item.unidad), ['UI/mL', 'AU/mL']);
    assert.deepEqual(parametrosToxoplasmosis.map((item) => item.ref_texto), [
        '< 7.2 negativo / 7.2–8.7 dudoso / ≥ 8.8 positivo',
        '< 8.0 negativo / 8.0–9.9 dudoso / ≥ 10 positivo'
    ]);
    assert.equal(miembros.some((item) => item.examen_id === 'toxoplasmosis_igg'), false);
    assert.equal(miembros.some((item) => item.examen_id === 'toxoplasmosis_igm'), false);
});

test('La migración sincroniza el Perfil Prenatal en una base existente', () => {
    let miembros = [{ perfil_id: 'perfil_prenatal', examen_id: 'glicemia_basal' }];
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

    const cantidad = asegurarPerfilPrenatal(db, ROOT);
    const ids = miembros
        .filter((miembro) => miembro.perfil_id === 'perfil_prenatal')
        .sort((a, b) => a.orden - b.orden)
        .map((miembro) => miembro.examen_id);

    assert.equal(cantidad, MIEMBROS.length);
    assert.deepEqual(ids, MIEMBROS);
    assert.equal(nombresActualizados.length, MIEMBROS.length);
});

test('El grupo sanguíneo prenatal mantiene bloque unido y observa saltos de línea', () => {
    const pdf = fs.readFileSync(path.join(ROOT, 'public/js/pdf.js'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'public/css/pdf.css'), 'utf8');
    const tipo = fs.readFileSync(path.join(ROOT, 'public/js/tipo-sanguineo.js'), 'utf8');

    assert.match(pdf, /altoBloqueTipoSanguineo/);
    assert.match(pdf, /observacionesTipoSanguineo\.split/);
    assert.match(pdf, /escribirObservacionesBioanalista\(observacionesTipoSanguineo\)/);
    assert.match(css, /\.tipo-sanguineo-bloque/);
    assert.match(tipo, /replace\(\/\\r\\n\/g/);
    assert.match(tipo, /__observaciones/);
    assert.match(pdf, /observacionesTipoNormalizadas/);
    assert.match(pdf, /examenGrupoSanguineo && examenGrupoSanguineo\.observaciones/);
    assert.match(pdf, /incluyeGrupoSanguineo/);
    assert.match(pdf, /!!tipoSanguineo \|\| examenesNormales\.length > 0/);
});

test('La impresión cuenta ABO y Rh aunque no haya otros exámenes normales', () => {
    const orden = fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8');
    const pdf = fs.readFileSync(path.join(ROOT, 'public/js/pdf.js'), 'utf8');
    assert.match(orden, /String\(abo\.resultado/);
    assert.match(orden, /String\(rh\.resultado/);
    assert.match(pdf, /incluyeGrupoSanguineo/);
    assert.match(pdf, /!!tipoSanguineo/);
    const reporte = fs.readFileSync(path.join(ROOT, 'public/js/reporte.js'), 'utf8');
    assert.match(reporte, /observacionTipoSanguineo/);
    assert.match(reporte, /datosTipo\.observaciones/);
});

test('El perfil prenatal conserva hematología como formulario compuesto', () => {
    const orden = fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8');
    assert.ok(
        orden.includes("examenId === 'perfil_prenatal'") &&
        orden.includes("examenPerfil.id === 'hematologia_completa'")
    );
});

test('El guardado del perfil prenatal conserva los resultados y observaciones de Toxoplasmosis', () => {
    const filasGuardadas = [];
    const parametros = [
        { codigo: 'toxoplasmosis_igg' },
        { codigo: 'toxoplasmosis_igm' }
    ];
    const db = {
        prepare(sql) {
            const consulta = sql.replace(/\s+/g, ' ').trim();
            if (consulta.startsWith('SELECT codigo FROM parametros_examen')) {
                return { all() { return parametros; } };
            }
            if (consulta.startsWith('SELECT nombre FROM examenes')) {
                return { get() { return { nombre: 'Toxoplasmosis (IgG/IgM)' }; } };
            }
            if (consulta.startsWith('SELECT id, nombre FROM examenes')) {
                return { all() { return []; } };
            }
            if (consulta.startsWith('SELECT DISTINCT examen_id FROM parametros_examen')) {
                return { all() { return [{ examen_id: 'toxoplasmosis_igm_igg' }]; } };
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

    guardarExamenesPaciente(db, 'orden-prenatal', [{
        id: 'toxoplasmosis_igm_igg',
        nombre: 'Toxoplasmosis (IgG/IgM)',
        resultado: {
            toxoplasmosis_igg: '9',
            toxoplasmosis_igm: '2',
            __observaciones: 'Muestra revisada por bioanalista.'
        }
    }]);

    assert.deepEqual(
        filasGuardadas.map((fila) => [fila[4], fila[2]]),
        [
            ['__observaciones', 'Muestra revisada por bioanalista.'],
            ['toxoplasmosis_igg', '9'],
            ['toxoplasmosis_igm', '2']
        ]
    );

    const examenesCargados = mapearExamenesGuardados(db, filasGuardadas.map((fila) => ({
        orden_paciente: fila[0],
        nombre_examen: fila[1],
        resultado: fila[2],
        examen_id: fila[3],
        idresultado: fila[4],
        referencia: fila[5],
        grupo_perfil: fila[6]
    })));
    const toxoplasmosis = examenesCargados.find((examen) => examen.id === 'toxoplasmosis_igm_igg');
    assert.equal(
        JSON.parse(toxoplasmosis.resultado).__observaciones,
        'Muestra revisada por bioanalista.'
    );
});
