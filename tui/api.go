package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

type requestCodeResponse struct {
	Status string `json:"status"`
	Error  string `json:"error"`
}

type verifyCodeResponse struct {
	VerificationToken string `json:"verificationToken"`
	Error             string `json:"error"`
}

type registerResponse struct {
	TokenID         string `json:"tokenId"`
	ServerSignature string `json:"serverSignature"`
	Error           string `json:"error"`
}

type challengeResponse struct {
	ChallengeID string `json:"challengeId"`
	Nonce       string `json:"nonce"`
	Error       string `json:"error"`
}

type loginResponse struct {
	SessionID string `json:"sessionId"`
	Error     string `json:"error"`
}

type rumorResponse struct {
	Rumors []rumorItem `json:"rumors"`
	Error  string      `json:"error"`
}

type commentResponse struct {
	Comments []commentItem `json:"comments"`
	Error    string        `json:"error"`
}

func postJSON(baseURL, path string, body any, out any) error {
	payload, err := json.Marshal(body)
	if err != nil {
		return err
	}

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Post(baseURL+path, "application/json", bytes.NewReader(payload))
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
		return err
	}

	if resp.StatusCode >= 400 {
		return fmt.Errorf("http_%d", resp.StatusCode)
	}

	return nil
}

func postJSONWithHeaders(baseURL, path string, body any, headers map[string]string, out any) error {
	payload, err := json.Marshal(body)
	if err != nil {
		return err
	}

	req, err := http.NewRequest(http.MethodPost, baseURL+path, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	for key, value := range headers {
		req.Header.Set(key, value)
	}

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
		return err
	}

	if resp.StatusCode >= 400 {
		return fmt.Errorf("http_%d", resp.StatusCode)
	}

	return nil
}

func requestCode(baseURL, email string) error {
	var resp requestCodeResponse
	err := postJSON(baseURL, "/auth/request-code", map[string]string{
		"email": email,
	}, &resp)
	if err != nil {
		return err
	}
	if resp.Error != "" {
		return fmt.Errorf(resp.Error)
	}
	return nil
}

func verifyCode(baseURL, email, code string) (string, error) {
	var resp verifyCodeResponse
	err := postJSON(baseURL, "/auth/verify-code", map[string]string{
		"email": email,
		"code":  code,
	}, &resp)
	if err != nil {
		return "", err
	}
	if resp.Error != "" {
		return "", fmt.Errorf(resp.Error)
	}
	return resp.VerificationToken, nil
}

func registerToken(baseURL, verificationToken, publicKeyPEM string) (registerResponse, error) {
	var resp registerResponse
	err := postJSON(baseURL, "/auth/register", map[string]string{
		"verificationToken": verificationToken,
		"publicKeyPem":      publicKeyPEM,
	}, &resp)
	if err != nil {
		return resp, err
	}
	if resp.Error != "" {
		return resp, fmt.Errorf(resp.Error)
	}
	return resp, nil
}

func requestChallenge(baseURL, tokenID, action string) (challengeResponse, error) {
	var resp challengeResponse
	err := postJSON(baseURL, "/auth/challenge", map[string]string{
		"tokenId": tokenID,
		"action":  action,
	}, &resp)
	if err != nil {
		return resp, err
	}
	if resp.Error != "" {
		return resp, fmt.Errorf(resp.Error)
	}
	return resp, nil
}

func loginSession(baseURL, tokenID, challengeID, signature string) (loginResponse, error) {
	var resp loginResponse
	err := postJSON(baseURL, "/auth/login", map[string]string{
		"tokenId":     tokenID,
		"challengeId": challengeID,
		"signature":   signature,
	}, &resp)
	if err != nil {
		return resp, err
	}
	if resp.Error != "" {
		return resp, fmt.Errorf(resp.Error)
	}
	return resp, nil
}

func getRumors(baseURL string) ([]rumorItem, error) {
	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Get(baseURL + "/rumors")
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	var payload rumorResponse
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, err
	}
	if payload.Error != "" {
		return nil, fmt.Errorf(payload.Error)
	}
	return payload.Rumors, nil
}

func getComments(baseURL, rumorID string) ([]commentItem, error) {
	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Get(baseURL + "/rumors/" + rumorID + "/comments")
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	var payload commentResponse
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, err
	}
	if payload.Error != "" {
		return nil, fmt.Errorf(payload.Error)
	}
	return payload.Comments, nil
}

type createRumorResponse struct {
	RumorID string `json:"rumorId"`
	Error   string `json:"error"`
}

func createRumor(baseURL, sessionID, content string) (string, error) {
	var resp createRumorResponse
	err := postJSONWithHeaders(baseURL, "/rumors", map[string]string{
		"content": content,
	}, map[string]string{
		"x-session-id": sessionID,
	}, &resp)
	if err != nil {
		return "", err
	}
	if resp.Error != "" {
		return "", fmt.Errorf(resp.Error)
	}
	return resp.RumorID, nil
}

type createCommentResponse struct {
	CommentID string `json:"commentId"`
	Error     string `json:"error"`
}

func createComment(baseURL, sessionID, rumorID, content, stance string, confidence float64) (string, error) {
	body := map[string]any{
		"content":           content,
		"predictedStance":   stance,
		"predictedConfidence": confidence,
	}
	var resp createCommentResponse
	err := postJSONWithHeaders(baseURL, "/rumors/"+rumorID+"/comments", body, map[string]string{
		"x-session-id": sessionID,
	}, &resp)
	if err != nil {
		return "", err
	}
	if resp.Error != "" {
		return "", fmt.Errorf(resp.Error)
	}
	return resp.CommentID, nil
}
