package com.claimsphere.auth.service;

import com.claimsphere.auth.dto.AuthDtos.LoginRequest;
import com.claimsphere.auth.entity.Role;
import com.claimsphere.auth.entity.User;
import com.claimsphere.auth.repository.RoleRepository;
import com.claimsphere.auth.repository.UserRepository;
import com.claimsphere.common.exception.UnauthorizedActionException;
import com.claimsphere.common.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private JdbcTemplate jdbcTemplate;

    private PasswordEncoder passwordEncoder;
    private JwtTokenProvider jwtTokenProvider;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(10);
        jwtTokenProvider = new JwtTokenProvider(
                "Q2xhaW1TcGhlcmVEZXZlbG9wbWVudEpXVFNlY3JldEtleU11c3RCZUF0TGVhc3QyNTZCaXRzTG9uZw==",
                86400000L
        );
        MockEnvironment env = new MockEnvironment().withProperty("claimsphere.jwt.expiration-ms", "86400000");
        authService = new AuthService(userRepository, roleRepository, passwordEncoder, jwtTokenProvider, jdbcTemplate, env);
    }

    @Test
    void loginSuccessIssuesValidJwt() {
        Role role = new Role();
        role.setId(1L);
        role.setName("ROLE_PATIENT");

        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("patient@claimsphere.io");
        user.setFullName("Aarav Sharma");
        user.setPasswordHash(passwordEncoder.encode("ClaimSphere@2026"));
        user.setActive(true);
        user.setRoles(Set.of(role));

        when(userRepository.findByEmailIgnoreCase("patient@claimsphere.io")).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        var response = authService.login(new LoginRequest("patient@claimsphere.io", "ClaimSphere@2026"));

        assertNotNull(response.token());
        assertTrue(jwtTokenProvider.validateToken(response.token()));
        assertEquals("patient@claimsphere.io", response.user().email());
        assertEquals(1, response.user().roles().size());
    }

    @Test
    void loginRejectsWrongPassword() {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("patient@claimsphere.io");
        user.setPasswordHash(passwordEncoder.encode("ClaimSphere@2026"));
        user.setActive(true);

        when(userRepository.findByEmailIgnoreCase("patient@claimsphere.io")).thenReturn(Optional.of(user));

        assertThrows(UnauthorizedActionException.class,
                () -> authService.login(new LoginRequest("patient@claimsphere.io", "WrongPass123")));
    }
}
