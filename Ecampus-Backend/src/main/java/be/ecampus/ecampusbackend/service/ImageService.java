package be.ecampus.ecampusbackend.service;

import be.ecampus.ecampusbackend.dto.ImageDtos.ImageResponse;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.model.Image;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.repository.AnnonceRepository;
import be.ecampus.ecampusbackend.repository.ImageRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ImageService {

    private static final long MAX_FILE_SIZE = 10L * 1024 * 1024; // 10 Mo
    private static final Map<String, String> ALLOWED_TYPES = Map.of(
            "image/jpeg", "jpg",
            "image/png", "png",
            "image/webp", "webp"
    );

    private final ImageRepository imageRepository;
    private final AnnonceRepository annonceRepository;
    private final UserService userService;
    private final SupabaseStorageService storageService;

    public ImageService(ImageRepository imageRepository,
                        AnnonceRepository annonceRepository,
                        UserService userService,
                        SupabaseStorageService storageService) {
        this.imageRepository = imageRepository;
        this.annonceRepository = annonceRepository;
        this.userService = userService;
        this.storageService = storageService;
    }

    @Transactional
    public ImageResponse uploadImage(UUID annonceId, MultipartFile file, Authentication authentication) {
        User actor = userService.currentUser(authentication);
        Annonce annonce = findAnnonceOrThrow(annonceId);
        checkOwnerOrAdmin(actor, annonce);

        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("Aucun fichier image fourni");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw ApiException.badRequest("L'image dépasse la taille maximale autorisée de 10 Mo");
        }

        String contentType = file.getContentType();
        String extension = contentType != null ? ALLOWED_TYPES.get(contentType.toLowerCase()) : null;
        if (extension == null) {
            throw ApiException.badRequest("Format non supporté (formats acceptés : JPEG, PNG, WebP)");
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw ApiException.badRequest("Impossible de lire le fichier envoyé");
        }


        List<Image> anciennesImages = imageRepository.findByAnnonceIdOrderByCreatedAtAsc(annonceId);

        String storagePath = annonceId + "/" + UUID.randomUUID() + "." + extension;
        storageService.upload(storagePath, bytes, contentType);

        Image saved;
        try {
            saved = imageRepository.save(new Image(annonceId, storagePath));
        } catch (RuntimeException ex) {
            storageService.delete(storagePath);
            throw ex;
        }

        try {
            for (Image ancienne : anciennesImages) {
                storageService.delete(ancienne.getStoragePath());
            }

            imageRepository.deleteAll(anciennesImages);
        } catch (RuntimeException ex) {
            throw ex;
        }
        
        if (annonce.getAuteurId().equals(actor.getId())) {
            annonce.resetModeration();
            annonceRepository.save(annonce);
        }

        return ImageResponse.from(
                saved,
                storageService.getPublicUrl(saved.getStoragePath())
        );
    }

    @Transactional(readOnly = true)
    public List<ImageResponse> getImagesByAnnonce(UUID annonceId) {
        if (!annonceRepository.existsById(annonceId)) {
            throw ApiException.notFound("Annonce introuvable");
        }
        return imageRepository.findByAnnonceIdOrderByCreatedAtAsc(annonceId).stream()
                .map(img -> ImageResponse.from(img, storageService.getPublicUrl(img.getStoragePath())))
                .toList();
    }

    @Transactional
    public void deleteImage(UUID imageId, Authentication authentication) {
        User actor = userService.currentUser(authentication);
        Image image = imageRepository.findById(imageId)
                .orElseThrow(() -> ApiException.notFound("Image introuvable"));
        Annonce annonce = findAnnonceOrThrow(image.getAnnonceId());
        checkOwnerOrAdmin(actor, annonce);

        storageService.delete(image.getStoragePath());
        imageRepository.delete(image);
    }

    @Transactional
    public void deleteAllByAnnonceId(UUID annonceId) {
        List<Image> images = imageRepository.findByAnnonceIdOrderByCreatedAtAsc(annonceId);
        for (Image image : images) {
            storageService.delete(image.getStoragePath());
        }
        imageRepository.deleteAll(images);
    }

    private Annonce findAnnonceOrThrow(UUID annonceId) {
        return annonceRepository.findById(annonceId)
                .orElseThrow(() -> ApiException.notFound("Annonce introuvable"));
    }

    private void checkOwnerOrAdmin(User actor, Annonce annonce) {
        if (!actor.isAdmin() && !annonce.getAuteurId().equals(actor.getId())) {
            throw ApiException.forbidden("Seul l'auteur de l'annonce ou un administrateur peut modifier ses images");
        }
    }
}