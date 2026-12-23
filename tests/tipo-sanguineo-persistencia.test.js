'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const {
    guardarExamenesPaciente,
    mapearExamenesGuardados
} = require('../database/examenes');

test('el grupo sanguíneo conserva observaciones al guardar y volver a leer', () => {
    const filas = [];
    const db = {
        prepare(sql) {
            if (sql.includes('DELETE FROM paciente_examenes')) {
                return { run() { filas.length = 0; } };
            }
            if (sql.includes('SELECT codigo FROM parametros_examen')) {
                return { all() { return []; } };
            }
            if (sql.includes('SELECT nombre FROM examenes WHERE id = ?')) {
                return { get() { return undefined; } };
            }
            if (sql.includes('SELECT id, nombre FROM examenes')) {
                return { all() { return []; } };
            }
            if (sql.includes('INSERT INTO paciente_examenes')) {
                return {
                    run(orden, nombre, resultado, examenId, idresultado, referencia, grupoPerfil) {
                        filas.push({
                            orden_paciente: orden,
                            nombre_examen: nombre,
                            resultado,
                            examen_id: examenId,
                            idresultado,
                            referencia,
                            grupo_perfil: grupoPerfil
                        });
                    }
                };
            }
            if (sql.includes('SELECT DISTINCT examen_id FROM parametros_examen')) {
                return { all() { return []; } };
            }
            throw new Error('Consulta SQL no contemplada en la prueba: ' + sql);
        },
        transaction(callback) {
            return callback;
        }
    };

    guardarExamenesPaciente(db, 'orden-001', [
        {
            id: 'grupo_sanguineo_abo',
            nombre: 'Grupo Sanguíneo ABO',
            resultado: 'O',
            observaciones: 'Muestra verificada.'
        },
        {
            id: 'factor_rh',
            nombre: 'Factor Rh',
            resultado: 'Positivo',
            observaciones: 'Muestra verificada.'
        }
    ]);

    const examenes = mapearExamenesGuardados(db, filas);

    assert.deepEqual(
        examenes.map(({ id, resultado, observaciones }) => ({ id, resultado, observaciones })),
        [
            { id: 'grupo_sanguineo_abo', resultado: 'O', observaciones: 'Muestra verificada.' },
            { id: 'factor_rh', resultado: 'Positivo', observaciones: 'Muestra verificada.' }
        ]
    );
});

test('un examen individual conserva sus observaciones al guardar y volver a leer', () => {
    const filas = [];
    const db = {
        prepare(sql) {
            if (sql.includes('DELETE FROM paciente_examenes')) {
                return { run() { filas.length = 0; } };
            }
            if (sql.includes('SELECT codigo FROM parametros_examen')) {
                return { all() { return []; } };
            }
            if (sql.includes('SELECT nombre FROM examenes WHERE id = ?')) {
                return { get() { return undefined; } };
            }
            if (sql.includes('SELECT id, nombre FROM examenes')) {
                return { all() { return []; } };
            }
            if (sql.includes('INSERT INTO paciente_examenes')) {
                return {
                    run(...valores) {
                        filas.push({
                            orden_paciente: valores[0],
                            nombre_examen: valores[1],
                            resultado: valores[2],
                            examen_id: valores[3],
                            idresultado: valores[4],
                            referencia: valores[5],
                            grupo_perfil: valores[6],
                            observaciones: sql.includes('observaciones') ? valores[7] : ''
                        });
                    }
                };
            }
            if (sql.includes('SELECT DISTINCT examen_id FROM parametros_examen')) {
                return { all() { return []; } };
            }
            throw new Error('Consulta SQL no contemplada en la prueba: ' + sql);
        },
        transaction(callback) {
            return callback;
        }
    };

    guardarExamenesPaciente(db, 'orden-001', [{
        id: 'tiempo_lee_white',
        nombre: 'Test Lee White',
        resultado: '12',
        referencia: '5 - 15',
        observaciones: 'Muestra coagulada correctamente.'
    }]);

    const examenes = mapearExamenesGuardados(db, filas);

    assert.deepEqual(
        examenes.map(({ id, resultado, referencia, observaciones }) => ({
            id, resultado, referencia, observaciones
        })),
        [{
            id: 'tiempo_lee_white',
            resultado: '12',
            referencia: '5 - 15',
            observaciones: 'Muestra coagulada correctamente.'
        }]
    );
});

