package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.DashboardKpi06Response;
import com.sonic.erp.facturacionmatching.dto.response.DashboardKpi06Response.FacturaEvaluadaKpiItem;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.ValidacionMatching;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.ValidacionMatchingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DashboardFacturacionService {

    private static final BigDecimal META_KPI_06 = new BigDecimal("95.00");

    private static final Set<String> ROLES_PERMITIDOS_DASHBOARD = Set.of(
            "RESPONSABLE_FINANCIERO", "ENCARGADO_FACTURACION", "ADMIN", "AUDITOR", "TESORERIA"
    );

    private final ValidacionMatchingRepository validacionRepository;

    @Transactional(readOnly = true)
    public DashboardKpi06Response calcularKpi06(
            LocalDate fechaDesde,
            LocalDate fechaHasta,
            LocalDate fechaCorte,
            Long idProveedor,
            String rolHeader) {

        String rolNormalizado = (rolHeader != null && !rolHeader.isBlank())
                ? rolHeader.trim().toUpperCase()
                : "RESPONSABLE_FINANCIERO";

        if (!ROLES_PERMITIDOS_DASHBOARD.contains(rolNormalizado)) {
            throw new NegocioException(
                    "El rol '" + rolNormalizado + "' no tiene permiso para consultar el dashboard de control de facturación.",
                    HttpStatus.FORBIDDEN
            );
        }

        LocalDate corte = (fechaCorte != null) ? fechaCorte : LocalDate.now();
        if (fechaDesde != null && fechaHasta != null && fechaDesde.isAfter(fechaHasta)) {
            throw new NegocioException("La fechaDesde no puede ser posterior a fechaHasta.", HttpStatus.BAD_REQUEST);
        }

        LocalDateTime corteFinDia = corte.atTime(LocalTime.MAX);

        //traer evaluaciones hasta la fecha de corte ordenadas por version e intento mas reciente
        List<ValidacionMatching> evaluacionesBrutas =
                validacionRepository.buscarEvaluacionesHastaCorte(corteFinDia, idProveedor);

        //conservar una sola evaluacion vigente por idFactura
        Map<Long, ValidacionMatching> vigentesPorFactura = new LinkedHashMap<>();
        for (ValidacionMatching val : evaluacionesBrutas) {
            Long idFactura = val.getFactura().getIdFactura();
            vigentesPorFactura.putIfAbsent(idFactura, val);
        }

        int evaluacionesDescartadas = evaluacionesBrutas.size() - vigentesPorFactura.size();

        //filtrar por periodo sobre la evaluacion vigente
        List<ValidacionMatching> evaluacionesPeriodo = vigentesPorFactura.values().stream()
                .filter(v -> {
                    LocalDate fechaEval = v.getFechaValidacion().toLocalDate();
                    boolean cumpleDesde = (fechaDesde == null) || !fechaEval.isBefore(fechaDesde);
                    boolean cumpleHasta = (fechaHasta == null) || !fechaEval.isAfter(fechaHasta);
                    return cumpleDesde && cumpleHasta;
                })
                .toList();

        //clasificar conformes vs observadas y construir desglose
        int conformes = 0;
        int observadas = 0;

        List<FacturaEvaluadaKpiItem> detalle = evaluacionesPeriodo.stream()
                .map(v -> {
                    FacturaProveedor f = v.getFactura();
                    String resultadoVal = (v.getResultado() != null) ? v.getResultado().trim().toUpperCase() : "";
                    boolean esConforme = "APROBADA".equals(resultadoVal)
                            || "VALIDADA".equals(resultadoVal)
                            || "CONFORME".equals(resultadoVal);

                    return FacturaEvaluadaKpiItem.builder()
                            .idFactura(f.getIdFactura())
                            .numeroFactura(f.getNumero())
                            .idOrden(f.getIdOrden())
                            .idProveedor(f.getIdProveedor())
                            .razonSocialProveedor(f.getRazonSocialProveedor())
                            .fechaEmision(f.getFechaEmision())
                            .montoTotal(f.getMontoTotal())
                            .idValidacionVigente(v.getIdValidacion())
                            .versionVigente(v.getVersionFactura())
                            .fechaEvaluacionVigente(v.getFechaValidacion())
                            .estadoMatching(esConforme ? "CONFORME" : "OBSERVADA")
                            .conciliadaCorrectamente(esConforme)
                            .detalleDiferencia(esConforme ? "Sin diferencias" : obtenerMotivoObservacion(v))
                            .build();
                })
                .toList();

        for (FacturaEvaluadaKpiItem item : detalle) {
            if (item.isConciliadaCorrectamente()) {
                conformes++;
            } else {
                observadas++;
            }
        }

        int totalEvaluadas = detalle.size();

        //calcular KPI-06 = (conformes / total evaluadas) * 100
        BigDecimal porcentajeKpi = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (totalEvaluadas > 0) {
            porcentajeKpi = BigDecimal.valueOf(conformes)
                    .multiply(BigDecimal.valueOf(100))
                    .divide(BigDecimal.valueOf(totalEvaluadas), 2, RoundingMode.HALF_UP);
        }

        //evaluar semaforo (Verde >= 95%, Amarillo 85%-94.99%, Rojo < 85%)
        String semaforo;
        String interpretacion;
        boolean cumpleMeta = false;

        if (totalEvaluadas == 0) {
            semaforo = "SIN_DATOS";
            interpretacion = "No existen facturas con evaluación vigente en el período seleccionado.";
        } else if (porcentajeKpi.compareTo(META_KPI_06) >= 0) {
            semaforo = "VERDE";
            interpretacion = "Alta precisión en la conciliación (meta >= 95% alcanzada).";
            cumpleMeta = true;
        } else if (porcentajeKpi.compareTo(new BigDecimal("85.00")) >= 0) {
            semaforo = "AMARILLO";
            interpretacion = "Cumplimiento moderado (85% - 94.99%); existen diferencias que requieren revisión.";
        } else {
            semaforo = "ROJO";
            interpretacion = "Alto nivel de inconsistencias en las facturas (< 85%); requiere revisión operativa.";
        }

        return DashboardKpi06Response.builder()
                .codigoKpi("KPI-06")
                .nombreKpi("Porcentaje de facturas conciliadas correctamente")
                .unidadMedida("%")
                .fechaDesde(fechaDesde)
                .fechaHasta(fechaHasta)
                .fechaCorte(corte)
                .rolConsultante(rolNormalizado)
                .porcentajeConciliadas(porcentajeKpi)
                .metaPorcentaje(META_KPI_06)
                .cumpleMeta(cumpleMeta)
                .semaforo(semaforo)
                .interpretacion(interpretacion)
                .totalFacturasEvaluadas(totalEvaluadas)
                .facturasConciliadasCorrectamente(conformes)
                .facturasConDiferencias(observadas)
                .evaluacionesHistoricasDescartadasPorVigencia(evaluacionesDescartadas)
                .detalleFacturas(detalle)
                .build();
    }

    private String obtenerMotivoObservacion(ValidacionMatching v) {
        if (v.getObservacion() != null && !v.getObservacion().isBlank()) {
            return v.getObservacion();
        }
        return "Discrepancia detectada en matching (" + v.getResultado() + ")";
    }
}