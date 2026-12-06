(function(root, factory) {
    'use strict';
    var modulo = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = modulo;
    root.PerfilVeinteQuimica = modulo;
})(typeof window !== 'undefined' ? window : globalThis, function() {
    'use strict';

    var idCompuesto = 'quimica_sanguinea_perfil_veinte';
    var idsQuimica = [
        'trigliceridos',
        'colesterol_total',
        'colesterol_hdl',
        'colesterol_ldl',
        'glicemia_basal',
        'calcio',
        'fosforo',
        'acido_urico',
        'creatinina',
        'urea',
        'tgo',
        'tgp'
    ];
    var idsCoagulacionPreoperatoria = ['tiempo_protrombina', 'tiempo_tromboplastina'];
    function leerValores(resultado, examenId) {
        if (resultado && typeof resultado === 'object' && !Array.isArray(resultado)) {
            return Object.assign({}, resultado);
        }
        if (resultado == null || resultado === '') return {};
        if (typeof resultado !== 'string') {
            throw new Error('El resultado de ' + examenId + ' tiene un formato no válido.');
        }
        try {
            var valores = JSON.parse(resultado);
            if (!valores || typeof valores !== 'object' || Array.isArray(valores)) {
                throw new Error('El resultado de ' + examenId + ' no contiene un objeto.');
            }
            return valores;
        } catch (error) {
            throw new Error('No se pudieron leer los resultados guardados de ' + examenId + '.', { cause: error });
        }
    }

    function valorPresente(valor) {
        return valor != null && String(valor).trim() !== '';
    }

    function agregarValor(valores, referencias, id, valor, referencia) {
        if (valorPresente(valor) && !valorPresente(valores[id])) valores[id] = valor;
        if (valorPresente(referencia) && !valorPresente(referencias[id])) referencias[id] = referencia;
    }

    function agrupar(examenes, crearDesdeCatalogo, forzar) {
        var lista = Array.isArray(examenes) ? examenes.slice() : [];
        var compuesto = lista.find(function(examen) { return examen.id === idCompuesto; });
        var preoperatorio = lista.find(function(examen) { return examen.id === 'bioquimica_preoperatoria'; });
        var candidatos = lista.filter(function(examen) { return idsQuimica.indexOf(examen.id) !== -1; });

        if (!compuesto && !forzar) return lista;

        if (!compuesto) {
            compuesto = typeof crearDesdeCatalogo === 'function'
                ? crearDesdeCatalogo(idCompuesto)
                : null;
            if (!compuesto) {
                throw new Error('No se pudo crear el formulario de Química Sanguínea del Perfil Veinte.');
            }
        }

        var valores = leerValores(compuesto.resultado, idCompuesto);
        var referencias = Object.assign({}, valores.__referencias || {});
        candidatos.forEach(function(examen) {
            agregarValor(valores, referencias, examen.id, examen.resultado, examen.referencia || examen.refTexto);
        });

        var filasCoagulacion = [];
        if (preoperatorio) {
            var valoresPreoperatorio = leerValores(preoperatorio.resultado, 'bioquimica_preoperatoria');
            var referenciasPreoperatorio = valoresPreoperatorio.__referencias || {};
            idsQuimica.forEach(function(id) {
                agregarValor(valores, referencias, id, valoresPreoperatorio[id], referenciasPreoperatorio[id]);
            });
            if (!valorPresente(valores.__observaciones) && valorPresente(valoresPreoperatorio.__observaciones)) {
                valores.__observaciones = valoresPreoperatorio.__observaciones;
            }
            idsCoagulacionPreoperatoria.forEach(function(id) {
                var examenExistente = lista.find(function(examen) { return examen.id === id; });
                var examen = examenExistente || (typeof crearDesdeCatalogo === 'function'
                    ? crearDesdeCatalogo(id)
                    : null);
                if (!examen) {
                    throw new Error('No se pudo conservar el resultado preoperatorio de ' + id + '.');
                }
                if (!valorPresente(examen.resultado) && valorPresente(valoresPreoperatorio[id])) {
                    examen.resultado = valoresPreoperatorio[id];
                }
                if (!valorPresente(examen.referencia) && valorPresente(referenciasPreoperatorio[id])) {
                    examen.referencia = referenciasPreoperatorio[id];
                }
                examen.grupoPerfil = 'Coagulación';
                filasCoagulacion.push(examen);
            });
        }

        if (Object.keys(referencias).length) valores.__referencias = referencias;
        compuesto.tipo = 'perfil';
        compuesto.resultado = JSON.stringify(valores);
        compuesto.grupoPerfil = 'Química Sanguínea';

        var consumidos = new Set(candidatos);
        if (preoperatorio) consumidos.add(preoperatorio);
        if (lista.indexOf(compuesto) !== -1) consumidos.add(compuesto);
        var resultado = lista.filter(function(examen) { return !consumidos.has(examen); });
        var indiceReferencia = lista.findIndex(function(examen) {
            return candidatos.indexOf(examen) !== -1 || examen === preoperatorio || examen === compuesto;
        });
        var indiceInsercion = indiceReferencia < 0
            ? resultado.length
            : lista.slice(0, indiceReferencia).filter(function(examen) { return !consumidos.has(examen); }).length;
        resultado.splice(indiceInsercion, 0, compuesto);
        filasCoagulacion.forEach(function(examen) {
            if (!resultado.some(function(item) { return item.id === examen.id; })) resultado.push(examen);
        });
        return resultado;
    }

    return {
        idCompuesto: idCompuesto,
        idsQuimica: idsQuimica.slice(),
        agrupar: agrupar
    };
});
