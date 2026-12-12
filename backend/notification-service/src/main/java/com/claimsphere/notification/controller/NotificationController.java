package com.claimsphere.notification.controller;

import com.claimsphere.common.dto.ApiResponse;
import com.claimsphere.common.security.AuthenticatedUser;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final JdbcTemplate jdbcTemplate;

    public NotificationController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listMyNotifications(@AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(ApiResponse.ok(jdbcTemplate.queryForList(
                "SELECT * FROM notifications WHERE recipient_user_id = ? ORDER BY created_at DESC LIMIT 50",
                user.userId()
        )));
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Void>> markRead(@PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUser user) {
        jdbcTemplate.update("UPDATE notifications SET read_flag = TRUE WHERE id = ? AND recipient_user_id = ?", id, user.userId());
        return ResponseEntity.ok(ApiResponse.ok("Notification marked as read", null));
    }

    @PatchMapping("/read-all")
    public ResponseEntity<ApiResponse<Void>> markAllRead(@AuthenticationPrincipal AuthenticatedUser user) {
        jdbcTemplate.update("UPDATE notifications SET read_flag = TRUE WHERE recipient_user_id = ?", user.userId());
        return ResponseEntity.ok(ApiResponse.ok("All notifications marked as read", null));
    }
}
