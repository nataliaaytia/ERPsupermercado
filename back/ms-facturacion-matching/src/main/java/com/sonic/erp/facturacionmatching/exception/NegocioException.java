package com.sonic.erp.facturacionmatching.exception;

import org.springframework.http.HttpStatus;
import lombok.Getter;

@Getter
public class NegocioException extends RuntimeException {
    private final HttpStatus status;

    public NegocioException(String message, HttpStatus status) {
        super(message);
        this.status = status;
    }
}