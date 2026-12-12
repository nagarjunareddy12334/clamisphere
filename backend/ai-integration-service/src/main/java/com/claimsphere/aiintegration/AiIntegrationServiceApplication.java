package com.claimsphere.aiintegration;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.web.client.RestTemplate;

@SpringBootApplication(scanBasePackages = {"com.claimsphere.aiintegration", "com.claimsphere.common"})
public class AiIntegrationServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(AiIntegrationServiceApplication.class, args);
    }

    @Bean
    public RestTemplate restTemplate() {
        return new RestTemplate();
    }
}
