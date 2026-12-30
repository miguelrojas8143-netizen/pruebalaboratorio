'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

const SCRIPT = path.resolve(__dirname, '../public/js/frotis.js');
const FSP_SCRIPT = path.resolve(__dirname, '../public/js/forms/frotis-sangre-periferica-form.js');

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

test('el examen de frotis periférico abre y guarda el formulario nuevo', () => {
    const dom = new JSDOM(
        '<!DOCTYPE html><div id="modalFrotisTitulo"></div>' +
        '<div id="modalFrotisBody"></div><div id="modalFrotisMultiselect"></div>'
    );
    const { window } = dom;
    let modalVisible = false;
    let renderCount = 0;
    const bootstrap = {
        Modal: {
            getOrCreateInstance() {
                return { show() { modalVisible = true; } };
            },
            getInstance() {
                return { hide() { modalVisible = false; } };
            }
        }
    };
    const context = { window, document: window.document, bootstrap, console };
    const examen = {
        id: 'frotis_sangre',
        nombre: 'Frotis de Sangre Periférica',
        resultado: '{}'
    };
    window.examenesOrden = [examen];
    window.renderizarTablaExamenes = () => { renderCount += 1; };

    vm.runInNewContext(fs.readFileSync(FSP_SCRIPT, 'utf8'), context, { filename: FSP_SCRIPT });
    vm.runInNewContext(fs.readFileSync(SCRIPT, 'utf8'), context, { filename: SCRIPT });

    window.abrirFormularioFrotis(examen.id);
    assert.ok(window.document.querySelector('.fsp-form'), 'se muestra el formulario nuevo');
    assert.equal(modalVisible, true);

    const valores = {
        'fsp-roja-cantidad': 'Abundantes 3+',
        'fsp-roja-tamano': 'Pequeños',
        'fsp-roja-coloracion': 'Hipocrómicos',
        'fsp-roja-forma': 'Ovalados',
        'fsp-roja-madurez': 'Maduros',
        'fsp-blanca-cantidad': 'Escasos 1+',
        'fsp-blanca-morfologia': 'Conservada',
        'fsp-blanca-madurez': 'Maduros',
        'fsp-plaquetas-cantidad': 'Adecuadas 2+',
        'fsp-plaquetas-tamano': 'Normales',
        'fsp-plaquetas-morfologia': 'Conservada'
    };
    Object.keys(valores).forEach((id) => {
        window.document.getElementById(id).value = valores[id];
    });
    window.document.getElementById('fsp-observaciones').value = 'Revisado';
    window.guardarFormularioFrotis();

    const guardado = JSON.parse(examen.resultado);
    assert.equal(guardado.modulo, 'frotis_sangre_periferica');
    assert.deepEqual(guardado.serieRoja, {
        cantidad: 'Abundantes 3+',
        tamano: 'Pequeños',
        coloracion: 'Hipocrómicos',
        forma: 'Ovalados',
        madurez: 'Maduros'
    });
    assert.deepEqual(guardado.serieBlanca, {
        cantidad: 'Escasos 1+',
        morfologia: 'Conservada',
        madurez: 'Maduros'
    });
    assert.deepEqual(guardado.seriePlaquetaria, {
        cantidad: 'Adecuadas 2+',
        tamano: 'Normales',
        morfologia: 'Conservada'
    });
    assert.equal(examen.observaciones, 'Revisado');
    assert.equal(modalVisible, false);
    assert.equal(renderCount, 1);

    window.abrirFormularioFrotis(examen.id);
    assert.equal(window.document.getElementById('fsp-roja-cantidad').value, 'Abundantes 3+');
    assert.equal(window.document.querySelectorAll('.fsp-form input[type="text"]').length, 11);
    assert.equal(window.document.querySelectorAll('.fsp-form select').length, 0);

    const html = window.FrotisSangreModule.renderizarReporteFspEnHTML(Object.assign({}, guardado, {
        observaciones: '<script>datos</script>'
    }));
    assert.match(html, /Abundantes 3\+/);
    assert.match(html, /<th colspan="2">Serie Roja<\/th>/);
    assert.match(html, /<td class="fw-semibold">Cantidad<\/td><td[^>]*>Abundantes 3\+<\/td>/);
    assert.match(html, /&lt;script&gt;datos&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>/);

    const lineasPdf = [];
    let tablaPdf;
    const doc = {
        internal: { pageSize: { getWidth() { return 210; }, getHeight() { return 297; } } },
        setFont() {},
        setFontSize() {},
        setTextColor() {},
        text(texto) { lineasPdf.push(Array.isArray(texto) ? texto.join(' ') : texto); },
        splitTextToSize(texto) { return [texto]; },
        addPage() {},
        getNumberOfPages() { return 1; },
        autoTable(opciones) {
            tablaPdf = opciones;
            this.lastAutoTable = { finalY: opciones.startY + 30 };
        }
    };
    window.FrotisSangreModule.renderizarReporteFspEnPDF(doc, guardado, 10);
    assert.equal(JSON.stringify(tablaPdf.head), JSON.stringify([
        ['PARÁMETRO', 'RESULTADO', 'VALOR DE REFERENCIA']
    ]));
    assert.equal(tablaPdf.body[0][0].content, 'SERIE ROJA');
    assert.equal(tablaPdf.body[0][0].colSpan, 3);
    assert.equal(tablaPdf.body[0][0].styles.fillColor.join(','), '232,241,250');
    assert.equal(JSON.stringify(tablaPdf.body[1]), JSON.stringify(['Cantidad', 'Abundantes 3+', '—']));
    assert.equal(JSON.stringify(tablaPdf.body[8]), JSON.stringify(['Morfología', 'Conservada', '—']));
    assert.ok(lineasPdf.includes('OBSERVACIONES'));
    assert.ok(lineasPdf.includes('Revisado'));
    dom.window.close();
});
