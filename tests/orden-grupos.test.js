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

test('El selector ordena los exámenes globalmente por nombre, sin agruparlos por área', () => {
    const opciones = [];
    const select = {
        length: 1,
        hasClass() { return false; },
        empty() { opciones.length = 0; return this; },
        append(opcion) { opciones.push(opcion); return this; },
        select2() { return this; },
        off() { return this; },
        on() { return this; }
    };
    const catalogo = [
        { id: 'bacteriologia', nombre: 'Bacteriología', area: 'Bacteriología' },
        { id: 'coagulacion', nombre: 'Coagulación', area: 'Coagulación' },
        { id: 'acido_urico', nombre: 'Ácido úrico', area: 'Química Sanguínea' },
        { id: 'albumina', nombre: 'Albúmina', area: 'Química Sanguínea' }
    ];
    const contexto = {
        window: {
            App: { catalogo, perfiles: {} },
            obtenerCatalogo() { return catalogo; },
            esExamenNormalCompuesto() { return false; }
        },
        Option: function(texto, valor) {
            this.text = texto;
            this.value = valor;
        },
        $: function(selector) {
            if (selector === '#selectorExamenes') return select;
            return {
                etiqueta: '',
                opciones: [],
                attr(nombre, valor) { this.etiqueta = valor; return this; },
                append(opcion) { this.opciones.push(opcion); return this; }
            };
        },
        setTimeout(callback) { callback(); return 1; },
        clearTimeout() {}
    };
    vm.runInNewContext(
        fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8'),
        contexto,
        { filename: 'public/js/orden.js' }
    );

    contexto.window.refrescarSelect2Catalogos();

    const examenes = opciones.filter((opcion) => Object.hasOwn(opcion, 'value') && opcion.value);
    assert.deepEqual(
        examenes.map((opcion) => opcion.value),
        ['acido_urico', 'albumina', 'bacteriologia', 'coagulacion']
    );
    assert.deepEqual(
        opciones.filter((opcion) => opcion.etiqueta).map((grupo) => grupo.etiqueta),
        ['Perfiles']
    );
});

test('El selector excluye los parámetros individuales incluidos en Hematología Completa', () => {
    const opciones = [];
    const select = {
        length: 1,
        hasClass() { return false; },
        empty() { return this; },
        append(opcion) { opciones.push(opcion); return this; },
        select2() { return this; },
        off() { return this; },
        on() { return this; }
    };
    const catalogo = [
        { id: 'hematologia_completa', nombre: 'Hematología Completa', tipo: 'perfil' },
        { id: 'globulos_blancos', nombre: 'Glóbulos Blancos', tipo: 'numerico' },
        { id: 'hemoglobina', nombre: 'Hemoglobina', tipo: 'numerico' },
        { id: 'hematocrito', nombre: 'Hematocrito', tipo: 'numerico' },
        { id: 'vsg', nombre: 'V.S.G.', tipo: 'numerico' }
    ];
    const contexto = {
        window: {
            App: {
                catalogo,
                perfiles: {
                    hematologia_completa: {
                        id: 'hematologia_completa',
                        examenes: [
                            { id: 'globulos_blancos' },
                            { id: 'hemoglobina' },
                            { id: 'hematocrito' }
                        ]
                    }
                },
                examenesDetallados: {}
            },
            obtenerCatalogo() { return catalogo; },
            esExamenNormalCompuesto(examenId) { return examenId === 'hematologia_completa'; }
        },
        Option: function(texto, valor) {
            this.text = texto;
            this.value = valor;
        },
        $: function(selector) {
            if (selector === '#selectorExamenes') return select;
            return {
                attr(nombre, valor) { this[nombre] = valor; return this; },
                append(opcion) { opciones.push(opcion); return this; }
            };
        },
        setTimeout(callback) { callback(); return 1; },
        clearTimeout() {}
    };
    vm.runInNewContext(
        fs.readFileSync(path.join(ROOT, 'public/js/orden.js'), 'utf8'),
        contexto,
        { filename: 'public/js/orden.js' }
    );

    contexto.window.refrescarSelect2Catalogos();

    const valores = opciones
        .filter((opcion) => Object.hasOwn(opcion, 'value') && opcion.value)
        .map((opcion) => opcion.value);
    assert.deepEqual(valores.sort(), ['hematologia_completa', 'vsg']);
});
