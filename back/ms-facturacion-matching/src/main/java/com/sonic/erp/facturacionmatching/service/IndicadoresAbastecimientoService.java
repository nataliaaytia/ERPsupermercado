package com.sonic.erp.facturacionmatching.service;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;

@Service
public class IndicadoresAbastecimientoService {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");

    public Resultado calcular(
            LocalDate desde,
            LocalDate hasta,
            LocalDate corte,
            List<Compromiso> compromisos,
            List<MovimientoRecepcion> movimientos,
            List<SolicitudCerrada> solicitudes
    ) {
        if (desde.isAfter(hasta)) {
            throw new IllegalArgumentException("La fecha inicial debe ser anterior o igual a la final.");
        }

        var entregas = calcularEntregas(desde, hasta, corte, compromisos, movimientos);
        var competencia = calcularCompetencia(desde, hasta, corte, solicitudes);
        var vencidos = entregas.stream()
                .filter(fila -> fila.fechaPactada().isBefore(corte) && fila.saldo() > 0)
                .toList();

        long completas = entregas.stream().filter(fila -> fila.saldo() == 0).count();
        long competitivas = competencia.stream()
                .filter(fila -> fila.proveedoresValidos().size() >= 2)
                .count();

        return new Resultado(
                desde, hasta, corte, OffsetDateTime.now(ZONA),
                new Indicador<>("KPI-01", "%", porcentaje(completas, entregas.size()),
                        completas, (long) entregas.size(), entregas),
                new Indicador<>("KPI-02", "%", porcentaje(competitivas, competencia.size()),
                        competitivas, (long) competencia.size(), competencia),
                new Indicador<>("KPI-03", "compromisos", BigDecimal.valueOf(vencidos.size()),
                        vencidos.size(), null, vencidos)
        );
    }

    private List<FilaCompromiso> calcularEntregas(
            LocalDate desde,
            LocalDate hasta,
            LocalDate corte,
            List<Compromiso> compromisos,
            List<MovimientoRecepcion> movimientos
    ) {
        var aceptadasPorLinea = new HashMap<LineaOrden, Long>();
        for (var movimiento : movimientos) {
            if (!movimiento.fecha().isAfter(corte)) {
                var linea = new LineaOrden(movimiento.idOrden(), movimiento.idDetalleOrden());
                aceptadasPorLinea.merge(linea, movimiento.cantidadNeta(), Long::sum);
            }
        }

        var porId = new LinkedHashMap<Long, Compromiso>();
        for (var compromiso : compromisos) {
            var previo = porId.putIfAbsent(compromiso.idCompromiso(), compromiso);
            if (previo != null && !previo.equals(compromiso)) {
                throw new IllegalArgumentException("Hay datos distintos para el mismo compromiso.");
            }
        }

        var ordenados = porId.values().stream()
                .filter(compromiso -> !compromiso.anulado())
                .filter(compromiso -> !compromiso.fechaPactada().isAfter(corte))
                .sorted(Comparator.comparing(Compromiso::fechaPactada)
                        .thenComparingLong(Compromiso::idCompromiso))
                .toList();

        var filas = new ArrayList<FilaCompromiso>();
        for (var compromiso : ordenados) {
            var linea = new LineaOrden(compromiso.idOrden(), compromiso.idDetalleOrden());
            long disponible = Math.max(0L, aceptadasPorLinea.getOrDefault(linea, 0L));
            long aceptada = Math.min(disponible, compromiso.cantidad());
            aceptadasPorLinea.put(linea, disponible - aceptada);

            if (enPeriodo(compromiso.fechaPactada(), desde, hasta)) {
                filas.add(new FilaCompromiso(
                        compromiso.idCompromiso(),
                        compromiso.idOrden(),
                        compromiso.idDetalleOrden(),
                        compromiso.fechaPactada(),
                        compromiso.cantidad(),
                        aceptada,
                        compromiso.cantidad() - aceptada));
            }
        }

        return List.copyOf(filas);
    }

    private List<FilaSolicitud> calcularCompetencia(
            LocalDate desde, LocalDate hasta, LocalDate corte, List<SolicitudCerrada> solicitudes
    ) {
        var porId = new LinkedHashMap<Long, SolicitudCerrada>();
        for (var solicitud : solicitudes) {
            var previa = porId.putIfAbsent(solicitud.idSolicitud(), solicitud);
            if (previa != null && !previa.equals(solicitud)) {
                throw new IllegalArgumentException("Hay datos distintos para la misma solicitud.");
            }
        }

        return porId.values().stream()
                .filter(solicitud -> !solicitud.anulada())
                .filter(solicitud -> enPeriodo(solicitud.fechaCierre(), desde, hasta))
                .filter(solicitud -> !solicitud.fechaCierre().isAfter(corte))
                .sorted(Comparator.comparing(SolicitudCerrada::fechaCierre)
                        .thenComparingLong(SolicitudCerrada::idSolicitud))
                .map(solicitud -> new FilaSolicitud(
                        solicitud.idSolicitud(),
                        solicitud.fechaCierre(),
                        solicitud.ofertas().stream()
                                .filter(Oferta::validaAlCierre)
                                .filter(oferta -> !oferta.fecha().isAfter(solicitud.fechaCierre()))
                                .map(Oferta::idProveedor)
                                .distinct()
                                .sorted()
                                .toList()))
                .toList();
    }

    private boolean enPeriodo(LocalDate fecha, LocalDate desde, LocalDate hasta) {
        return !fecha.isBefore(desde) && !fecha.isAfter(hasta);
    }

    private BigDecimal porcentaje(long numerador, long denominador) {
        if (denominador == 0) {
            return null;
        }
        return BigDecimal.valueOf(numerador).multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(denominador), 2, RoundingMode.HALF_UP);
    }

    private record LineaOrden(long idOrden, long idDetalleOrden) {
    }

    public record Compromiso(
            long idCompromiso, long idOrden, long idDetalleOrden,
            LocalDate fechaPactada, long cantidad, boolean anulado
    ) {
    }

    public record MovimientoRecepcion(
            long idOrden, long idDetalleOrden, LocalDate fecha, long cantidadNeta
    ) {
    }

    public record Oferta(long idProveedor, LocalDate fecha, boolean validaAlCierre) {
    }

    public record SolicitudCerrada(
            long idSolicitud, LocalDate fechaCierre, boolean anulada, List<Oferta> ofertas
    ) {
    }

    public record FilaCompromiso(
            long idCompromiso, long idOrden, long idDetalleOrden,
            LocalDate fechaPactada, long comprometida, long aceptada, long saldo
    ) {
    }

    public record FilaSolicitud(
            long idSolicitud, LocalDate fechaCierre, List<Long> proveedoresValidos
    ) {
    }

    public record Indicador<T>(
            String codigo, String unidad, BigDecimal valor,
            long numerador, Long denominador, List<T> detalle
    ) {
    }

    public record Resultado(
            LocalDate desde, LocalDate hasta, LocalDate corte, OffsetDateTime actualizadoEn,
            Indicador<FilaCompromiso> entregas,
            Indicador<FilaSolicitud> competencia,
            Indicador<FilaCompromiso> vencidos
    ) {
    }
}