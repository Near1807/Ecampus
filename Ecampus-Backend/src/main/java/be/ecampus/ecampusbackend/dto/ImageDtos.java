package be.ecampus.ecampusbackend.dto;

import be.ecampus.ecampusbackend.model.Image;

import java.time.Instant;
import java.util.UUID;

public final class ImageDtos {

    private ImageDtos() {
    }

    public record ImageResponse(
            UUID id,
            UUID annonceId,
            String storagePath,
            String url,
            Instant createdAt) {

        public static ImageResponse from(Image image, String publicUrl) {
            return new ImageResponse(
                    image.getId(),
                    image.getAnnonceId(),
                    image.getStoragePath(),
                    publicUrl,
                    image.getCreatedAt()
            );
        }
    }
}