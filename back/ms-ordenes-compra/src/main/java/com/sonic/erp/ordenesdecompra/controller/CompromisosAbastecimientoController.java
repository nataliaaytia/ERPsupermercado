package com.sonic.erp.ordenesdecompra.controller;

import com.sonic.erp.ordenesdecompra.repository.CompromisoEntregaRepository;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@RestController
@RequestMapping("/api/compromisos-entrega")
public class CompromisosAbastecimientoController {

    private static final Set<String> ESTADOS_ANULADOS =
            Set.of("ANULADO", "ANULADA", "CANCELADO", "CANCELADA");

    private final CompromisoEntregaRepository compromisos;

    public CompromisosAbastecimientoController(CompromisoEntregaRepository compromisos) {
        this.compromisos = compromisos;
    }

    @GetMapping("/abastecimiento")
    public List<CompromisoAbastecimiento> consultar(
            @RequestParam("corte")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate corte
    ) {
        return compromisos.buscarParaAbastecimientoHasta(corte).stream()
                .map(compromiso -> {
                    var linea = compromiso.getDetalleOrden();
                    var orden = linea.getOrdenCompra();
                    var fechaAnulacion = orden.getFechaAnulacion();

                    if (esAnulado(orden.getEstado()) && fechaAnulacion == null) {
                        throw new ResponseStatusException(
                                HttpStatus.CONFLICT,
                                "La orden " + orden.getIdOrden() + " no tiene fecha de anulación.");
                    }

                    boolean anuladaAlCorte = fechaAnulacion != null
                            && !fechaAnulacion.toLocalDate().isAfter(corte);

                    return new CompromisoAbastecimiento(
                            compromiso.getIdCompromiso(),
                            orden.getIdOrden(),
                            linea.getIdDetalle(),
                            compromiso.getFechaEntrega(),
                            compromiso.getCantidad(),
                            anuladaAlCorte || esAnulado(compromiso.getEstado()));
                })
                .toList();
    }

    private boolean esAnulado(String estado) {
        return estado != null
                && ESTADOS_ANULADOS.contains(estado.strip().toUpperCase(Locale.ROOT));
    }

    public record CompromisoAbastecimiento(
            Long idCompromiso,
            Long idOrden,
            Long idDetalleOrden,
            LocalDate fechaPactada,
            Integer cantidad,
            boolean anulado
    ) {
    }
}