'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const SCRIPT = path.resolve(__dirname, '../public/js/items-detallados.js');

test('crioaglutininas abre el editor con selección y guarda resultado y observaciones', () => {
    const nodos = [];
    function crearNodo(tagName) {
        const clases = new Set();
        const nodo = {
            tagName,
            children: [],
            attributes: {},
            className: '',
            classList: {
                add(...names) { names.forEach((name) => clases.add(name)); },
                remove(...names) { names.forEach((name) => clases.delete(name)); }
            },
            appendChild(child) {
                this.children.push(child);
                child.parentNode = this;
                return child;
            },
            setAttribute(name, value) { this.attributes[name] = String(value); },
            getAttribute(name) { return this.attributes[name] || null; }
        };
        nodos.push(nodo);
        return nodo;
    }

    const modal = crearNodo('div');
    const body = crearNodo('div');
    const titulo = crearNodo('div');
    const elementos = {
        modalItemsExamen: modal,
        modalItemsExamenBody: body,
        modalItemsExamenTitulo: titulo
    };
    const examen = {
        id: 'crioaglutininas',
        nombre: 'Crioaglutininas',
        tipo: 'seleccion_unica',
        opciones: ['Positivo', 'Negativo'],
        resultado: 'Positivo',
        referencia: '',
        unidad: '',
        observaciones: 'Nota previa.'
    };
    let renderizados = 0;
    const window = {
        App: { examenesDetallados: {} },
        examenesOrden: [examen],
        renderizarTablaExamenes() { renderizados += 1; }
    };
    const document = {
        getElementById(id) { return elementos[id] || null; },
        createElement(tagName) { return crearNodo(tagName); },
        querySelector(selector) {
            const clase = selector.slice(selector.lastIndexOf('.') + 1);
            return nodos.find((nodo) => nodo.className.split(/\s+/).includes(clase)) || null;
        }
    };
    const bootstrap = {
        Modal: {
            getOrCreateInstance() { return { show() {} }; },
            getInstance() { return { hide() {} }; }
        }
    };

    vm.runInNewContext(fs.readFileSync(SCRIPT, 'utf8'), { window, document, bootstrap }, { filename: SCRIPT });
    window.abrirEditorResultadoExamen(examen.id);

    const campoResultado = nodos.find((nodo) => nodo.className.split(/\s+/).includes('editor-resultado-input'));
    assert.equal(campoResultado.tagName, 'select');
    assert.deepEqual(campoResultado.children.map((opcion) => opcion.value), ['', 'Positivo', 'Negativo']);
    assert.equal(campoResultado.value, 'Positivo');

    const campoObservaciones = nodos.find((nodo) => nodo.id === 'modalObservacionesIndividual');
    assert.ok(campoObservaciones);
    assert.equal(campoObservaciones.value, 'Nota previa.');
    campoResultado.value = 'Negativo';
    campoObservaciones.value = 'Resultado revisado en la muestra.';
    window.guardarItemsExamenModal();

    assert.equal(examen.resultado, 'Negativo');
    assert.equal(examen.referencia, '');
    assert.equal(examen.observaciones, 'Resultado revisado en la muestra.');
    assert.equal(renderizados, 1);
});

test('todos los editores detallados cargan y guardan observaciones', async () => {
    const nodos = [];
    function crearNodo(tagName) {
        const clases = new Set();
        const nodo = {
            tagName,
            children: [],
            attributes: {},
            dataset: {},
            className: '',
            classList: {
                add(...names) { names.forEach((name) => clases.add(name)); },
                remove(...names) { names.forEach((name) => clases.delete(name)); }
            },
            appendChild(child) {
                this.children.push(child);
                child.parentNode = this;
                return child;
            },
            addEventListener(type, callback) {
                this.listeners = this.listeners || {};
                this.listeners[type] = callback;
            },
            querySelector() { return null; },
            querySelectorAll() { return []; },
            setAttribute(name, value) { this.attributes[name] = String(value); },
            getAttribute(name) { return this.attributes[name] || null; }
        };
        nodos.push(nodo);
        return nodo;
    }

    const modal = crearNodo('div');
    const body = crearNodo('div');
    const titulo = crearNodo('div');
    Object.defineProperty(body, 'textContent', {
        set() { this.children = []; },
        get() { return ''; }
    });
    const examen = {
        id: 'perfil_detallado_prueba',
        nombre: 'Perfil detallado de prueba',
        resultado: JSON.stringify({ __observaciones: 'Nota previa.' })
    };
    const ventana = {
        App: { examenesDetallados: { [examen.id]: { items: [{ id: 'parametro' }] } } },
        examenesOrden: [examen],
        renderizarParametrosDesdeSQLite() { return Promise.resolve(); }
    };
    const elementos = {
        modalItemsExamen: modal,
        modalItemsExamenBody: body,
        modalItemsExamenTitulo: titulo
    };
    const document = {
        getElementById(id) {
            return elementos[id] || nodos.find((nodo) => nodo.id === id) || null;
        },
        createElement(tagName) { return crearNodo(tagName); },
        querySelectorAll() { return []; }
    };
    const bootstrap = { Modal: { getOrCreateInstance() { return { show() {} }; } } };

    vm.runInNewContext(
        fs.readFileSync(SCRIPT, 'utf8'),
        { window: ventana, document, bootstrap, console },
        { filename: SCRIPT }
    );
    await ventana.abrirModalItemsExamen(examen.id);

    const campo = nodos.find((nodo) => nodo.id === 'observaciones_' + examen.id);
    assert.ok(campo);
    assert.equal(campo.value, 'Nota previa.');
    campo.value = 'Observación actualizada.';
    body.listeners.input({
        target: {
            matches(selector) { return selector === '.observaciones-bioanalista-input'; },
            getAttribute() { return null; }
        }
    });

    assert.equal(JSON.parse(examen.resultado).__observaciones, 'Observación actualizada.');
});
