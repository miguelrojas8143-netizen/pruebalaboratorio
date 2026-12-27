'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = global;
global.document = dom.window.document;
global.Option = dom.window.Option;
global.Event = dom.window.Event;
dom.window.Element.prototype.scrollIntoView = function() {};

const SecrecionModule = require('../public/js/forms/secrecion-form.js');
require('../public/js/utils.js');

window.api = {
    async obtenerAntibioticosActivos() { return { success: true, antibioticos: [] }; }
};
window.Notifications = { error() {}, success() {} };
window.renderizarTablaExamenes = () => {};
window.examenesOrden = [];

function limpiarFormulario() {
    const existente = document.getElementById('sec-formulario');
    if (existente) existente.remove();
}

test('identifica Secreción Vaginal como examen del módulo', () => {
    assert.equal(SecrecionModule.esExamenSecrecion({ id: 'secrecion_vaginal' }), true);
    assert.equal(SecrecionModule.esExamenSecrecion({ id: 'perfil_secrecion_vaginal' }), true);
    assert.equal(SecrecionModule.esExamenSecrecion({ id: 'perfil_secrecion_vaginal', tipo: 'secrecion_vaginal' }), true);
    assert.equal(SecrecionModule.esExamenSecrecion({ nombre: 'Secreción Vaginal' }), true);
    assert.equal(SecrecionModule.esExamenSecrecion({ tipoFormulario: 'secrecion_vaginal' }), true);
    assert.equal(SecrecionModule.esExamenSecrecion({ id: 'frotis_vaginal' }), false);
    assert.equal(SecrecionModule.esExamenSecrecion(null), false);
});

test('clasifica tipo de muestra vaginal y no vaginal', () => {
    assert.equal(SecrecionModule.esMuestraVaginal('Secreción vaginal'), true);
    assert.equal(SecrecionModule.esMuestraVaginal('Secreción endocervical'), true);
    assert.equal(SecrecionModule.esMuestraVaginal('Secreción cervical'), true);
    assert.equal(SecrecionModule.esMuestraVaginal('Secreción ótica'), false);
    assert.equal(SecrecionModule.esMuestraVaginal('Secreción peritoneal'), false);
    assert.equal(SecrecionModule.esMuestraVaginal(''), false);
    assert.equal(SecrecionModule.esMuestraVaginal(null), false);
});

test('migra claves planas antiguas duplicadas a Fresco y Gram sin perder datos', () => {
    const datos = SecrecionModule.normalizarDatosSecrecion(JSON.stringify({
        examenSolicitado: 'Secreción Vaginal',
        tipoMuestra: 'Secreción vaginal',
        trichomonas: 'Presentes',
        elementos_micoticos_directo: 'Blastoconidias gemantes',
        pmn_directo: 'Moderados',
        celulas_clave_directo: 'Presentes',
        hematies_directo: 'Escasos',
        bacterias_gram: 'Bacilos Gram negativos',
        elementos_micoticos_gram: 'Pseudohifas',
        pmn_gram: 'Abundantes',
        celulas_clave_gram: 'No se observaron',
        interpretacion_nugent: 'Vaginosis Bacteriana',
        observaciones: 'Nota previa.'
    }));

    assert.equal(datos.modulo, 'secrecion_vaginal');
    assert.equal(datos.version, 1);
    assert.equal(datos.examenEnFresco.trichomonas, 'Presentes');
    assert.equal(datos.examenEnFresco.elementosMicoticos, 'Blastoconidias gemantes');
    assert.equal(datos.examenEnFresco.pmn, 'Moderados');
    assert.equal(datos.examenEnFresco.celulasClave, 'Presentes');
    assert.equal(datos.examenEnFresco.hematies, 'Escasos');
    assert.equal(datos.coloracionGram.bacterias, 'Bacilos Gram negativos');
    assert.equal(datos.coloracionGram.elementosMicoticos, 'Pseudohifas');
    assert.equal(datos.coloracionGram.pmn, 'Abundantes');
    assert.equal(datos.coloracionGram.celulasClave, 'No se observaron');
    assert.equal(datos.criteriosNugent, 'Vaginosis Bacteriana');
    assert.equal(datos.notasObservaciones, 'Nota previa.');
});

test('conserva la estructura anidada nueva sin duplicar', () => {
    const datos = SecrecionModule.normalizarDatosSecrecion({
        examenSolicitado: 'Secreción Vaginal',
        tipoMuestra: 'Secreción vaginal',
        examenEnFresco: { trichomonas: 'No se observaron', elementosMicoticos: 'No se observaron' },
        coloracionGram: { bacterias: 'No se observaron', pmn: 'Escasos' },
        solicitarCultivo: false
    });
    assert.equal(datos.examenEnFresco.trichomonas, 'No se observaron');
    assert.equal(datos.coloracionGram.pmn, 'Escasos');
    assert.equal(datos.solicitarCultivo, false);
});

