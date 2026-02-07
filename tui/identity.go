package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"os"
	"path/filepath"
)

type identity struct {
	BaseURL         string `json:"baseUrl"`
	TokenID         string `json:"tokenId"`
	ServerSignature string `json:"serverSignature"`
	PublicKeyPEM    string `json:"publicKeyPem"`
	PrivateKeyPEM   string `json:"privateKeyPem"`
}

func identityPath() (string, error) {
	configDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(configDir, "unitea", "identity.json"), nil
}

func loadIdentity() (*identity, error) {
	path, err := identityPath()
	if err != nil {
		return nil, err
	}

	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}

	var ident identity
	if err := json.Unmarshal(data, &ident); err != nil {
		return nil, err
	}

	return &ident, nil
}

func saveIdentity(ident identity) error {
	path, err := identityPath()
	if err != nil {
		return err
	}

	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return err
	}

	data, err := json.MarshalIndent(ident, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(path, data, 0600)
}

func generateKeyPair() (string, string, error) {
	publicKey, privateKey, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return "", "", err
	}

	pubBytes, err := x509.MarshalPKIXPublicKey(publicKey)
	if err != nil {
		return "", "", err
	}
	pubPem := pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: pubBytes})

	privBytes, err := x509.MarshalPKCS8PrivateKey(privateKey)
	if err != nil {
		return "", "", err
	}
	privPem := pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: privBytes})

	if pubPem == nil || privPem == nil {
		return "", "", fmt.Errorf("pem_encode_failed")
	}

	return string(pubPem), string(privPem), nil
}

func signNonce(privateKeyPEM, nonce string) (string, error) {
	block, _ := pem.Decode([]byte(privateKeyPEM))
	if block == nil {
		return "", fmt.Errorf("invalid_private_key")
	}

	keyAny, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return "", err
	}

	privateKey, ok := keyAny.(ed25519.PrivateKey)
	if !ok {
		return "", fmt.Errorf("invalid_private_key")
	}

	signature := ed25519.Sign(privateKey, []byte(nonce))
	return base64Url(signature), nil
}

func base64Url(data []byte) string {
	encoding := "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
	result := make([]byte, 0, (len(data)+2)/3*4)

	for i := 0; i < len(data); i += 3 {
		var chunk uint32
		remaining := len(data) - i
		switch {
		case remaining >= 3:
			chunk = uint32(data[i])<<16 | uint32(data[i+1])<<8 | uint32(data[i+2])
			result = append(result,
				encoding[(chunk>>18)&0x3f],
				encoding[(chunk>>12)&0x3f],
				encoding[(chunk>>6)&0x3f],
				encoding[chunk&0x3f],
			)
		case remaining == 2:
			chunk = uint32(data[i])<<16 | uint32(data[i+1])<<8
			result = append(result,
				encoding[(chunk>>18)&0x3f],
				encoding[(chunk>>12)&0x3f],
				encoding[(chunk>>6)&0x3f],
			)
		case remaining == 1:
			chunk = uint32(data[i]) << 16
			result = append(result,
				encoding[(chunk>>18)&0x3f],
				encoding[(chunk>>12)&0x3f],
			)
		}
	}

	return string(result)
}
