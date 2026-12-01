'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const CALCULOS = path.resolve(__dirname, '../public/js/calculos.js');

test('Calcula los valores absolutos desde los porcentajes y conserva los datos de hematología', () => {
    const examenesOrden = [{
        id: 'hematologia_completa',
        tipo: 'perfil',
        resultado: JSON.stringify({
            globulos_blancos: '8.0',
            neutrofilos_por: '50',
            linfocitos_por: '25',
            eosinofilos_por: '5',
            monocitos_por: '12,5',
            basofilos_por: '1'
        })
    }];
    const window = { App: {}, examenesOrden };
    vm.runInNewContext(fs.readFileSync(CALCULOS, 'utf8'), { window, isNaN, parseFloat, String, Object });

    window.ejecutarCalculosAutomaticos();

    const resultados = JSON.parse(examenesOrden[0].resultado);
    assert.deepEqual(
        Object.fromEntries([
            'neutrofilos_num',
            'linfocitos_num',
            'eosinofilos_num',
            'monocitos_num',
            'basofilos_num'
        ].map((id) => [id, resultados[id]])),
        {
            neutrofilos_num: '4.00',
            linfocitos_num: '2.00',
            eosinofilos_num: '0.40',
            monocitos_num: '1.00',
            basofilos_num: '0.08'
        }
    );
    assert.equal(resultados.globulos_blancos, '8.0');
    assert.equal(resultados.neutrofilos_por, '50');
    assert.equal(examenesOrden[0].tipo, 'perfil');
});
