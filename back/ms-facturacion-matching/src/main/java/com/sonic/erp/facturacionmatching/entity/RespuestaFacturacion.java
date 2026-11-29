package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "respuesta_facturacion")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RespuestaFacturacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idRespuesta;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_solicitud", nullable = false)
    private SolicitudEnvioFacturacion solicitudEnvio;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(name = "version_factura", nullable = false)
    private Integer versionFactura;

    @Column(name = "response_event_id", nullable = false, unique = true, length = 100)
    private String responseEventId;

    @Column(name = "correlation_id", nullable = false, length = 100)
    private String correlationId;

    @Column(name = "event_id_original", nullable = false, length = 100)
    private String eventIdOriginal;

    @Column(nullable = false, length = 30)
    private String resultado; // ACEPTADA, RECHAZADA

    @Column(nullable = false, length = 1000)
    private String motivo;

    @Column(name = "codigo_externo_facturacion", length = 100)
    private String codigoExternoFacturacion;

    @Column(name = "fecha_respuesta_externa")
    private LocalDateTime fechaRespuestaExterna;

    @Column(name = "fecha_recepcion_erp", nullable = false)
    private LocalDateTime fechaRecepcionErp;

    @Column(name = "payload_crudo_json", columnDefinition = "TEXT")
    private String payloadCrudoJson;
}