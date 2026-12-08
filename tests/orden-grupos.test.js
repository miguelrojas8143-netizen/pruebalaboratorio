'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const ventana = {};
vm.runInNewContext(
    fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8'),
    { window: ventana },
    { filename: 'public/js/orden.js' }
);

const agruparExamenesOrden = ventana.agruparExamenesOrden;

test('Un examen individual se muestra con su nombre aunque tenga categoría', () => {
    const grupos = agruparExamenesOrden([
        { id: 'glucosa', nombre: 'Glucosa', area: 'Química sanguínea' }
    ]);

    assert.equal(grupos.length, 1);
    assert.equal(grupos[0].nombre, 'Glucosa');
    assert.equal(grupos[0].examenes.length, 1);
});

test('Varios exámenes de la misma categoría se consolidan bajo la categoría', () => {
    const examenes = [
        { id: 'glucosa', nombre: 'Glucosa', area: 'Química sanguínea' },
        { id: 'urea', nombre: 'Urea', area: 'Química sanguínea' },
        { id: 'hemograma', nombre: 'Hemograma', area: 'Hematología' }
    ];

    const grupos = agruparExamenesOrden(examenes);

    assert.equal(grupos.length, 2);
    assert.equal(grupos[0].nombre, 'Química sanguínea');
    assert.deepEqual(Array.from(grupos[0].examenes, (examen) => examen.id), ['glucosa', 'urea']);
    assert.equal(grupos[1].nombre, 'Hemograma');
});

test('Los grupos explícitos de perfiles conservan su nombre', () => {
    const grupos = agruparExamenesOrden([
        { id: 'vsg', nombre: 'VSG', area: 'Hematología', grupoPerfil: 'Perfil Reumatoide' },
        { id: 'vdrl', nombre: 'VDRL', area: 'Serología', grupoPerfil: 'Perfil Reumatoide' }
    ]);

    assert.equal(grupos.length, 1);
    assert.equal(grupos[0].nombre, 'Perfil Reumatoide');
    assert.deepEqual(Array.from(grupos[0].examenes, (examen) => examen.id), ['vsg', 'vdrl']);
});
