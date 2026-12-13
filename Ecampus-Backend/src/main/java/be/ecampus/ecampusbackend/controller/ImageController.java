package be.ecampus.ecampusbackend.controller;

import be.ecampus.ecampusbackend.dto.ImageDtos.ImageResponse;
import be.ecampus.ecampusbackend.service.ImageService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class ImageController {

    private final ImageService imageService;

    public ImageController(ImageService imageService) {
        this.imageService = imageService;
    }

    @PostMapping(value = "/annonces/{annonceId}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ImageResponse uploadImage(@PathVariable UUID annonceId,
                                     @RequestPart("file") MultipartFile file,
                                     Authentication authentication) {
        return imageService.uploadImage(annonceId, file, authentication);
    }

    @GetMapping("/annonces/{annonceId}/images")
    public List<ImageResponse> getImagesByAnnonce(@PathVariable UUID annonceId) {
        return imageService.getImagesByAnnonce(annonceId);
    }

    @DeleteMapping("/images/{imageId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteImage(@PathVariable UUID imageId,
                            Authentication authentication) {
        imageService.deleteImage(imageId, authentication);
    }
}