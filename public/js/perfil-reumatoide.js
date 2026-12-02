(function(root) {
    'use strict';

    var REFERENCIAS = {
        factor_reumatoide: 'Orientativo: <15 negativo / ≥15 positivo. Confirmar umbral del método.',
        vdrl: 'No reactivo',
        proteina_c_reactiva: 'Convencional: <5 mg/L / ultrasensible: <1 mg/L. Verificar técnica.',
        asto: 'Orientativo: <200 UI/mL adultos / <150 UI/mL niños. Confirmar método.',
        acido_urico: 'Según sexo, edad, método y referencia del laboratorio.'
    };
    var IDS_PRUEBAS_CONFIGURABLES = [
        'factor_reumatoide', 'vsg', 'vdrl', 'proteina_c_reactiva', 'asto', 'acido_urico'
    ];

    function referenciaVsg(paciente) {
        var edad = Number(paciente && paciente.edad);
        var sexo = String(paciente && paciente.sexo || '').toUpperCase();
        if (edad > 50 && sexo === 'M') {
            return 'Hombres >50: aprox. <20 mm/h. Verificar referencia del laboratorio.';
        }
        if (edad > 50 && sexo === 'F') {
            return 'Mujeres >50: aprox. <30 mm/h. Verificar referencia del laboratorio.';
        }
        if (sexo === 'M') {
            return 'Hombres: <15 mm/h (orientativo). Verificar referencia del laboratorio.';
        }
        if (sexo === 'F') {
            return 'Mujeres: <20 mm/h (orientativo). Verificar referencia del laboratorio.';
        }
        return 'Según edad, sexo y método. Confirmar referencia del laboratorio.';
    }

    function esPruebaConReferenciaConfigurable(examen) {
        return !!examen &&
            examen.grupoPerfil === 'Perfil Reumatoide' &&
            IDS_PRUEBAS_CONFIGURABLES.indexOf(examen.id) !== -1;
    }

    function aplicarConfiguracion(examenes, paciente) {
        (examenes || []).forEach(function(examen) {
            if (!esPruebaConReferenciaConfigurable(examen)) return;

            examen.refMin = null;
            examen.refMax = null;
            examen.refTexto = examen.id === 'vsg'
                ? referenciaVsg(paciente)
                : REFERENCIAS[examen.id];
            if (examen.id === 'vdrl') {
                examen.tipo = 'seleccion_unica';
                examen.opciones = ['No reactivo', 'Reactivo'];
                examen.unidad = '';
            }
        });
        return examenes;
    }

    var api = {
        aplicarConfiguracion: aplicarConfiguracion,
        esPruebaConReferenciaConfigurable: esPruebaConReferenciaConfigurable
    };
    if (root) root.PerfilReumatoide = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : null);
