package be.ecampus.ecampusbackend.service;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.Template;
import be.ecampus.ecampusbackend.repository.TemplateRepository;

@ExtendWith(MockitoExtension.class)
class TemplateServiceTest {

    @Mock
    private TemplateRepository templateRepository;

    @InjectMocks
    private TemplateService templateService;

    @Test
    void returnsOnlyActiveTemplates() {
        List<Template> actifs = List.of(new Template("STANDARD", "Template standard"));
        when(templateRepository.findByActifTrueOrderByIdAsc()).thenReturn(actifs);

        assertEquals(actifs, templateService.getTemplatesActifs());
    }

    @Test
    void acceptsAnActiveTemplate() {
        when(templateRepository.existsByIdAndActifTrue(3)).thenReturn(true);

        assertDoesNotThrow(() -> templateService.verifierActif(3));
    }

    @Test
    void refusesAnInactiveOrUnknownTemplate() {
        when(templateRepository.existsByIdAndActifTrue(99)).thenReturn(false);

        ApiException exception = assertThrows(ApiException.class, () -> templateService.verifierActif(99));
        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatus());
    }

    @Test
    void refusesAMissingTemplateId() {
        ApiException exception = assertThrows(ApiException.class, () -> templateService.verifierActif(null));
        assertEquals(HttpStatus.BAD_REQUEST, exception.getStatus());
    }
}
