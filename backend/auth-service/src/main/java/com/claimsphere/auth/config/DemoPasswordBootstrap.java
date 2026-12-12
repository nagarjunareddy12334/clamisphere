package com.claimsphere.auth.config;

import com.claimsphere.auth.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class DemoPasswordBootstrap implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoPasswordBootstrap.class);
    private static final List<String> DEMO_EMAILS = List.of(
            "patient@claimsphere.io",
            "hospital@claimsphere.io",
            "reviewer@claimsphere.io",
            "admin@claimsphere.io"
    );

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final boolean seedEnabled;

    public DemoPasswordBootstrap(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${claimsphere.seed.demo-passwords:true}") boolean seedEnabled
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.seedEnabled = seedEnabled;
    }

    @Override
    public void run(String... args) {
        if (!seedEnabled) {
            return;
        }
        String placeholderHash = "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";
        String targetHash = passwordEncoder.encode("ClaimSphere@2026");
        for (String email : DEMO_EMAILS) {
            userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
                if (placeholderHash.equals(user.getPasswordHash())) {
                    user.setPasswordHash(targetHash);
                    userRepository.save(user);
                    log.info("Initialized demo credentials for {}", email);
                }
            });
        }
    }
}
