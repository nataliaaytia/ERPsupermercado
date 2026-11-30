package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.Compromiso;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.MovimientoRecepcion;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.Oferta;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.SolicitudCerrada;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class IndicadoresAbastecimientoServiceTest {

    private final IndicadoresAbastecimientoService servicio =
            new IndicadoresAbastecimientoService();

    private final LocalDate desde = LocalDate.of(2026, 11, 1);
    private final LocalDate corte = LocalDate.of(2026, 11, 20);
    private final LocalDate vencimiento = LocalDate.of(2026, 11, 10);

    @Test
    void reproduceLosTresEjemplosDeJira() {
        var compromisos = IntStream.rangeClosed(1, 10)
                .mapToObj(i -> new Compromiso(
                        i, 1, i, i <= 5 ? vencimiento : corte, 10, false))
                .toList();

        var recepciones = IntStream.rangeClosed(1, 10)
                .filter(i -> i != 5)
                .mapToObj(i -> new MovimientoRecepcion(
                        1, i, vencimiento, i == 4 ? 8 : 10))
                .toList();

        var ofertasCompetitivas = List.of(
                new Oferta(1, desde, true),
                new Oferta(1, desde.plusDays(1), true),
                new Oferta(2, desde, true));

        var solicitudes = List.of(
                new SolicitudCerrada(1, vencimiento, false, ofertasCompetitivas),
                new SolicitudCerrada(2, vencimiento, false, ofertasCompetitivas),
                new SolicitudCerrada(3, vencimiento, false, ofertasCompetitivas),
                new SolicitudCerrada(4, vencimiento, false, List.of(new Oferta(1, desde, true))),
                new SolicitudCerrada(5, vencimiento, false, List.of()));

        var resultado = servicio.calcular(desde, corte, corte, compromisos, recepciones, solicitudes);

        assertEquals(new BigDecimal("80.00"), resultado.entregas().valor());
        assertEquals(new BigDecimal("60.00"), resultado.competencia().valor());
        assertEquals(BigDecimal.valueOf(2), resultado.vencidos().valor());
        assertEquals(List.of(4L, 5L), resultado.vencidos().detalle().stream()
                .map(fila -> fila.idCompromiso()).toList());
    }

    @Test
    void asignaPrimeroAlCompromisoAnteriorYDescuentaReversosAlCorte() {
        var compromisos = List.of(
                new Compromiso(1, 1, 1, desde.minusDays(1), 10, false),
                new Compromiso(2, 1, 1, vencimiento, 10, false),
                new Compromiso(3, 1, 1, vencimiento, 10, true));

        var recepciones = List.of(
                new MovimientoRecepcion(1, 1, desde, 20),
                new MovimientoRecepcion(1, 1, vencimiento, -3),
                new MovimientoRecepcion(1, 1, corte.plusDays(1), 3));

        var resultado = servicio.calcular(
                desde, corte, corte, compromisos, recepciones, List.of());

        assertEquals(1, resultado.entregas().detalle().size());
        var fila = resultado.entregas().detalle().get(0);
        assertEquals(2L, fila.idCompromiso());
        assertEquals(7L, fila.aceptada());
        assertEquals(3L, fila.saldo());
        assertEquals(BigDecimal.ONE, resultado.vencidos().valor());
    }

    @Test
    void devuelveSinDatoParaTasasYZeroParaConteosVacios() {
        var resultado = servicio.calcular(
                desde, corte, corte, List.of(), List.of(), List.of());

        assertNull(resultado.entregas().valor());
        assertNull(resultado.competencia().valor());
        assertEquals(BigDecimal.ZERO, resultado.vencidos().valor());
        assertTrue(resultado.vencidos().detalle().isEmpty());
    }
}