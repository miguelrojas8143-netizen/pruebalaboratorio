'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const SCRIPT = path.resolve(__dirname, '../public/js/frotis.js');

test('el formulario de frotis carga y guarda observaciones separadas de las selecciones', () => {
    const nodos = [];
    function crearNodo(tagName) {
        const nodo = {
            tagName,
            children: [],
            attributes: {},
            value: '',
            textContent: '',
            appendChild(child) {
                this.children.push(child);
                child.parentNode = this;
                return child;
            },
            setAttribute(name, value) { this.attributes[name] = String(value); },
            querySelector(selector) {
                if (selector !== '#frotisObservaciones') return null;
                const buscar = (nodo) => {
                    if (nodo.id === 'frotisObservaciones') return nodo;
                    for (const hijo of nodo.children || []) {
                        const encontrado = buscar(hijo);
                        if (encontrado) return encontrado;
                    }
                    return null;
                };
                return buscar(this);
            },
            querySelectorAll() { return []; }
        };
        nodos.push(nodo);
        return nodo;
    }

    const body = crearNodo('div');
    Object.defineProperty(body, 'innerHTML', {
        set(value) {
            this._innerHTML = value;
            this.children = [];
        },
        get() { return this._innerHTML; }
    });
    const title = crearNodo('h5');
    const modalElement = crearNodo('div');
    const elements = {
        modalFrotisBody: body,
        modalFrotisTitulo: title,
        modalFrotisMultiselect: modalElement
    };
    const examen = {
        id: 'bacterias_gram',
        nombre: 'Bacterias (Gram)',
        opciones: ['Bacilos gram positivos'],
        resultado: '{}',
        observaciones: 'Nota anterior.'
    };
    let renderCount = 0;
    const window = {
        examenesOrden: [examen],
        renderizarTablaExamenes() { renderCount += 1; }
    };
    const document = {
        getElementById(id) { return elements[id] || null; },
        createElement(tagName) { return crearNodo(tagName); }
    };
    const bootstrap = {
        Modal: {
            getOrCreateInstance() { return { show() {} }; },
            getInstance() { return { hide() {} }; }
        }
    };

    vm.runInNewContext(
        fs.readFileSync(SCRIPT, 'utf8'),
        { window, document, bootstrap },
        { filename: SCRIPT }
    );

    window.abrirFormularioFrotis(examen.id);
    let campo = body.querySelector('#frotisObservaciones');
    assert.ok(campo);
    assert.equal(campo.value, 'Nota anterior.');
    campo.value = 'Muestra revisada.';
    window.guardarFormularioFrotis();

    assert.equal(examen.observaciones, 'Muestra revisada.');
    assert.deepEqual(JSON.parse(examen.resultado), {});
    assert.equal(renderCount, 1);

    window.abrirFormularioFrotis(examen.id);
    campo = body.querySelector('#frotisObservaciones');
    assert.equal(campo.value, 'Muestra revisada.');
});
