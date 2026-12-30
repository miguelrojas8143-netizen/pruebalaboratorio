'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const PDF_REPORT = path.resolve(__dirname, '../public/js/pdf.js');
const FSP_FORM = path.resolve(__dirname, '../public/js/forms/frotis-sangre-periferica-form.js');

function cargarPdfReport(window = {}, document) {
    vm.runInNewContext(fs.readFileSync(PDF_REPORT, 'utf8'), { window, document }, { filename: PDF_REPORT });
    return window.PdfReport;
}

test('separa criterios de referencia y agrega la unidad a cada criterio numérico', () => {
    const pdfReport = cargarPdfReport();

    assert.equal(
        pdfReport.formatearReferencia(
            '3-15: Normal / 16-25: Regular / 26: Exagerado',
            'mg/dL'
        ),
        '- 3-15 mg/dL: Normal\n- 16-25 mg/dL: Regular\n- 26 mg/dL: Exagerado'
    );
});

test('conserva unidades ya escritas y renderiza los criterios en líneas separadas', () => {
    const pdfReport = cargarPdfReport();
    const html = pdfReport.renderTablaParametrosDom(
        '',
        {
            General: [{
                nombre: 'Resultado',
                resultado: '10',
                unidad: 'mg/dL',
                refTexto: '3-15 mg/dL: Normal / 16-25 mg/dL: Regular'
            }]
        },
        ['General']
    );

    assert.match(html, /- 3-15 mg\/dL: Normal<br>- 16-25 mg\/dL: Regular/);
    assert.doesNotMatch(html, /mg\/dL mg\/dL/);
});

test('el payload conserva las observaciones y omite la interpretación automática de Toxoplasmosis', () => {
    const window = {
        App: {
            examenesDetallados: {
                toxoplasmosis_igm_igg: {
                    nombre: 'Toxoplasmosis (IgG/IgM)',
                    items: [
                        { id: 'toxoplasmosis_igg', nombre: 'Toxoplasmosis IgG', unidad: 'UI/mL', refMin: 0, refMax: 7.2, refTexto: '< 7.2 negativo', area: 'Inmunología' },
                        { id: 'toxoplasmosis_igm', nombre: 'Toxoplasmosis IgM', unidad: 'AU/mL', refMin: 0, refMax: 8, refTexto: '< 8 negativo', area: 'Inmunología' }
                    ]
                }
            }
        },
        BaciloscopiaBkModule: { esExamenBaciloscopiaBk() { return false; } },
        FrotisVaginalModule: { esExamenFrotisVaginal() { return false; } },
        normalizarExamen(examen) { return examen; },
        detectarPerfilesPaciente() { return []; }
    };
    const pdfReport = cargarPdfReport(window);
    const payload = pdfReport.buildPayload({
        nombre: 'Paciente',
        edad: 30,
        examenes: [{
            id: 'toxoplasmosis_igm_igg',
            nombre: 'Toxoplasmosis (IgG/IgM)',
            tipo: 'perfil',
            resultado: JSON.stringify({
                toxoplasmosis_igg: '5',
                toxoplasmosis_igm: '12',
                __observaciones: 'Muestra verificada por bioanalista.'
            })
        }]
    });

    assert.equal(Object.hasOwn(payload, 'toxoplasmosisInterpretacion'), false);
    assert.equal(payload.toxoplasmosisObservaciones, 'Muestra verificada por bioanalista.');
});

