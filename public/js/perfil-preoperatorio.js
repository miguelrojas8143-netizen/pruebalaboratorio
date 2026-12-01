(function(root, factory) {
    'use strict';
    var modulo = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = modulo;
    root.PerfilPreoperatorio = modulo;
})(typeof window !== 'undefined' ? window : globalThis, function() {
    'use strict';

    var idsAnalitos = [
        'glicemia_basal',
        'urea',
        'creatinina',
        'tiempo_protrombina',
        'tiempo_tromboplastina'
        

    ];

    function esAnalitoBioquimicaPreoperatoria(examenId) {
        return idsAnalitos.indexOf(examenId) !== -1;
    }

    function leerResultadoCompuesto(resultado) {
        if (resultado && typeof resultado === 'object' && !Array.isArray(resultado)) {
            return Object.assign({}, resultado);
        }
        if (typeof resultado !== 'string' || resultado.trim().charAt(0) !== '{') return {};
        try {
            var datos = JSON.parse(resultado);
            return datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {};
        } catch (error) {
            return {};
        }
    }

    function agruparBioquimicaPreoperatoria(examenes, crearCompuesto) {
        var lista = Array.isArray(examenes) ? examenes : [];
        var candidatos = lista.filter(function(examen) {
            return esAnalitoBioquimicaPreoperatoria(examen.id);
        });
        var existente = lista.find(function(examen) {
            return examen.id === 'bioquimica_preoperatoria';
        });
        if (!candidatos.length && !existente) return lista;

        var valores = leerResultadoCompuesto(existente && existente.resultado);
        candidatos.forEach(function(examen) {
            var resultado = String(examen.resultado == null ? '' : examen.resultado).trim();
            if (resultado && !String(valores[examen.id] == null ? '' : valores[examen.id]).trim()) {
                valores[examen.id] = resultado;
            }
        });

        var referencias = Object.assign({}, valores.__referencias || {});
        candidatos.forEach(function(examen) {
            if (examen.referencia && !referencias[examen.id]) {
                referencias[examen.id] = examen.referencia;
            }
        });
        if (Object.keys(referencias).length > 0) valores.__referencias = referencias;

        var compuesto = existente || (typeof crearCompuesto === 'function' ? crearCompuesto() : null);
        if (!compuesto) {
            throw new Error('No se pudo crear el formulario de Bioquímica Preoperatoria.');
        }
        compuesto.tipo = 'perfil';
        compuesto.resultado = JSON.stringify(valores);
        compuesto.grupoPerfil = 'Bioquímica y coagulación';

        var indiceOriginal = existente ? lista.indexOf(existente) : lista.indexOf(candidatos[0]);
        var consumidos = new Set(candidatos);
        if (existente) consumidos.add(existente);
        var resultado = lista.filter(function(examen) { return !consumidos.has(examen); });
        var indiceInsercion = indiceOriginal < 0 ? resultado.length : lista.slice(0, indiceOriginal)
            .filter(function(examen) { return !consumidos.has(examen); }).length;
        resultado.splice(indiceInsercion, 0, compuesto);
        return resultado;
    }

    return {
        esAnalitoBioquimicaPreoperatoria: esAnalitoBioquimicaPreoperatoria,
        agruparBioquimicaPreoperatoria: agruparBioquimicaPreoperatoria
    };
});
