package be.ecampus.ecampusbackend.service;

import be.ecampus.ecampusbackend.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

@Service
public class SupabaseStorageService {

    private final RestClient restClient;
    private final String supabaseUrl;
    private final String publicUrl;
    private final String serviceKey;
    private final String bucket;

    public SupabaseStorageService(
            RestClient.Builder restClientBuilder,
            @Value("${supabase.url:http://127.0.0.1:54321}") String supabaseUrl,
            @Value("${supabase.public-url:${supabase.url:http://127.0.0.1:54321}}") String publicUrl,
            @Value("${supabase.service-key:}") String serviceKey,
            @Value("${supabase.storage.bucket:annonces}") String bucket) {
        this.restClient = restClientBuilder.build();
        this.supabaseUrl = stripTrailingSlash(supabaseUrl);
        this.publicUrl = stripTrailingSlash(publicUrl);
        this.serviceKey = serviceKey;
        this.bucket = bucket;
    }

    public void upload(String storagePath, byte[] bytes, String contentType) {
        ensureConfigured();
        try {
            var request = restClient.post()
                    .uri(supabaseUrl + "/storage/v1/object/" + bucket + "/" + storagePath)
                    .header("apikey", serviceKey)
                    .header("x-upsert", "true")
                    .contentType(MediaType.parseMediaType(contentType))
                    .body(bytes);

            if (serviceKey.startsWith("eyJ")) {
                request.header("Authorization", "Bearer " + serviceKey);
            }

            request.retrieve().toBodilessEntity();
        } catch (RestClientResponseException ex) {
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "Échec de l'envoi vers Supabase Storage (" + ex.getStatusCode().value() + ") : " + ex.getResponseBodyAsString()
            );
        }
    }

    public void delete(String storagePath) {
        ensureConfigured();
        try {
            var request = restClient.delete()
                    .uri(supabaseUrl + "/storage/v1/object/" + bucket + "/" + storagePath)
                    .header("apikey", serviceKey);

            if (serviceKey.startsWith("eyJ")) {
                request.header("Authorization", "Bearer " + serviceKey);
            }

            request.retrieve().toBodilessEntity();
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode() != HttpStatus.NOT_FOUND) {
                throw new ApiException(
                        HttpStatus.BAD_GATEWAY,
                        "Échec de la suppression dans Supabase Storage (" + ex.getStatusCode().value() + ") : " + ex.getResponseBodyAsString()
                );
            }
        }
    }

    public String getPublicUrl(String storagePath) {
        return publicUrl + "/storage/v1/object/public/" + bucket + "/" + storagePath;
    }

    private void ensureConfigured() {
        if (serviceKey == null || serviceKey.isBlank()) {
            throw new ApiException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "SUPABASE_SERVICE_KEY n'est pas configurée sur le serveur"
            );
        }
    }

    private static String stripTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}