test('el PDF recibe las observaciones del grupo sanguíneo cargadas desde la base', () => {
    const textosPdf = [];
    const documentoPdf = {
        internal: {
            pageSize: {
                getWidth() { return 210; },
                getHeight() { return 297; }
            }
        },
        setProperties() {},
        setTextColor() {},
        setFont() {},
        setFontSize() {},
        setDrawColor() {},
        setLineWidth() {},
        line() {},
        addPage() {},
        getNumberOfPages() { return 1; },
        getTextWidth(texto) { return String(texto).length; },
        splitTextToSize(texto) { return [String(texto)]; },
        text(texto) {
            textosPdf.push(...(Array.isArray(texto) ? texto : [texto]));
        }
    };
    const window = {
        BaciloscopiaBkModule: { esExamenBaciloscopiaBk() { return false; } },
        FrotisVaginalModule: { esExamenFrotisVaginal() { return false; } },
        detectarPerfilesPaciente() { return []; },
        jspdf: { jsPDF: function() { return documentoPdf; } }
    };
    const script = path.resolve(__dirname, '../public/js/pdf.js');
    vm.runInNewContext(fs.readFileSync(script, 'utf8'), { window }, { filename: script });

    const examenes = window.PdfReport.mapearExamenesParaPdf([
        {
            examen_id: 'grupo_sanguineo_abo',
            nombre_examen: 'Grupo Sanguíneo ABO',
            resultado: 'O',
            observaciones: 'Muestra verificada.'
        },
        {
            examen_id: 'factor_rh',
            nombre_examen: 'Factor Rh',
            resultado: 'Positivo',
            observaciones: 'Muestra verificada.'
        }
    ]);
    const payload = window.PdfReport.buildPayload({ examenes });

    assert.equal(payload.tipoSanguineo.observaciones, 'Muestra verificada.');
    assert.doesNotThrow(() => window.PdfReport.construirPDF(payload, null));
    assert.ok(textosPdf.includes('OBSERVACIONES'));
    assert.ok(textosPdf.includes('Muestra verificada.'));
});

test('el formulario persiste el texto escrito y la orden conserva observaciones cargadas', async () => {
    let datosGuardados;
    const campos = {
        tipoSanguineoObservaciones: { value: 'Nota escrita en el formulario.' },
        formularioTipoSanguineo: { style: {} }
    };
    const window = {
        examenesOrden: [
            { id: 'grupo_sanguineo_abo', resultado: 'O' },
            { id: 'factor_rh', resultado: 'Negativo' }
        ],
        pacienteActivo: { orden: '002' },
        determinarTipoSangre() {
            return { grupo: 'O', factorRh: 'Negativo' };
        },
        api: {
            async guardarPacienteExamenes(_orden, examenes) {
                datosGuardados = examenes;
                return { success: true };
            }
        },
        renderizarTablaExamenes() {},
        Notifications: { success() {}, error(mensaje) { throw new Error(mensaje); } }
    };
    const script = path.resolve(__dirname, '../public/js/tipo-sanguineo.js');
    vm.runInNewContext(fs.readFileSync(script, 'utf8'), {
        window,
        document: { getElementById(id) { return campos[id] || null; } }
    }, { filename: script });

    await window.guardarFormularioTipoSanguineo();

    assert.deepEqual(
        datosGuardados.map(({ id, observaciones }) => ({ id, observaciones })),
        [
            { id: 'grupo_sanguineo_abo', observaciones: 'Nota escrita en el formulario.' },
            { id: 'factor_rh', observaciones: 'Nota escrita en el formulario.' }
        ]
    );

    const orden = fs.readFileSync(path.resolve(__dirname, '../public/js/orden.js'), 'utf8');
    const vista = fs.readFileSync(path.resolve(__dirname, '../vistas/orden.html'), 'utf8');
    assert.match(orden, /observaciones: e\.observaciones \|\| ''/);
    assert.match(vista, /id="tipoSanguineoObservaciones"[^>]*oninput="determinarTipoSangre\(\)"/);
});
