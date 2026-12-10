
package com.devpulse.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

@Service
public class GitHubService {

    private final RestClient restClient;

    public GitHubService(@Value("${github.api.token}") String token) {

        this.restClient = RestClient.builder()
                .baseUrl("https://api.github.com")
                .defaultHeader("Accept", "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .defaultHeader("User-Agent", "DevPulse-GitHub-Analytics")
                .defaultHeader("Authorization", "Bearer " + token)
                .build();
    }

    public Map getUserProfile(String username) {
        return restClient.get()
                .uri("/users/{username}", username)
                .retrieve()
                .body(Map.class);
    }

    public List getUserRepositories(String username) {
        return restClient.get()
                .uri("/users/{username}/repos?per_page=100&sort=updated", username)
                .retrieve()
                .body(List.class);
    }

    public List getUserEvents(String username) {
        return restClient.get()
                .uri("/users/{username}/events?per_page=100", username)
                .retrieve()
                .body(List.class);
    }
}
