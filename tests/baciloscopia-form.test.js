'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const camposBk = {
    'bk-examen-solicitado': { value: '' },
    'bk-tipo-muestra': { value: '' },
    'bk-aspecto-macroscopico': { value: '' },
    'bk-metodo-tincion': { value: '' },
    'bk-grado-resultado': { value: '' },
    'bk-hallazgo-microscopico': { value: '' },
    'bk-interpretacion-clinica': { value: '' },
    'bk-observaciones': { value: '' },
    'bk-incluir-parametros-tecnicos': { checked: false }
};

global.window = global;
global.document = {
    getElementById(id) {
        return camposBk[id] || null;
    }
};

const BaciloscopiaBkModule = require('../public/js/forms/baciloscopia-form.js');

const escalaBkEsperada = {
    'Negativo (-)': [
        'No se observan BAAR en los 100 campos examinados.',
        'Ausencia de bacilos visibles; no descarta TB.'
    ],
    'Contable / Escaso': [
        '1 a 9 BAAR en 100 campos.',
        'Positividad baja; posible carga muy baja.'
    ],
    'Positivo (+)': [
        '10 a 99 BAAR en 100 campos.',
        'Infección activa probable.'
    ],
    'Positivo (++)': [
        '1 a 10 BAAR por campo en 50 campos.',
        'Positividad moderada; carga bacilar significativa.'
    ],
    'Positivo (+++)': [
        'Más de 10 BAAR por campo en 20 campos.',
        'Alta carga bacilar; paciente altamente contagioso.'
    ]
};

test('aplicarEscalaPositividadBk completa los cinco grados estandarizados', () => {
    Object.entries(escalaBkEsperada).forEach(([grado, esperado]) => {
        camposBk['bk-grado-resultado'].value = grado;
        const resultado = BaciloscopiaBkModule.aplicarEscalaPositividadBk(grado);
        assert.deepEqual(resultado, {
            hallazgoMicroscopico: esperado[0],
            interpretacionClinica: esperado[1]
        });
        assert.equal(camposBk['bk-hallazgo-microscopico'].value, esperado[0]);
        assert.equal(camposBk['bk-interpretacion-clinica'].value, esperado[1]);
    });
    assert.equal(BaciloscopiaBkModule.aplicarEscalaPositividadBk('no válido'), null);
});

test('construirObservacionesTecnicasBk añade parámetros una sola vez y permite omitirlos', () => {
    const observaciones = '*Muestra adecuada.';
    const conParametros = BaciloscopiaBkModule.construirObservacionesTecnicasBk(observaciones, true);
    assert.match(conParametros, /^\*Muestra adecuada\./);
    assert.match(conParametros, /\*Límite de detección: requiere una carga bacteriana mínima de 5\.000 a 10\.000 BAAR por mililitro de muestra para ser positiva\./);
    assert.match(conParametros, /\*Sensibilidad: baja \(oscila entre 40% y 80%\)/);
    assert.match(conParametros, /\*Especificidad: muy alta \(cercana al 100%\)/);
    assert.equal(
        BaciloscopiaBkModule.construirObservacionesTecnicasBk(conParametros, true),
        conParametros
    );
    const parametrosActualizados = BaciloscopiaBkModule.construirObservacionesTecnicasBk(
        '*Sensibilidad: texto desactualizado.',
        true
    );
    assert.equal((parametrosActualizados.match(/\*Sensibilidad:/g) || []).length, 1);
    assert.match(parametrosActualizados, /\*Sensibilidad: baja \(oscila entre 40% y 80%\)/);
    assert.equal(BaciloscopiaBkModule.construirObservacionesTecnicasBk(observaciones, false), observaciones);
});