test('el payload del FSP omite el JSON genérico y conserva solo resultados escritos', () => {
    const window = {
        App: {},
        BaciloscopiaBkModule: { esExamenBaciloscopiaBk() { return false; } },
        FrotisVaginalModule: { esExamenFrotisVaginal() { return false; } },
        normalizarExamen(examen) { return examen; },
        detectarPerfilesPaciente() { return []; }
    };
    vm.runInNewContext(
        fs.readFileSync(FSP_FORM, 'utf8'),
        { window, document: {}, console },
        { filename: FSP_FORM }
    );
    const pdfReport = cargarPdfReport(window);
    const datosFsp = {
        modulo: 'frotis_sangre_periferica',
        serieRoja: { cantidad: 'Abundantes 3+', tamano: 'Pequeños', coloracion: 'Hipocrómicos', forma: 'Ovalados', madurez: 'Maduros' },
        serieBlanca: { cantidad: 'Escasos 1+', morfologia: 'Conservada', madurez: 'Maduros' },
        seriePlaquetaria: { cantidad: 'Adecuadas 2+', tamano: 'Normales', morfologia: 'Conservada' },
        observaciones: ''
    };
    const paciente = {
        nombre: 'Paciente',
        edad: 30,
        examenes: [{
            id: 'frotis_sangre',
            nombre: 'Frotis de Sangre Periférica',
            area: 'Hematología',
            tipo: 'texto',
            resultado: JSON.stringify(datosFsp)
        }]
    };
    const payload = pdfReport.buildPayload(paciente);

    assert.equal(payload.frotisSangre.serieRoja.cantidad, 'Abundantes 3+');
    assert.equal(payload.secciones.length, 0);
    assert.equal(payload.hayResultados, true);

    paciente.examenes[0].resultado = JSON.stringify({
        modulo: 'frotis_sangre_periferica',
        serieRoja: {},
        serieBlanca: {},
        seriePlaquetaria: {},
        observaciones: ''
    });
    const payloadVacio = pdfReport.buildPayload(paciente);
    assert.equal(payloadVacio.frotisSangre, null);
    assert.equal(payloadVacio.hayResultados, false);
});

