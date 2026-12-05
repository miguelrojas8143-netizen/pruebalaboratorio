'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const SCRIPT = path.resolve(__dirname, '../public/js/modificar.js');

function cargarModificador({ cedula, pacientes }) {
    let verificaciones = 0;
    let actualizaciones = 0;
    const notificaciones = [];
    const campos = {
        modNombre: { value: 'Paciente de prueba' },
        modSexo: { value: 'F' },
        modCedula: { value: cedula },
        modFechaNac: { value: '' },
        modTelefono: { value: '' }
    };
    const window = {
        calcularEdad() { return null; },
        api: {
            async obtenerPacientesCompletos() {
                verificaciones += 1;
                return { success: true, pacientes };
            },
            async actualizarPaciente() {
                actualizaciones += 1;
                return { success: true };
            }
        },
        Notifications: {
            error(mensaje) { notificaciones.push(mensaje); },
            success(mensaje) { notificaciones.push(mensaje); }
        },
        location: { href: '' }
    };
    const context = {
        window,
        document: { getElementById(id) { return campos[id]; } },
        console
    };

    vm.runInNewContext(fs.readFileSync(SCRIPT, 'utf8'), context, { filename: SCRIPT });
    return {
        guardar: window.guardarModificacion,
        verificaciones: () => verificaciones,
        actualizaciones: () => actualizaciones,
        notificaciones,
        location: window.location
    };
}

test('Permite actualizar un paciente cuando la cédula opcional está vacía', async () => {
    const modificador = cargarModificador({
        cedula: '',
        pacientes: [{ id: 2, nombre: 'Otro paciente', cedula: null }]
    });

    await modificador.guardar({ id: 1, cedula: null }, '015');

    assert.equal(modificador.verificaciones(), 0);
    assert.equal(modificador.actualizaciones(), 1);
    assert.equal(modificador.notificaciones[0], 'Datos del paciente actualizados correctamente.');
});

test('Impide actualizar cuando una cédula ingresada pertenece a otro paciente', async () => {
    const modificador = cargarModificador({
        cedula: '12345',
        pacientes: [{ id: 2, nombre: 'Otro paciente', cedula: ' 12345 ' }]
    });

    await modificador.guardar({ id: 1, cedula: null }, '015');

    assert.equal(modificador.verificaciones(), 1);
    assert.equal(modificador.actualizaciones(), 0);
    assert.match(modificador.notificaciones[0], /ya está registrada/);
});
