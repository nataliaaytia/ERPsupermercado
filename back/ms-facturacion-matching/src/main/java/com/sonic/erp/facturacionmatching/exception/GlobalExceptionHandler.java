package com.sonic.erp.facturacionmatching.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import lombok.RequiredArgsConstructor;
import java.util.LinkedHashMap;

import java.time.LocalDateTime;
import java.util.Map;

@RestControllerAdvice
@RequiredArgsConstructor
public class GlobalExceptionHandler {

    private final FacturaProveedorRepository facturas;

    @ExceptionHandler(NegocioException.class)
    public ResponseEntity handleNegocio(NegocioException ex) {
        return ResponseEntity.status(ex.getStatus()).body(Map.of(
                "timestamp", LocalDateTime.now().toString(),
                "status", ex.getStatus().value(),
                "error", ex.getMessage()
        ));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity handleValidacion(MethodArgumentNotValidException ex) {
        String msg = ex.getBindingResult().getFieldErrors().stream()
                .map(err -> err.getField() + ": " + err.getDefaultMessage())
                .findFirst()
                .orElse("Datos de entrada inválidos");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "timestamp", LocalDateTime.now().toString(),
                "status", 400,
                "error", msg
        ));
    }

    @ExceptionHandler(FacturaDuplicadaException.class)
    public ResponseEntity<Map<String, Object>> handleFacturaDuplicada(
            FacturaDuplicadaException ex
    ) {
        var existente = facturas.buscarPorProveedorYNumeroNormalizado(
                ex.getIdProveedor(), ex.getNumeroFactura());

        if (existente.isEmpty()) {
            return ResponseEntity.internalServerError().body(Map.of(
                    "status", 500,
                    "error", "No se pudo registrar la factura."
            ));
        }

        var factura = existente.get();
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                "status", 409,
                "codigo", "FACTURA_DUPLICADA",
                "error", ex.getMessage(),
                "idFacturaExistente", factura.getIdFactura(),
                "numeroFacturaExistente", factura.getNumero()
        ));
    }}