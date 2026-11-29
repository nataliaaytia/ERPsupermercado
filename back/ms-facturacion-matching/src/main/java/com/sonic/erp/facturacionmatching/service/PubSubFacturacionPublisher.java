package com.sonic.erp.facturacionmatching.service;

import com.google.api.gax.core.FixedCredentialsProvider;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.cloud.pubsub.v1.Publisher;
import com.google.protobuf.ByteString;
import com.google.pubsub.v1.PubsubMessage;
import com.google.pubsub.v1.TopicName;
import com.sonic.erp.facturacionmatching.entity.SolicitudEnvioFacturacion;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

@Service
public class PubSubFacturacionPublisher {

    @Value("${gcp.pubsub.project-id:project-a96e5fe1-5ba6-4698-a85}")
    private String projectId;

    @Value("${gcp.pubsub.topic-facturacion:ucb-sis323-sub-f}")
    private String topicId;

    @Value("${gcp.pubsub.credentials-path:gcp-credentials.json}")
    private String credentialsPath;

    @Value("${gcp.pubsub.credentials-json:}")
    private String credentialsJson;

    public String getNombreTopicoCompleto() {
        return TopicName.of(projectId, topicId).toString();
    }

    private GoogleCredentials obtenerCredenciales() throws Exception {
        if (credentialsJson != null && !credentialsJson.isBlank()) {
            try (InputStream is = new ByteArrayInputStream(credentialsJson.getBytes(StandardCharsets.UTF_8))) {
                return GoogleCredentials.fromStream(is);
            }
        }
        Path path = Path.of(credentialsPath);
        if (Files.exists(path)) {
            try (InputStream is = new FileInputStream(path.toFile())) {
                return GoogleCredentials.fromStream(is);
            }
        }
        return GoogleCredentials.getApplicationDefault();
    }

    public String publicarFacturaValidada(SolicitudEnvioFacturacion solicitud) throws Exception {
        GoogleCredentials credentials = obtenerCredenciales();
        Publisher publisher = null;

        try {
            TopicName topicName = TopicName.of(projectId, topicId);
            publisher = Publisher.newBuilder(topicName)
                    .setCredentialsProvider(FixedCredentialsProvider.create(credentials))
                    .build();

            ByteString data = ByteString.copyFrom(solicitud.getPayloadJson(), StandardCharsets.UTF_8);

            PubsubMessage pubsubMessage = PubsubMessage.newBuilder()
                    .setData(data)
                    .putAttributes("eventId", solicitud.getEventId())
                    .putAttributes("correlationId", solicitud.getCorrelationId())
                    .putAttributes("tipoEvento", "FACTURA_COMPRA_VALIDADA")
                    .putAttributes("idFactura", String.valueOf(solicitud.getFactura().getIdFactura()))
                    .putAttributes("versionFactura", String.valueOf(solicitud.getVersionFactura()))
                    .putAttributes("origen", "MS_FACTURACION_MATCHING")
                    .build();

            System.out.println("==================================================");
            System.out.println("[PUB/SUB FACTURACION] Publicando factura validada...");
            System.out.println("Topic: " + topicName);
            System.out.println("EventId: " + solicitud.getEventId() + " | CorrelationId: " + solicitud.getCorrelationId());

            String messageId = publisher.publish(pubsubMessage).get();

            System.out.println(">>> [PUB/SUB ACK] MessageId: " + messageId);
            System.out.println("==================================================");

            return messageId;
        } finally {
            if (publisher != null) {
                publisher.shutdown();
            }
        }
    }
}