package com.sonic.erp.cotizaciones.controller;

import com.sonic.erp.cotizaciones.entity.OfertaProveedor;
import com.sonic.erp.cotizaciones.repository.OfertaProveedorRepository;
import com.sonic.erp.cotizaciones.repository.SolicitudCotizacionRepository;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@RestController
@RequestMapping("/api/solicitudes-cotizacion/abastecimiento")
public class CierresAbastecimientoController {

    private static final Set<String> ESTADOS_OFERTA_EXCLUIDOS =
            Set.of("ANULADA", "CANCELADA", "INVALIDA");

    private final SolicitudCotizacionRepository solicitudes;
    private final OfertaProveedorRepository ofertas;

    public CierresAbastecimientoController(
            SolicitudCotizacionRepository solicitudes,
            OfertaProveedorRepository ofertas
    ) {
        this.solicitudes = solicitudes;
        this.ofertas = ofertas;
    }

    @GetMapping("/cierres")
    @Transactional(readOnly = true)
    public Resultado consultar(
            @RequestParam("desde")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam("hasta")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam("corte")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate corte
    ) {
        if (desde.isAfter(hasta)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "La fecha inicial debe ser anterior o igual a la final.");
        }

        LocalDate limite = hasta.isBefore(corte) ? hasta : corte;
        var cierres = new ArrayList<SolicitudCerrada>();
        var sinFechaCierre = new ArrayList<Long>();

        if (limite.isBefore(desde)) {
            return new Resultado(List.of(), List.of());
        }

        for (var solicitud : solicitudes.findByEstadoIgnoreCase("CERRADA")) {
            LocalDate fechaCierre = solicitud.getFechaCierre();

            if (fechaCierre == null) {
                if (solicitud.getFecha() == null || !solicitud.getFecha().isAfter(limite)) {
                    sinFechaCierre.add(solicitud.getIdSolicitud());
                }
                continue;
            }

            if (fechaCierre.isBefore(desde) || fechaCierre.isAfter(limite)) {
                continue;
            }

            var candidatas = ofertas.findBySolicitud_IdSolicitud(solicitud.getIdSolicitud())
                    .stream()
                    .filter(oferta -> ofertaValidaAlCierre(oferta, fechaCierre))
                    .map(oferta -> new OfertaValida(
                            oferta.getProveedorId(), oferta.getFecha(), true))
                    .toList();

            cierres.add(new SolicitudCerrada(
                    solicitud.getIdSolicitud(), fechaCierre, false, candidatas));
        }

        return new Resultado(List.copyOf(cierres), List.copyOf(sinFechaCierre));
    }

    private boolean ofertaValidaAlCierre(OfertaProveedor oferta, LocalDate cierre) {
        String estado = oferta.getEstado() == null
                ? "" : oferta.getEstado().strip().toUpperCase(Locale.ROOT);

        return oferta.getProveedorId() != null
                && oferta.getFecha() != null
                && !oferta.getFecha().isAfter(cierre)
                && oferta.getValidez() != null
                && !oferta.getValidez().isBefore(cierre)
                && !ESTADOS_OFERTA_EXCLUIDOS.contains(estado);
    }

    public record Resultado(
            List<SolicitudCerrada> solicitudes,
            List<Long> sinFechaCierre
    ) {
    }

    public record SolicitudCerrada(
            Long idSolicitud, LocalDate fechaCierre, boolean anulada, List<OfertaValida> ofertas
    ) {
    }

    public record OfertaValida(Long idProveedor, LocalDate fecha, boolean validaAlCierre) {
    }
}