test('examenTieneResultados detecta contenido de secreción', () => {
    assert.equal(global.examenTieneResultados({
        id: 'secrecion_vaginal',
        tipoFormulario: 'secrecion_vaginal',
        resultado: JSON.stringify({ modulo: 'secrecion_vaginal', examenEnFresco: { trichomonas: 'Presentes' } })
    }), true);
    assert.equal(global.examenTieneResultados({
        id: 'secrecion_vaginal',
        tipoFormulario: 'secrecion_vaginal',
        resultado: '{}'
    }), false);
    assert.equal(global.examenTieneResultados({
        id: 'secrecion_vaginal',
        resultado: ''
    }), false);
});

test('reporte HTML presenta las secciones en orden, con tablas y texto escapado', () => {
    const html = SecrecionModule.renderizarReporteSecrecionEnHTML({
        examenSolicitado: '<script>alert(1)</script>',
        tipoMuestra: 'Secreción vaginal',
        fechaRecepcion: '2026-12-27T08:00',
        aspectoMacroscopico: 'Blanco <espeso>',
        examenEnFresco: {
            activado: true,
            trichomonas: 'No se observaron',
            elementosMicoticos: 'No se observaron',
            pmn: 'Escasos',
            celulasClave: 'No se observaron',
            hematies: 'Escasos'
        },
        coloracionGram: {
            bacterias: 'Bacilos Gram positivos',
            elementosMicoticos: 'No se observaron',
            pmn: 'Moderados',
            celulasClave: 'No se observaron'
        },
        nugentActivo: true,
        criteriosNugent: 'Vaginosis Bacteriana',
        notasObservaciones: 'Nota <frotis>',
        solicitarCultivo: false,
        antibioticoOmitido: true,
        observaciones: ''
    });

    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('Blanco &lt;espeso&gt;'));
    assert.ok(html.includes('Nota &lt;frotis&gt;'));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('1. PRUEBAS QUÍMICAS'));
    assert.ok(html.includes('2. EXAMEN DIRECTO EN FRESCO (40X)'));
    assert.ok(html.includes('3. TINCIÓN DE GRAM (100X)'));
    assert.ok(html.includes('4. CONCLUSIÓN / ORIENTACIÓN MICROBIOLÓGICA'));
    assert.ok(html.includes('5. CULTIVO / ANTIBIOGRAMA'));
    assert.ok(html.includes('VALOR DE REFERENCIA'));
    assert.ok(html.includes('Elementos Micóticos (Fresco)'));
    assert.ok(html.includes('Elementos Micóticos (Gram)'));
    assert.ok(html.includes('Polimorfonucleares (PMN) (Fresco)'));
    assert.ok(html.includes('Polimorfonucleares (PMN) (Gram)'));
    assert.ok(html.includes('Células Clave (Fresco)'));
    assert.ok(html.includes('Células Clave (Gram)'));
    assert.ok(html.includes('Criterios de Nugent'));
    const titulos = Array.from(html.matchAll(/<h6>([1-5]\.[^<]+)<\/h6>/g), match => match[1]);
    assert.deepEqual(titulos, [
        '1. PRUEBAS QUÍMICAS',
        '2. EXAMEN DIRECTO EN FRESCO (40X)',
        '3. TINCIÓN DE GRAM (100X)',
        '4. CONCLUSIÓN / ORIENTACIÓN MICROBIOLÓGICA',
        '5. CULTIVO / ANTIBIOGRAMA'
    ]);
});

test('reporte HTML informa cuando el cultivo no fue solicitado y muestra resultados si aplica', () => {
    const sinCultivo = SecrecionModule.renderizarReporteSecrecionEnHTML({
        examenSolicitado: 'Secreción Vaginal',
        tipoMuestra: 'Secreción vaginal',
        solicitarCultivo: false,
        antibioticoOmitido: true,
        observaciones: ''
    });
    assert.ok(sinCultivo.includes('5. CULTIVO / ANTIBIOGRAMA'));
    assert.ok(sinCultivo.includes('No solicitado en esta orden.'));

    const conCultivo = SecrecionModule.renderizarReporteSecrecionEnHTML({
        examenSolicitado: 'Secreción Vaginal',
        tipoMuestra: 'Secreción vaginal',
        solicitarCultivo: true,
        tipoMuestraCultivo: 'Secreción vaginal',
        microorganismos: [{ nombre: 'Candida albicans' }],
        resultadosCultivo: ['Crecimiento leve'],
        antibioticoOmitido: true,
        observaciones: ''
    });
    assert.ok(conCultivo.includes('5. CULTIVO / ANTIBIOGRAMA'));
    assert.ok(conCultivo.includes('Candida albicans'));
    assert.ok(conCultivo.includes('Crecimiento leve'));
});

