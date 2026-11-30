package be.ecampus.ecampusbackend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class EcampusBackendApplication {

    // Pas de @Bean ici : les tests @DataJpaTest chargent les @Bean de cette classe
    // sans les @Service, ce qui fait planter leur contexte. Le mail de test au
    // démarrage est dans config/MailTestRunner (profil "dev" uniquement).

    public static void main(String[] args) {

        //System.out.println("MAIL_USERNAME = " + System.getenv("MAIL_USERNAME"));
        //System.out.println("MAIL_PASSWORD = " + (System.getenv("MAIL_PASSWORD") != null ? "présent" : "absent"));
        // System.out.println("Je suis un BG ");
        //System.out.println("JE suis le GOAT Steve le BG");
        SpringApplication.run(EcampusBackendApplication.class, args);

    }

}
