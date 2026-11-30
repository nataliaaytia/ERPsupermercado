package com.sonic.erp.facturacionmatching.dto.response;

import com.sonic.erp.facturacionmatching.entity.AprobacionFactura;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
public class AprobacionFacturaResponse {

    private final Long idAprobacion;
    private final Long idFactura;
    private final Integer versionFactura;
    private final LocalDateTime fechaAprobacion;
    private final String aprobador;
    private final Long idValidacionMatching;
    private final String resultadoMatching;

    public AprobacionFacturaResponse(AprobacionFactura aprobacion) {
        this.idAprobacion = aprobacion.getIdAprobacion();
        this.idFactura = aprobacion.getFactura().getIdFactura();
        this.versionFactura = aprobacion.getVersionFactura();
        this.fechaAprobacion = aprobacion.getFechaAprobacion();
        this.aprobador = aprobacion.getAprobador();
        this.idValidacionMatching = aprobacion.getIdValidacionMatching();
        this.resultadoMatching = aprobacion.getResultadoMatching();
    }
}