test('reporte PDF genera tablas con las secciones ordenadas y los resultados capturados', () => {
    const tablas = [];
    const textos = [];
    let paginas = 1;
    const doc = {
        internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
        setFont() {},
        setFontSize() {},
        setTextColor() {},
        setFillColor() {},
        setDrawColor() {},
        roundedRect() {},
        line() {},
        text(texto) { textos.push(String(texto)); },
        getTextWidth(texto) { return String(texto).length * 2; },
        splitTextToSize(texto) { return [String(texto)]; },
        addPage() { paginas += 1; },
        getNumberOfPages() { return paginas; },
        autoTable(opciones) {
            tablas.push(opciones);
            this.lastAutoTable = { finalY: opciones.startY + 8 };
        }
    };
    const datos = {
        examenSolicitado: 'Secreción Vaginal',
        tipoMuestra: 'Secreción vaginal',
        aspectoMacroscopico: 'Blanco moderado',
        examenEnFresco: {
            activado: true,
            phVaginal: '5.2',
            pruebaAminasKOH: 'Positiva',
            trichomonas: 'No se observaron',
            elementosMicoticos: 'No se observaron'
        },
        coloracionGram: { bacterias: 'Bacilos Gram positivos', pmn: 'Escasos' },
        nugentActivo: true,
        criteriosNugent: 'Microbiota Normal',
        notasObservaciones: 'Observación registrada.',
        solicitarCultivo: false
    };

    SecrecionModule.renderizarReporteSecrecionEnPDF(doc, datos, 50, null, 45);

    assert.deepEqual(
        textos.filter(texto => /^\d\./.test(texto)),
        [
            '1. PRUEBAS QUÍMICAS',
            '2. EXAMEN DIRECTO EN FRESCO (40X)',
            '3. TINCIÓN DE GRAM (100X)',
            '4. CONCLUSIÓN / ORIENTACIÓN MICROBIOLÓGICA',
            '5. CULTIVO / ANTIBIOGRAMA'
        ]
    );
    assert.deepEqual(tablas[1].head, [['PARÁMETRO', 'RESULTADO', 'VALOR DE REFERENCIA']]);
    assert.deepEqual(tablas[1].body, [
        ['pH vaginal', '5.2', '—'],
        ['Prueba de aminas (KOH)', 'Positiva', '—']
    ]);
    assert.deepEqual(tablas[2].head, [['PARÁMETRO', 'RESULTADO']]);
    assert.deepEqual(tablas[2].body[0], ['Trofozoitos de Trichomonas vaginalis', 'No se observaron']);
    assert.ok(textos.includes('No solicitado en esta orden.'));
});

test('oculta campos ginecológicos (Nugent / Trichomonas) cuando la muestra no es vaginal', async () => {
    limpiarFormulario();
    window.examenesOrden = [{
        id: 'secrecion_vaginal',
        nombre: 'Secreción Vaginal',
        resultado: JSON.stringify({ modulo: 'secrecion_vaginal', tipoMuestra: 'Secreción ótica' })
    }];

    await SecrecionModule.abrirFormularioSecrecion('secrecion_vaginal');
    const form = document.getElementById('sec-formulario');
    assert.ok(form, 'el formulario se renderizó en el DOM');

    // Muestra ótica: Nugent oculto y Trichomonas desactivado (forzado por tipo de muestra)
    assert.equal(document.getElementById('sec-nugent-campos').hidden, true);
    const tricho = document.getElementById('sec-fresco-trichomonas');
    assert.equal(tricho.disabled, true);
    assert.equal(tricho.value, 'No aplica');

    // Cambia a muestra vaginal y activa el switch de Nugent: se muestra Nugent y se activa Trichomonas
    const tipoMuestra = document.getElementById('sec-tipo-muestra');
    tipoMuestra.value = 'Secreción vaginal';
    tipoMuestra.dispatchEvent(new window.Event('change'));

    const frescoActivo = document.getElementById('sec-fresco-activo');
    frescoActivo.checked = true;
    frescoActivo.dispatchEvent(new window.Event('change'));
    assert.equal(frescoActivo.checked, true);
    assert.equal(document.getElementById('sec-fresco-campos').hidden, false);

    const nugentActivo = document.getElementById('sec-nugent-activo');
    nugentActivo.checked = true;
    nugentActivo.dispatchEvent(new window.Event('change'));
    assert.equal(nugentActivo.checked, true);
    assert.equal(document.getElementById('sec-nugent-campos').hidden, false);
    assert.equal(document.getElementById('sec-fresco-trichomonas').disabled, false);
});
