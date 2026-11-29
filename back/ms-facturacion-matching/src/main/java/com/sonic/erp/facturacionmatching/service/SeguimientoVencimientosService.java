package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.SeguimientoVencimientosResponse;
import com.sonic.erp.facturacionmatching.dto.response.SeguimientoVencimientosResponse.ObligacionVencimientoItem;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class SeguimientoVencimientosService {

    private static final Set<String> FILTROS_VALIDOS = Set.of(
            "TODOS", "VENCIDA", "PROXIMA", "EN_PLAZO", "SIN_PROGRAMAR"
    );

    private final FacturaProveedorRepository facturaRepository;

    @Transactional(readOnly = true)
    public SeguimientoVencimientosResponse consultarObligacionesPorVencimiento(
            String estadoVencimiento,
            LocalDate fechaCorte,
            Integer diasProximo,
            Long idProveedor,
            LocalDate fechaDesde,
            LocalDate fechaHasta) {

        LocalDate corte = (fechaCorte != null) ? fechaCorte : LocalDate.now();
        int ventanaProximo = (diasProximo != null) ? diasProximo : 7;

        if (ventanaProximo < 0) {
            throw new NegocioException("El parámetro diasProximo no puede ser negativo.", HttpStatus.BAD_REQUEST);
        }

        if (fechaDesde != null && fechaHasta != null && fechaDesde.isAfter(fechaHasta)) {
            throw new NegocioException("La fechaDesde no puede ser posterior a fechaHasta.", HttpStatus.BAD_REQUEST);
        }

        String filtroNormalizado = (estadoVencimiento != null && !estadoVencimiento.isBlank())
                ? estadoVencimiento.trim().toUpperCase()
                : "TODOS";

        if (!FILTROS_VALIDOS.contains(filtroNormalizado)) {
            throw new NegocioException(
                    "Filtro de vencimiento inválido: '" + estadoVencimiento
                            + "'. Valores permitidos: TODOS, VENCIDA, PROXIMA, EN_PLAZO, SIN_PROGRAMAR.",
                    HttpStatus.BAD_REQUEST
            );
        }

        //obtener obligaciones activas con saldo > 0 (excluye ANULADA y SALDADA)
        List<FacturaProveedor> vigentes = facturaRepository.buscarObligacionesConSaldoVigentes(
                idProveedor, fechaDesde, fechaHasta
        );

        //clasificar cada obligacion respecto a la fecha de corte
        List<ObligacionVencimientoItem> todasClasificadas = vigentes.stream()
                .filter(f -> f.getSaldoEfectivo() != null && f.getSaldoEfectivo().compareTo(BigDecimal.ZERO) > 0)
                .map(f -> clasificarObligacion(f, corte, ventanaProximo))
                .toList();

        //calcular métricas globales antes de aplicar filtro específico
        int cantVencidas = 0;
        int cantProximas = 0;
        int cantEnPlazo = 0;
        int cantSinProgramar = 0;
        BigDecimal totalVencido = BigDecimal.ZERO;
        BigDecimal totalProximo = BigDecimal.ZERO;
        BigDecimal totalEnPlazo = BigDecimal.ZERO;

        for (ObligacionVencimientoItem item : todasClasificadas) {
            switch (item.getEstadoVencimiento()) {
                case "VENCIDA" -> {
                    cantVencidas++;
                    totalVencido = totalVencido.add(item.getSaldoPendiente());
                }
                case "PROXIMA" -> {
                    cantProximas++;
                    totalProximo = totalProximo.add(item.getSaldoPendiente());
                }
                case "EN_PLAZO" -> {
                    cantEnPlazo++;
                    totalEnPlazo = totalEnPlazo.add(item.getSaldoPendiente());
                }
                default -> cantSinProgramar++;
            }
        }

        //filtrar listado segun criterio solicitado
        List<ObligacionVencimientoItem> filtradas = "TODOS".equals(filtroNormalizado)
                ? todasClasificadas
                : todasClasificadas.stream()
                .filter(i -> filtroNormalizado.equals(i.getEstadoVencimiento()))
                .toList();

        BigDecimal saldoTotalListado = filtradas.stream()
                .map(ObligacionVencimientoItem::getSaldoPendiente)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return SeguimientoVencimientosResponse.builder()
                .fechaCorte(corte)
                .diasProximo(ventanaProximo)
                .filtroEstadoVencimiento(filtroNormalizado)
                .totalObligaciones(filtradas.size())
                .cantidadVencidas(cantVencidas)
                .cantidadProximas(cantProximas)
                .cantidadEnPlazo(cantEnPlazo)
                .cantidadSinProgramar(cantSinProgramar)
                .montoTotalVencido(totalVencido)
                .montoTotalProximo(totalProximo)
                .montoTotalEnPlazo(totalEnPlazo)
                .saldoTotalPendiente(saldoTotalListado)
                .obligaciones(filtradas)
                .build();
    }

    private ObligacionVencimientoItem clasificarObligacion(
            FacturaProveedor f, LocalDate corte, int ventanaProximo) {

        LocalDate vencimiento = f.getFechaVencimiento();
        String estadoVencimiento;
        Long diasDiferencia;
        String prioridad;

        if (vencimiento == null) {
            estadoVencimiento = "SIN_PROGRAMAR";
            diasDiferencia = null;
            prioridad = "BAJA";
        } else {
            diasDiferencia = ChronoUnit.DAYS.between(corte, vencimiento);
            if (vencimiento.isBefore(corte)) {
                estadoVencimiento = "VENCIDA";
                prioridad = "ALTA";
            } else if (!vencimiento.isAfter(corte.plusDays(ventanaProximo))) {
                estadoVencimiento = "PROXIMA";
                prioridad = "MEDIA";
            } else {
                estadoVencimiento = "EN_PLAZO";
                prioridad = "BAJA";
            }
        }

        return ObligacionVencimientoItem.builder()
                .idFactura(f.getIdFactura())
                .numeroFactura(f.getNumero())
                .idOrden(f.getIdOrden())
                .idProveedor(f.getIdProveedor())
                .nitProveedor(f.getNitProveedor())
                .razonSocialProveedor(f.getRazonSocialProveedor())
                .fechaEmision(f.getFechaEmision())
                .fechaVencimiento(vencimiento)
                .condicionPago(f.getCondicionPago())
                .moneda(f.getMoneda())
                .montoTotal(f.getMontoTotal())
                .saldoPendiente(f.getSaldoEfectivo())
                .estadoFactura(f.getEstado())
                .estadoVencimiento(estadoVencimiento)
                .diasDiferencia(diasDiferencia)
                .prioridad(prioridad)
                .build();
    }
}