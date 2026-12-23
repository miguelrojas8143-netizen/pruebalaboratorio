'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const SCRIPT = path.resolve(__dirname, '../public/js/antigenos-febriles.js');

test('Antígenos Febriles carga y persiste las observaciones del examen', async () => {
    function crearNodo(tagName) {
        return {
            tagName,
            children: [],
            attributes: {},
            value: '',
            className: '',
            style: {},
            appendChild(child) {
                this.children.push(child);
                child.parentNode = this;
                return child;
            },
            addEventListener() {},
            setAttribute(name, value) { this.attributes[name] = String(value); },
            querySelector(selector) {
                const clase = selector.slice(1);
                const buscar = (nodo) => {
                    if (nodo.className.split(/\s+/).includes(clase)) return nodo;
                    for (const hijo of nodo.children || []) {
                        const encontrado = buscar(hijo);
                        if (encontrado) return encontrado;
                    }
                    return null;
                };
                return buscar(this);
            },
            querySelectorAll(selector) {
                if (selector === 'tr') return this.children.filter((child) => child.tagName === 'tr');
                const clase = selector.slice(1);
                const resultados = [];
                const recorrer = (nodo) => {
                    if (nodo.className.split(/\s+/).includes(clase)) resultados.push(nodo);
                    (nodo.children || []).forEach(recorrer);
                };
                recorrer(this);
                return resultados;
            },
            replaceChildren() { this.children = []; },
            scrollIntoView() {},
            focus() {},
            remove() {}
        };
    }

    const formulario = crearNodo('div');
    const cuerpo = crearNodo('tbody');
    const observaciones = crearNodo('textarea');
    const elementos = {
        formularioAntigenosFebriles: formulario,
        antigenosFebrilesTablaBody: cuerpo,
        antigenosFebrilesObservaciones: observaciones
    };
    const examen = {
        id: 'antigenos_febriles',
        nombre: 'Antígenos Febriles',
        resultado: JSON.stringify({
            antigenos: [{ nombre: 'Tífico O', resultado: '1:80', referencia: 'Negativo' }]
        }),
        observaciones: 'Nota anterior.'
    };
    let examenesGuardados = null;
    const window = {
        examenesOrden: [examen],
        pacienteActivo: { orden: 'ORD-1' },
        api: {
            async guardarPacienteExamenes(orden, examenes) {
                assert.equal(orden, 'ORD-1');
                examenesGuardados = examenes;
                return { success: true };
            }
        },
        Notifications: { error(message) { throw new Error(message); }, success() {} },
        renderizarTablaExamenes() {}
    };
    const document = {
        getElementById(id) { return elementos[id] || null; },
        createElement(tagName) { return crearNodo(tagName); }
    };

    vm.runInNewContext(
        fs.readFileSync(SCRIPT, 'utf8'),
        { window, document, console },
        { filename: SCRIPT }
    );

    window.abrirFormularioAntigenosFebriles(examen.id);
    assert.equal(observaciones.value, 'Nota anterior.');
    observaciones.value = 'Nota actualizada.';
    await window.guardarFormularioAntigenosFebriles();

    assert.equal(examen.observaciones, 'Nota actualizada.');
    assert.equal(examenesGuardados[0].observaciones, 'Nota actualizada.');
    assert.equal(JSON.parse(examen.resultado).antigenos[0].nombre, 'Tífico O');
});
