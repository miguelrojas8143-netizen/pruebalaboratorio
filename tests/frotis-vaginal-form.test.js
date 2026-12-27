'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

global.window = global;
global.document = null;

const FrotisVaginalModule = require('../public/js/forms/frotis-vaginal-form.js');
require('../public/js/utils.js');

test('identifica Cultivo de secreción vaginal como examen especializado', () => {
    assert.equal(FrotisVaginalModule.esExamenFrotisVaginal({ id: 'frotis_vaginal' }), true);
    assert.equal(FrotisVaginalModule.esExamenFrotisVaginal({ nombre: 'Cultivo de Secreciones' }), true);
    assert.equal(FrotisVaginalModule.esExamenFrotisVaginal({ id: 'perfil_secrecion_vaginal' }), false);
});

test('normaliza campos de muestra, Gram, cultivo y antibiograma sin campos urinarios', () => {
    const datos = FrotisVaginalModule.normalizarDatosFrotisVaginal(JSON.stringify({
        tipoMuestra: 'Secreción ótica',
        coloracionGram: 'Cocos grampositivos.',
        resultadosCultivo: ['Desarrollo de flora bacteriana.'],
        microorganismos: [{ nombre: 'Staphylococcus aureus' }],
        antibiogramaOmitido: false,
        metodos: { difusion: true, cmi: false },
        antibioticos: [{
            id: 'amoxicilina',
            antibiotico: 'AMOXICILINA',
            resultados: { '0': { difusion: 'Resistente' } }
        }]
    }));

    assert.equal(datos.modulo, 'cultivo_secreciones');
    assert.equal(datos.examenSolicitado, 'Cultivo de secreción vaginal');
    assert.equal(datos.tipoMuestra, 'Secreción ótica');
    assert.equal(datos.coloracionGram, 'Cocos grampositivos.');
    assert.deepEqual(datos.resultadosCultivo, ['Desarrollo de flora bacteriana.']);
    assert.deepEqual(datos.microorganismos, [{ nombre: 'Staphylococcus aureus' }]);
    assert.equal(datos.antibioticos[0].nombre, 'AMOXICILINA');
    assert.equal(datos.antibioticos[0].resultados['0'].difusion, 'Resistente');
    assert.equal(Object.hasOwn(datos, 'sedimentoUrinario'), false);
    assert.equal(Object.hasOwn(datos, 'examenDirecto'), false);
});

test('actualiza el nombre anterior en resultados ya guardados', () => {
    const datos = FrotisVaginalModule.normalizarDatosFrotisVaginal({
        examenSolicitado: 'Cultivo de Secreciones'
    });
    assert.equal(datos.examenSolicitado, 'Cultivo de secreción vaginal');
});

test('conserva los hallazgos de frotis anteriores como observaciones', () => {
    const datos = FrotisVaginalModule.normalizarDatosFrotisVaginal({
        'Células clave': 'Moderadas',
        'Levaduras': 'Escasas'
    });
    assert.match(datos.observaciones, /\*Hallazgo previo de frotis \(Células clave\): Moderadas/);
    assert.match(datos.observaciones, /\*Hallazgo previo de frotis \(Levaduras\): Escasas/);
});

test('reconoce resultados guardados en el formato anterior de Cultivo de secreción vaginal', () => {
    assert.equal(global.examenTieneResultados({
        id: 'frotis_vaginal',
        resultado: JSON.stringify({ 'Células clave': 'Moderadas' })
    }), true);
    assert.equal(global.examenTieneResultados({
        id: 'frotis_vaginal',
        resultado: JSON.stringify({ modulo: 'cultivo_secreciones', tipoMuestra: '', coloracionGram: '' })
    }), false);
});

test('escapa contenido de usuario al crear el reporte HTML', () => {
    const html = FrotisVaginalModule.renderizarReporteFrotisVaginalEnHTML({
        examenSolicitado: '<script>alert(1)</script>',
        tipoMuestra: 'Secreción vaginal',
        coloracionGram: 'Cocos <intracelulares>',
        resultadosCultivo: ['Sin desarrollo'],
        microorganismos: [],
        antibioticoOmitido: true,
        observaciones: ''
    });
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('Cocos &lt;intracelulares&gt;'));
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('Sedimento urinario'));
    assert.ok(!html.includes('Examen directo'));
});
