
package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.ToleranciaPrecioRequest;
import com.sonic.erp.facturacionmatching.dto.response.ToleranciaPrecioResponse;
import com.sonic.erp.facturacionmatching.entity.ToleranciaPrecio;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.ToleranciaPrecioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ToleranciaPrecioService {

    private final ToleranciaPrecioRepository repository;

    @Transactional
    public ToleranciaPrecioResponse registrar(ToleranciaPrecioRequest request) {

        if (request == null) {
            throw new NegocioException(
                    "La solicitud no puede estar vacía.",
                    HttpStatus.BAD_REQUEST
            );
        }

        if (!Boolean.TRUE.equals(request.permisoConfiguracion())) {
            throw new NegocioException(
                    "No tiene permiso para configurar tolerancias de precio.",
                    HttpStatus.FORBIDDEN
            );
        }

        if (request.usuario() == null || request.usuario().isBlank()) {
            throw new NegocioException(
                    "Debe especificar el usuario responsable.",
                    HttpStatus.BAD_REQUEST
            );
        }

        if (request.valor() == null || request.valor().compareTo(BigDecimal.ZERO) < 0) {
            throw new NegocioException(
                    "La tolerancia no puede ser negativa",
                    HttpStatus.BAD_REQUEST
            );
        }

        String tipo = request.tipo() == null
                ? ""
                : request.tipo().trim().toUpperCase();

        if (!tipo.equals("ABSOLUTA") && !tipo.equals("PORCENTUAL")) {
            throw new NegocioException(
                    "El tipo de tolerancia debe ser ABSOLUTA o PORCENTUAL.",
                    HttpStatus.BAD_REQUEST
            );
        }

        repository.findTopByVigenteTrueOrderByVersionDesc()
                .ifPresent(toleranciaVigente -> {
                    toleranciaVigente.setVigente(false);
                    repository.save(toleranciaVigente);
                });

        int nuevaVersion = repository.findTopByOrderByVersionDesc()
                .map(t -> t.getVersion() + 1)
                .orElse(1);

        ToleranciaPrecio tolerancia = new ToleranciaPrecio();
        tolerancia.setTipo(tipo);
        tolerancia.setValor(request.valor());
        tolerancia.setVersion(nuevaVersion);
        tolerancia.setUsuario(request.usuario().trim());
        tolerancia.setFechaRegistro(LocalDateTime.now());
        tolerancia.setVigente(true);

        ToleranciaPrecio guardada = repository.save(tolerancia);

        return convertirRespuesta(guardada);
    }

    @Transactional(readOnly = true)
    public ToleranciaPrecioResponse consultarVigente() {

        return repository.findTopByVigenteTrueOrderByVersionDesc()
                .map(this::convertirRespuesta)
                .orElseThrow(() -> new NegocioException(
                        "No existe una tolerancia de precio vigente.",
                        HttpStatus.NOT_FOUND
                ));
    }

    @Transactional(readOnly = true)
    public List<ToleranciaPrecioResponse> consultarHistorial() {

        return repository.findAllByOrderByVersionDesc()
                .stream()
                .map(this::convertirRespuesta)
                .toList();
    }

    private ToleranciaPrecioResponse convertirRespuesta(ToleranciaPrecio tolerancia) {

        return new ToleranciaPrecioResponse(
                tolerancia.getIdTolerancia(),
                tolerancia.getTipo(),
                tolerancia.getValor(),
                tolerancia.getVersion(),
                tolerancia.getUsuario(),
                tolerancia.getFechaRegistro(),
                tolerancia.getVigente()
        );
    }
}
