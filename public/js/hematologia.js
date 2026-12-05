
/**
 * Módulo para gestionar los exámenes de hematología
 * 
 */
(function() {
    'use strict';
// Sección de exámenes de hematología
    window.separarVSG = function(examenes) {
        var vsg = examenes.filter(function(e) { return e.id === 'vsg'; });
        var otros = examenes.filter(function(e) {
            return e.id !== 'vsg' &&
                e.id !== 'grupo_sanguineo_abo' &&
                e.id !== 'factor_rh' &&
                e.id !== 'tipo_sanguineo_completo';
        });
        return { vsg: vsg, otros: otros };
    };

})();