test('obtenerDatosBk devuelve un objeto limpio para cada grado de positividad', () => {
    camposBk['bk-examen-solicitado'].value = 'Baciloscopía (BK / BAAR).';
    camposBk['bk-tipo-muestra'].value = 'Esputo (1ra muestra)';
    camposBk['bk-aspecto-macroscopico'].value = 'Mucopurulento';
    camposBk['bk-metodo-tincion'].value = 'Tinción de Ziehl-Neelsen';
    camposBk['bk-observaciones'].value = '*Nota manual.';
    camposBk['bk-incluir-parametros-tecnicos'].checked = false;

    Object.entries(escalaBkEsperada).forEach(([grado, esperado]) => {
        camposBk['bk-grado-resultado'].value = grado;
        BaciloscopiaBkModule.aplicarEscalaPositividadBk(grado);
        const datos = BaciloscopiaBkModule.obtenerDatosBk();
        assert.deepEqual(datos, {
            modulo: 'baciloscopia_bk',
            examenSolicitado: 'Baciloscopía (BK / BAAR).',
            tipoMuestra: 'Esputo (1ra muestra)',
            aspectoMacroscopico: 'Mucopurulento',
            metodoTincion: 'Tinción de Ziehl-Neelsen',
            gradoResultado: grado,
            hallazgoMicroscopico: esperado[0],
            interpretacionClinica: esperado[1],
            observaciones: '*Nota manual.',
            incluirParametrosTecnicos: false
        });
    });

    camposBk['bk-grado-resultado'].value = 'Contable / Escaso';
    camposBk['bk-hallazgo-microscopico'].value = '3 BAAR en 100 campos.';
    const datosEditados = BaciloscopiaBkModule.obtenerDatosBk();
    assert.equal(datosEditados.hallazgoMicroscopico, '3 BAAR en 100 campos.');

    camposBk['bk-incluir-parametros-tecnicos'].checked = true;
    const datosConParametros = BaciloscopiaBkModule.obtenerDatosBk();
    assert.equal(datosConParametros.observaciones, '*Nota manual.');
    assert.equal(datosConParametros.incluirParametrosTecnicos, true);
});

test('normalizarDatosBk restaura JSON y limita el objeto al contrato BK', () => {
    const datos = BaciloscopiaBkModule.normalizarDatosBk(JSON.stringify({
        modulo: 'incorrecto',
        examenSolicitado: 'BK',
        tipoMuestra: 'Orina',
        gradoResultado: 'Positivo (+)',
        observaciones: 'Nota.',
        incluirParametrosTecnicos: false,
        campoAjeno: 'ignorar'
    }));
    assert.deepEqual(datos, {
        modulo: 'baciloscopia_bk',
        examenSolicitado: 'BK',
        tipoMuestra: 'Orina',
        aspectoMacroscopico: '',
        metodoTincion: 'Tinción de Ziehl-Neelsen',
        gradoResultado: 'Positivo (+)',
        hallazgoMicroscopico: '',
        interpretacionClinica: '',
        observaciones: 'Nota.',
        incluirParametrosTecnicos: false
    });
});

test('el reporte BK escapa HTML y pagina automáticamente las observaciones', () => {
    const textoPDF = [];
    let paginas = 1;
    let encabezados = 0;
    const doc = {
        internal: {
            pageSize: {
                getWidth: () => 210,
                getHeight: () => 120
            }
        },
        setFillColor() {},
        setDrawColor() {},
        roundedRect() {},
        setFont() {},
        setFontSize() {},
        setTextColor() {},
        text(texto) {
            textoPDF.push(String(texto));
        },
        getTextWidth(texto) {
            return String(texto).length * 2;
        },
        splitTextToSize(texto, ancho) {
            const maximo = Math.max(1, Math.floor(ancho / 2));
            const lineas = [];
            for (let indice = 0; indice < String(texto).length; indice += maximo) {
                lineas.push(String(texto).slice(indice, indice + maximo));
            }
            return lineas;
        },
        addPage() {
            paginas += 1;
        },
        getNumberOfPages() {
            return paginas;
        }
    };

    const siguienteY = BaciloscopiaBkModule.renderizarReporteBkEnPDF(doc, {
        examenSolicitado: '<BK>',
        gradoResultado: 'Negativo (-)',
        hallazgoMicroscopico: 'No se observan BAAR.',
        interpretacionClinica: 'No descarta TB.',
        observaciones: 'Nota técnica. '.repeat(180),
        incluirParametrosTecnicos: false
    }, 112, () => {
        encabezados += 1;
        return 20;
    });

    assert.ok(paginas > 1);
    assert.equal(encabezados, paginas - 1);
    assert.ok(siguienteY < 120);
    assert.ok(textoPDF.includes('RESULTADO:'));
    assert.ok(textoPDF.includes('Negativo (-)'));
    const html = BaciloscopiaBkModule.renderizarReporteBkEnHTML({
        examenSolicitado: '<img src=x>',
        gradoResultado: 'Negativo (-)',
        incluirParametrosTecnicos: false
    });
    assert.ok(html.includes('&lt;img src=x&gt;'));
    assert.ok(!html.includes('<img src=x>'));
});
