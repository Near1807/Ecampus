package be.ecampus.ecampusbackend.service;

import be.ecampus.ecampusbackend.dto.ImageDtos.ImageResponse;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.common.Categorie;
import be.ecampus.ecampusbackend.common.UserRole;
import be.ecampus.ecampusbackend.model.Annonce;
import be.ecampus.ecampusbackend.model.Image;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.repository.AnnonceRepository;
import be.ecampus.ecampusbackend.repository.ImageRepository;
import be.ecampus.ecampusbackend.repository.UserTestFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.Authentication;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ImageServiceTest {

    @Mock
    private ImageRepository imageRepository;

    @Mock
    private AnnonceRepository annonceRepository;

    @Mock
    private UserService userService;

    @Mock
    private SupabaseStorageService storageService;

    @Mock
    private Authentication authentication;

    @InjectMocks
    private ImageService imageService;

    private UUID auteurId;
    private UUID annonceId;
    private User auteur;
    private Annonce annonce;

    @BeforeEach
    void setUp() {
        auteurId = UUID.randomUUID();
        annonceId = UUID.randomUUID();

        auteur = UserTestFactory.createUser("Ada", "Lovelace", "ada@ecam.be");
        auteur.setRole(UserRole.USER);
        ReflectionTestUtils.setField(auteur, "id", auteurId);

        annonce = new Annonce(auteurId, Categorie.EVENEMENT, "Soirée ECAM", "Description");
        ReflectionTestUtils.setField(annonce, "id", annonceId);
    }

    @Test
    void uploadImage_Succes_EnvoieVersSupabaseEtSauvegardeEnBase() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "affiche.png", "image/png", new byte[]{1, 2, 3, 4}
        );

        when(userService.currentUser(authentication)).thenReturn(auteur);
        when(annonceRepository.findById(annonceId)).thenReturn(Optional.of(annonce));
        when(imageRepository.save(any(Image.class))).thenAnswer(inv -> {
            Image img = inv.getArgument(0);
            ReflectionTestUtils.setField(img, "id", UUID.randomUUID());
            return img;
        });
        when(storageService.getPublicUrl(anyString()))
                .thenAnswer(inv -> "http://127.0.0.1:54321/storage/v1/object/public/annonces/" + inv.getArgument(0));

        ImageResponse response = imageService.uploadImage(annonceId, file, authentication);

        assertNotNull(response.id());
        assertEquals(annonceId, response.annonceId());
        assertTrue(response.storagePath().startsWith(annonceId + "/"));
        assertTrue(response.storagePath().endsWith(".png"));
        assertTrue(response.url().contains("/storage/v1/object/public/annonces/"));

        verify(storageService).upload(eq(response.storagePath()), any(byte[].class), eq("image/png"));
        verify(imageRepository).save(any(Image.class));
    }

    @Test
    void uploadImage_RefuseFormatNonSupporte() {
        MockMultipartFile pdfFile = new MockMultipartFile(
                "file", "document.pdf", "application/pdf", new byte[]{1, 2, 3}
        );

        when(userService.currentUser(authentication)).thenReturn(auteur);
        when(annonceRepository.findById(annonceId)).thenReturn(Optional.of(annonce));

        assertThrows(ApiException.class, () ->
                imageService.uploadImage(annonceId, pdfFile, authentication)
        );

        verify(storageService, never()).upload(anyString(), any(), anyString());
        verify(imageRepository, never()).save(any());
    }

    @Test
    void uploadImage_RefuseSiPasAuteurNiAdmin() {
        User autreEtudiant = UserTestFactory.createUser("Bob", "Student", "bob@ecam.be");
        autreEtudiant.setRole(UserRole.USER);
        ReflectionTestUtils.setField(autreEtudiant, "id", UUID.randomUUID());

        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.jpg", "image/jpeg", new byte[]{1, 2, 3}
        );

        when(userService.currentUser(authentication)).thenReturn(autreEtudiant);
        when(annonceRepository.findById(annonceId)).thenReturn(Optional.of(annonce));

        assertThrows(ApiException.class, () ->
                imageService.uploadImage(annonceId, file, authentication)
        );

        verify(storageService, never()).upload(anyString(), any(), anyString());
    }

    @Test
    void getImagesByAnnonce_RenvoieListeAvecUrlsPubliques() {
        Image img = new Image(annonceId, annonceId + "/photo.webp");
        ReflectionTestUtils.setField(img, "id", UUID.randomUUID());

        when(annonceRepository.existsById(annonceId)).thenReturn(true);
        when(imageRepository.findByAnnonceIdOrderByCreatedAtAsc(annonceId)).thenReturn(List.of(img));
        when(storageService.getPublicUrl(img.getStoragePath()))
                .thenReturn("http://127.0.0.1:54321/storage/v1/object/public/annonces/" + img.getStoragePath());

        List<ImageResponse> images = imageService.getImagesByAnnonce(annonceId);

        assertEquals(1, images.size());
        assertEquals(img.getId(), images.get(0).id());
        assertTrue(images.get(0).url().endsWith("/photo.webp"));
    }

    @Test
    void deleteImage_SupprimeDansStoragePuisEnBase() {
        UUID imageId = UUID.randomUUID();
        String path = annonceId + "/test.jpg";
        Image img = new Image(annonceId, path);
        ReflectionTestUtils.setField(img, "id", imageId);

        when(userService.currentUser(authentication)).thenReturn(auteur);
        when(imageRepository.findById(imageId)).thenReturn(Optional.of(img));
        when(annonceRepository.findById(annonceId)).thenReturn(Optional.of(annonce));

        imageService.deleteImage(imageId, authentication);

        var order = inOrder(storageService, imageRepository);
        order.verify(storageService).delete(path);
        order.verify(imageRepository).delete(img);
    }

    @Test
    void deleteAllByAnnonceId_SupprimeToutesLesImagesDansStoragePuisEnBase() {
        String path1 = annonceId + "/img1.png";
        String path2 = annonceId + "/img2.jpg";
        Image img1 = new Image(annonceId, path1);
        Image img2 = new Image(annonceId, path2);
        List<Image> images = List.of(img1, img2);

        when(imageRepository.findByAnnonceIdOrderByCreatedAtAsc(annonceId)).thenReturn(images);

        imageService.deleteAllByAnnonceId(annonceId);

        var order = inOrder(storageService, imageRepository);
        order.verify(storageService).delete(path1);
        order.verify(storageService).delete(path2);
        order.verify(imageRepository).deleteAll(images);
    }

    @Test
    void deleteAllByAnnonceId_SansImage_NeSupprimeRienDansStorage() {
        when(imageRepository.findByAnnonceIdOrderByCreatedAtAsc(annonceId)).thenReturn(List.of());

        imageService.deleteAllByAnnonceId(annonceId);

        verify(storageService, never()).delete(anyString());
        verify(imageRepository).deleteAll(List.of());
    }
}