test('hematología completa imprime Glóbulos Rojos en x10⁶/µL y acerca sus columnas', () => {
    const elementos = {};
    const document = {
        getElementById(id) {
            if (!elementos[id]) {
                elementos[id] = {
                    style: {},
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            }
            return elementos[id];
        },
        createElement() {
            return {
                children: [],
                appendChild(child) { this.children.push(child); }
            };
        }
    };
    const window = {
        App: {
            examenesDetallados: {
                hematologia_completa: {
                    nombre: 'Hematología Completa',
                    items: [
                        { id: 'globulos_rojos', nombre: 'Glóbulos Rojos', unidad: 'x10³/µL', refMin: 4.5, refMax: 5.5 },
                        { id: 'hemoglobina', nombre: 'Hemoglobina', unidad: 'g/dL', refMin: 12, refMax: 18 }
                    ]
                }
            }
        },
        BaciloscopiaBkModule: { esExamenBaciloscopiaBk() { return false; } },
        FrotisVaginalModule: { esExamenFrotisVaginal() { return false; } },
        normalizarExamen(examen) { return examen; },
        detectarPerfilesPaciente() { return []; },
        separarVSG(examenes) { return { vsg: [], otros: examenes }; }
    };
    const pdfReport = cargarPdfReport(window, document);
    const payload = pdfReport.buildPayload({
        nombre: 'Paciente',
        edad: 30,
        examenes: [{
            id: 'hematologia_completa',
            tipo: 'perfil',
            resultado: JSON.stringify({ globulos_rojos: '3.1', hemoglobina: '11.7' })
        }]
    });

    const filas = payload.secciones[0].subareas[0].rows;
    assert.equal(filas[0].unidad, 'x10⁶/µL');
    assert.equal(filas[0].id, 'globulos_rojos');

    pdfReport.renderDom(payload);
    const html = elementos.contenedorResultados.children[0].innerHTML;
    assert.match(html, /class="table table-bordered tabla-hematologia-completa"/);
    assert.match(html, /<th width="30%">Parámetro<\/th>/);
    assert.match(html, /<th width="18%">Resultado<\/th><th width="12%">Unidad<\/th><th width="40%">Valores de Referencia<\/th>/);
});

test('el reporte imprime y escapa observaciones de exámenes individuales', () => {
    const elementos = {};
    const document = {
        getElementById(id) {
            if (!elementos[id]) {
                elementos[id] = {
                    style: {},
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            }
            return elementos[id];
        },
        createElement() {
            return {
                children: [],
                appendChild(child) { this.children.push(child); }
            };
        }
    };
    const window = {
        App: { examenesDetallados: {} },
        BaciloscopiaBkModule: { esExamenBaciloscopiaBk() { return false; } },
        FrotisVaginalModule: { esExamenFrotisVaginal() { return false; } },
        normalizarExamen(examen) { return examen; },
        detectarPerfilesPaciente() { return []; }
    };
    const pdfReport = cargarPdfReport(window, document);
    const payload = pdfReport.buildPayload({
        nombre: 'Paciente',
        examenes: [{
            id: 'tiempo_lee_white',
            nombre: 'Test Lee White',
            area: 'Coagulación',
            resultado: '12',
            unidad: 'min',
            refMin: 5,
            refMax: 15,
            observaciones: 'Muestra <revisada>.'
        }]
    });

    pdfReport.renderDom(payload);

    const html = elementos.contenedorResultados.children[0].innerHTML;
    assert.match(html, /Observaciones:<\/strong> Muestra &lt;revisada&gt;\./);
});

test('el reporte de Antígenos Febriles imprime y escapa sus observaciones', () => {
    const elementos = {};
    const document = {
        getElementById(id) {
            if (!elementos[id]) {
                elementos[id] = {
                    style: {},
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            }
            return elementos[id];
        },
        createElement() {
            return {
                children: [],
                appendChild(child) { this.children.push(child); }
            };
        }
    };
    const window = {
        App: { examenesDetallados: {} },
        BaciloscopiaBkModule: { esExamenBaciloscopiaBk() { return false; } },
        FrotisVaginalModule: { esExamenFrotisVaginal() { return false; } },
        normalizarExamen(examen) { return examen; },
        detectarPerfilesPaciente() { return []; }
    };
    const pdfReport = cargarPdfReport(window, document);
    const payload = pdfReport.buildPayload({
        nombre: 'Paciente',
        examenes: [{
            id: 'antigenos_febriles',
            nombre: 'Antígenos Febriles (Widal)',
            resultado: JSON.stringify({
                antigenos: [{ nombre: 'Tífico O', resultado: '1:80', referencia: 'Negativo' }]
            }),
            observaciones: 'Muestra <revisada>.'
        }]
    });

    pdfReport.renderDom(payload);

    const html = elementos.contenedorResultados.children[0].innerHTML;
    assert.match(html, /OBSERVACIONES/);
    assert.match(html, /Muestra &lt;revisada&gt;\./);
});

test('la vista del reporte de Toxoplasmosis muestra solo observaciones, sin interpretación automática', () => {
    const elementos = {};
    const document = {
        getElementById(id) {
            if (!elementos[id]) {
                elementos[id] = {
                    style: {},
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            }
            return elementos[id];
        },
        createElement() {
            return {
                children: [],
                appendChild(child) { this.children.push(child); }
            };
        }
    };
    const pdfReport = cargarPdfReport({}, document);

    pdfReport.renderDom({
        header: { nombre: '', cedula: '', edad: '', sexo: '', telefono: '', orden: '', fechaEmision: '', perfiles: [] },
        secciones: [{
            nombre: 'Inmunología',
            subareas: [{
                rows: [
                    { nombre: 'Toxoplasmosis IgG', texto: '6', unidad: 'UI/mL', refTexto: '< 7.2 negativo' },
                    { nombre: 'Toxoplasmosis IgM', texto: '5', unidad: 'AU/mL', refTexto: '< 8 negativo' }
                ]
            }]
        }],
        refAdaptadas: false,
        categoriaRef: '',
        toxoplasmosisObservaciones: 'Muestra verificada por bioanalista.',
        antigenosFebriles: [],
        tipoSanguineo: null,
        urocultivo: null,
        hemocultivo: null,
        cultivoSecreciones: null,
        baciloscopia: null,
        antibiograma: null,
        heces: null,
        uro: null
    });

    const html = elementos.contenedorResultados.children[0].innerHTML;
    assert.match(html, /OBSERVACIONES/);
    assert.match(html, /Muestra verificada por bioanalista\./);
    assert.doesNotMatch(html, /Interpretación automática|Infección pasada|No inmune/);
    assert.doesNotMatch(html, /<th[^>]*>Interpretación<\/th>/);
});

test('el payload conserva las observaciones de Química Sanguínea', () => {
    const window = {
        App: {
            examenesDetallados: {
                quimica_sanguinea_perfil_veinte: {
                    nombre: 'Química Sanguínea',
                    items: [
                        { id: 'glicemia_basal', nombre: 'Glicemia', unidad: 'mg/dL', refMin: 70, refMax: 100, area: 'Química Sanguínea' }
                    ]
                }
            }
        },
        BaciloscopiaBkModule: { esExamenBaciloscopiaBk() { return false; } },
        FrotisVaginalModule: { esExamenFrotisVaginal() { return false; } },
        normalizarExamen(examen) { return examen; },
        detectarPerfilesPaciente() { return []; }
    };
    const pdfReport = cargarPdfReport(window);
    const payload = pdfReport.buildPayload({
        nombre: 'Paciente',
        examenes: [{
            id: 'quimica_sanguinea_perfil_veinte',
            nombre: 'Química Sanguínea',
            tipo: 'perfil',
            resultado: JSON.stringify({
                glicemia_basal: '92',
                __observaciones: 'Muestra adecuada para análisis.'
            })
        }]
    });

    assert.equal(payload.quimicaSanguineaObservaciones, 'Muestra adecuada para análisis.');
    assert.ok(payload.secciones.some((seccion) =>
        seccion.subareas.some((subarea) => subarea.rows.some((fila) => fila.nombre === 'Glicemia'))
    ));
});

test('el PDF agrupa Toxoplasmosis y mantiene alineadas sus referencias', () => {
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
        splitTextToSize(texto) { return String(texto).split('\n'); },
        text(texto, x, y) {
            textosPdf.push({ texto, x, y });
        }
    };
    const window = {
        jspdf: { jsPDF: function() { return documentoPdf; } }
    };
    vm.runInNewContext(fs.readFileSync(PDF_REPORT, 'utf8'), { window }, { filename: PDF_REPORT });
    const pdfReport = window.PdfReport;
    const payload = {
        header: {
            nombre: 'Paciente',
            cedula: '1',
            edad: '30 años',
            sexo: 'Femenino',
            telefono: '000',
            orden: '001',
            fechaEmision: 'Hoy'
        },
        secciones: [{
            nombre: 'Inmunología',
            subareas: [{
                rows: [
                    {
                        nombre: 'Toxoplasmosis IgG',
                        texto: '6',
                        unidad: 'UI/mL',
                        refTexto: pdfReport.formatearReferencia(
                            '< 7.2 negativo / 7.2–8.7 dudoso / ≥ 8.8 positivo',
                            'UI/mL'
                        )
                    },
                    {
                        nombre: 'Toxoplasmosis IgM',
                        texto: '5',
                        unidad: 'AU/mL',
                        refTexto: pdfReport.formatearReferencia(
                            '< 8.0 negativo / 8.0–9.9 dudoso / ≥ 10 positivo',
                            'AU/mL'
                        )
                    }
                ]
            }]
        }, {
            nombre: 'Química Sanguínea',
            subareas: [{
                rows: [
                    {
                        nombre: 'Creatinina',
                        texto: '4',
                        unidad: 'mg/dL',
                        refTexto: '0.655 - 1.2'
                    },
                    {
                        nombre: 'Transaminasas TGO',
                        texto: '40',
                        unidad: 'U/L',
                        refTexto: '5 - 40'
                    }
                ]
            }]
        }, {
            nombre: 'Hematología',
            subareas: [{
                rows: [{
                    id: 'globulos_rojos',
                    nombre: 'Glóbulos Rojos',
                    texto: '6',
                    unidad: 'x10⁶/µL',
                    refTexto: '4.5 - 5.5 x10⁶/µL',
                    indicador: 'bajo'
                }, {
                    id: 'hemoglobina',
                    nombre: 'Hemoglobina',
                    texto: '12',
                    unidad: 'g/dL',
                    refTexto: '12 - 18 g/dL'
                }]
            }]
        }, {
            nombre: 'Coagulación',
            subareas: [{
                rows: [{
                    nombre: 'Test Lee White',
                    texto: '12',
                    unidad: 'min',
                    refTexto: '5 - 15 min',
                    observaciones: 'Muestra <verificada>.'
                }]
            }]
        }],
        antigenosFebriles: [],
        toxoplasmosisInterpretacion: 'Interpretación automática de la prueba.',
        toxoplasmosisObservaciones: 'Nota escrita por el bioanalista.',
        quimicaSanguineaObservaciones: 'Muestra revisada por el bioanalista.'
    };

    pdfReport.construirPDF(payload, null);

    const textos = textosPdf.map(({ texto }) => Array.isArray(texto) ? texto.join('\n') : texto);
    assert.ok(textos.includes('VALORES DE REFERENCIA'));
    assert.equal(textos.filter((texto) => texto === 'Toxoplasmosis').length, 2);
    assert.ok(textos.includes('IgG 6 UI/mL'), JSON.stringify(textos));
    assert.ok(textos.includes('IgM 5 AU/mL'), JSON.stringify(textos));
    assert.ok(textos.includes('- < 7.2 UI/mL negativo\n- 7.2–8.7 UI/mL dudoso\n- ≥ 8.8 UI/mL positivo'));
    assert.ok(textos.includes('- < 8.0 AU/mL negativo\n- 8.0–9.9 AU/mL dudoso\n- ≥ 10 AU/mL positivo'));
    assert.ok(!textos.includes('INTERPRETACIÓN AUTOMÁTICA'));
    assert.ok(!textos.includes('Interpretación automática de la prueba.'));
    assert.ok(!textos.includes('Infección pasada (inmune).'));
    assert.ok(textos.includes('OBSERVACIONES'));
    assert.ok(textos.includes('Nota escrita por el bioanalista.'));
    assert.ok(textos.some((texto) => texto.includes('Observaciones: Muestra <verificada>.')));
    assert.ok(textos.includes('0.655 - 1.2 mg/dL'));
    assert.ok(textos.includes('5 - 40 U/L'));
    assert.ok(textos.includes('OBSERVACIONES'));
    assert.ok(textos.includes('Muestra revisada por el bioanalista.'));

    const resultadoHematies = textosPdf.find(({ texto }) => texto === '6 x10');
    const exponenteHematies = textosPdf.find(({ texto, x, y }) =>
        texto === '6' && resultadoHematies && x === resultadoHematies.x + 5 && y < resultadoHematies.y
    );
    assert.ok(resultadoHematies);
    assert.equal(resultadoHematies.x, 76);
    const resultadoHemoglobina = textosPdf.find(({ texto }) =>
        (Array.isArray(texto) ? texto.join('\n') : texto) === '12 g/dL'
    );
    assert.equal(resultadoHemoglobina.x, resultadoHematies.x);
    assert.ok(exponenteHematies);
    assert.ok(textos.includes('/µL'));

    const encabezadoReferencia = textosPdf.find(({ texto }) => texto === 'VALORES DE REFERENCIA');
    assert.equal(encabezadoReferencia.x, 108);
});
