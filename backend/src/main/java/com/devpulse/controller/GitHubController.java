
package com.devpulse.controller;

import com.devpulse.service.GitHubService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/github")
@CrossOrigin(origins = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://github-analyzer-snowy.vercel.app"
})public class GitHubController {

    private final GitHubService gitHubService;

    public GitHubController(GitHubService gitHubService) {
        this.gitHubService = gitHubService;
    }

    @GetMapping("/users/{username}")
    public ResponseEntity<?> getUserProfile(@PathVariable String username) {
        try {
            Map profile = gitHubService.getUserProfile(username);
            return ResponseEntity.ok(profile);

        } catch (org.springframework.web.client.HttpClientErrorException.NotFound ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "GitHub user not found"));

        } catch (org.springframework.web.client.HttpClientErrorException.TooManyRequests ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "GitHub API rate limit exceeded. Try again later."));

        } catch (Exception ex) {
            ex.printStackTrace();
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of(
                            "error", "Unable to fetch GitHub profile",
                            "details", ex.getMessage() == null ? "Unknown error" : ex.getMessage()
                    ));
        }
    }

    @GetMapping("/users/{username}/repos")
    public ResponseEntity<?> getUserRepositories(@PathVariable String username) {
        try {
            List repositories = gitHubService.getUserRepositories(username);
            return ResponseEntity.ok(repositories);

        } catch (org.springframework.web.client.HttpClientErrorException.NotFound ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "GitHub user not found"));

        } catch (org.springframework.web.client.HttpClientErrorException.TooManyRequests ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "GitHub API rate limit exceeded. Try again later."));

        } catch (Exception ex) {
            ex.printStackTrace();
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("error", "Unable to fetch repositories"));
        }
    }

    @GetMapping("/users/{username}/events")
    public ResponseEntity<?> getUserEvents(@PathVariable String username) {
        try {
            List events = gitHubService.getUserEvents(username);
            return ResponseEntity.ok(events);

        } catch (org.springframework.web.client.HttpClientErrorException.NotFound ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "GitHub user not found"));

        } catch (org.springframework.web.client.HttpClientErrorException.TooManyRequests ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "GitHub API rate limit exceeded. Try again later."));

        } catch (Exception ex) {
            ex.printStackTrace();
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("error", "Unable to fetch GitHub events"));
        }
    }

    @GetMapping("/compare")
    public ResponseEntity<?> compareDevelopers(
            @RequestParam String user1,
            @RequestParam String user2) {

        try {
            Map profile1 = gitHubService.getUserProfile(user1);
            Map profile2 = gitHubService.getUserProfile(user2);

            List repos1 = gitHubService.getUserRepositories(user1);
            List repos2 = gitHubService.getUserRepositories(user2);

            List events1 = gitHubService.getUserEvents(user1);
            List events2 = gitHubService.getUserEvents(user2);

            Map developer1 = Map.of(
                    "profile", profile1,
                    "repositories", repos1,
                    "events", events1
            );

            Map developer2 = Map.of(
                    "profile", profile2,
                    "repositories", repos2,
                    "events", events2
            );

            Map comparison = Map.of(
                    "developer1", developer1,
                    "developer2", developer2
            );

            return ResponseEntity.ok(comparison);

        } catch (org.springframework.web.client.HttpClientErrorException.NotFound ex) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "One or both GitHub users were not found"));

        } catch (org.springframework.web.client.HttpClientErrorException.TooManyRequests ex) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "GitHub API rate limit exceeded. Try again later."));

        } catch (Exception ex) {
            ex.printStackTrace();
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("error", "Unable to compare GitHub developers"));
        }
    }
}
