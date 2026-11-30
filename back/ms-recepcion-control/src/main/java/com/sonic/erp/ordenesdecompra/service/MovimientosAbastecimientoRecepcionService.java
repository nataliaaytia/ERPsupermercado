package com.sonic.erp.ordenesdecompra.service;

import com.sonic.erp.ordenesdecompra.entity.DetalleRecepcion;
import com.sonic.erp.ordenesdecompra.entity.MovimientoRecepcionAbastecimiento;
import com.sonic.erp.ordenesdecompra.entity.Recepcion;
import com.sonic.erp.ordenesdecompra.repository.MovimientoRecepcionAbastecimientoRepository;
import com.sonic.erp.ordenesdecompra.repository.RecepcionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class MovimientosAbastecimientoRecepcionService {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");

    private static final Set<String> ESTADOS_POST_AUTORIZACION = Set.of(
            "AUTORIZADA", "VALIDADA", "DISPONIBLE_DESPACHO", "RECHAZADO_DESPACHO");

    private final MovimientoRecepcionAbastecimientoRepository movimientos;
    private final RecepcionRepository recepciones;

    @Transactional
    public void registrarAutorizacion(Recepcion recepcion, List<DetalleRecepcion> detalles) {
        if (recepcion.getIdOrden() == null
                || yaPasoPorAutorizacion(recepcion.getEstado())
                || movimientos.existsByIdRecepcion(recepcion.getIdRecepcion())) {
            return;
        }

        LocalDate fecha = LocalDate.now(ZONA);

        movimientos.saveAll(detalles.stream()
                .map(detalle -> new MovimientoRecepcionAbastecimiento(
                        recepcion.getIdRecepcion(), recepcion.getIdOrden(),
                        detalle.getProductoId(), fecha, detalle.getCantidadAceptada()))
                .toList());
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<Movimiento> consultar(Long idOrden, LocalDate corte) {
        var registrados = movimientos.findByIdOrdenOrderByFechaAscIdMovimientoAsc(idOrden);
        var recepcionesConHistorial = registrados.stream()
                .map(MovimientoRecepcionAbastecimiento::getIdRecepcion)
                .collect(Collectors.toSet());

        for (var recepcion : recepciones.findByIdOrden(idOrden)) {
            if (!recepcion.getFecha().isAfter(corte)
                    && yaPasoPorAutorizacion(recepcion.getEstado())
                    && !recepcionesConHistorial.contains(recepcion.getIdRecepcion())) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "La recepción " + recepcion.getIdRecepcion()
                                + " no tiene historial de autorización para calcular el corte.");
            }
        }

        return registrados.stream()
                .filter(movimiento -> !movimiento.getFecha().isAfter(corte))
                .map(movimiento -> new Movimiento(
                        movimiento.getIdOrden(), movimiento.getProductoId(),
                        movimiento.getFecha(), movimiento.getCantidadNeta()))
                .toList();
    }

    private boolean yaPasoPorAutorizacion(String estado) {
        return estado != null
                && ESTADOS_POST_AUTORIZACION.contains(estado.strip().toUpperCase(Locale.ROOT));
    }

    public record Movimiento(
            Long idOrden, Long productoId, LocalDate fecha, Integer cantidadNeta
    ) {
    }
}